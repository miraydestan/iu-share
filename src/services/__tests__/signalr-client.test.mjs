import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';

import { HubConnectionState } from '@microsoft/signalr';

import {
  isJwtExpiredOrNearExpiry,
  SignalRChatClient,
} from '../signalr-client-core.ts';

function makeJwt(expUnixSeconds) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: 'user-1', exp: expUnixSeconds })).toString(
    'base64url'
  );
  return `${header}.${payload}.signature`;
}

class FakeHubConnection {
  constructor(accessTokenFactory, behavior) {
    this.accessTokenFactory = accessTokenFactory;
    this.behavior = behavior;
    this.state = HubConnectionState.Disconnected;
    this.invoked = [];
    this.usedTokens = [];
    this.handlers = new Map();
    this.reconnectingCallbacks = [];
    this.reconnectedCallbacks = [];
    this.closeCallbacks = [];
    this.stopCount = 0;
  }

  async start() {
    const token = await this.accessTokenFactory();
    this.usedTokens.push(token);
    if (this.behavior.onStart) {
      await this.behavior.onStart(token, this);
    }
    this.state = HubConnectionState.Connected;
  }

  async stop() {
    this.stopCount += 1;
    this.state = HubConnectionState.Disconnected;
  }

  async invoke(methodName, ...args) {
    this.invoked.push({ methodName, args });
  }

  on(methodName, handler) {
    this.handlers.set(methodName, handler);
  }

  onreconnecting(cb) {
    this.reconnectingCallbacks.push(cb);
  }

  onreconnected(cb) {
    this.reconnectedCallbacks.push(cb);
  }

  onclose(cb) {
    this.closeCallbacks.push(cb);
  }

  async simulateAutomaticReconnect() {
    this.state = HubConnectionState.Reconnecting;
    for (const cb of this.reconnectingCallbacks) cb();
    const token = await this.accessTokenFactory();
    this.usedTokens.push(token);
    this.state = HubConnectionState.Connected;
    for (const cb of this.reconnectedCallbacks) {
      await cb('reconnected-id');
    }
    return token;
  }
}

test('High #4.1: start() 401 refresh racing with onTokensRefreshed -> reconnectWithFreshToken() stays connected', async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const revokedToken = makeJwt(nowSec + 600);
  const freshToken = makeJwt(nowSec + 900);

  let currentToken = revokedToken;
  let refreshCount = 0;
  let reconnectedEvents = 0;
  const createdConnections = [];

  let client;
  client = new SignalRChatClient({
    getHubUrl: () => 'http://localhost:5177/hubs/chat',
    getAccessToken: async () => currentToken,
    refreshSession: async () => {
      refreshCount += 1;
      currentToken = freshToken;
      // Simulate apiClient.onTokensRefreshed firing synchronously BEFORE refreshSession resolves!
      void client.reconnectWithFreshToken();
      return freshToken;
    },
    createConnection: (_url, factory) => {
      const conn = new FakeHubConnection(factory, {
        onStart: async (token) => {
          if (token === revokedToken) {
            throw new Error('Failed to complete negotiation with the server: Error: Status code 401');
          }
        },
      });
      createdConnections.push(conn);
      return conn;
    },
  });

  client.onReconnected(() => {
    reconnectedEvents += 1;
  });

  await client.joinConversation('conv-1');
  await client.start();
  // Allow any queued microtasks from onTokensRefreshed to settle.
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(client.getState(), 'connected');
  assert.equal(refreshCount, 1);
  assert.equal(reconnectedEvents, 1);
  // First connection failed 401, second connection succeeded with freshToken (no redundant 3rd socket!).
  assert.equal(createdConnections.length, 2);
  assert.deepEqual(createdConnections[1].usedTokens, [freshToken]);
  assert.equal(
    createdConnections[1].invoked.some(
      (i) => i.methodName === 'JoinConversation' && i.args[0] === 'conv-1'
    ),
    true
  );
});

test('High #4.2: automatic reconnect refreshes expired JWT via accessTokenFactory before reconnecting', async () => {
  let fakeNowMs = 1_700_000_000_000;
  const initialToken = makeJwt(Math.floor(fakeNowMs / 1000) + 300);
  const freshToken = makeJwt(Math.floor(fakeNowMs / 1000) + 1800);

  let currentToken = initialToken;
  let refreshCount = 0;
  const createdConnections = [];

  const client = new SignalRChatClient({
    getHubUrl: () => 'http://localhost:5177/hubs/chat',
    getAccessToken: async () => currentToken,
    refreshSession: async () => {
      refreshCount += 1;
      currentToken = freshToken;
      return freshToken;
    },
    nowMs: () => fakeNowMs,
    createConnection: (_url, factory) => {
      const conn = new FakeHubConnection(factory, {});
      createdConnections.push(conn);
      return conn;
    },
  });

  await client.start();
  assert.equal(client.getState(), 'connected');
  assert.equal(refreshCount, 0);

  // Advance clock past initialToken expiry (300s + buffer) and trigger automatic reconnect.
  fakeNowMs += 310_000;
  const tokenUsedOnAutoReconnect = await createdConnections[0].simulateAutomaticReconnect();

  assert.equal(refreshCount, 1);
  assert.equal(tokenUsedOnAutoReconnect, freshToken);
  assert.equal(client.getState(), 'connected');
});

test('High #4.3: concurrent reconnectWithFreshToken() calls coalesce without duplicate sockets', async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const tokenV1 = makeJwt(nowSec + 600);
  const tokenV2 = makeJwt(nowSec + 1200);

  let currentToken = tokenV1;
  const createdConnections = [];

  const client = new SignalRChatClient({
    getHubUrl: () => 'http://localhost:5177/hubs/chat',
    getAccessToken: async () => currentToken,
    refreshSession: async () => currentToken,
    createConnection: (_url, factory) => {
      const conn = new FakeHubConnection(factory, {
        onStart: async () => {
          await new Promise((r) => setTimeout(r, 15));
        },
      });
      createdConnections.push(conn);
      return conn;
    },
  });

  await client.start();
  assert.equal(createdConnections.length, 1);

  currentToken = tokenV2;
  await Promise.all([
    client.reconnectWithFreshToken(),
    client.reconnectWithFreshToken(),
    client.reconnectWithFreshToken(),
  ]);

  assert.equal(client.getState(), 'connected');
  assert.equal(createdConnections.length, 2);
  assert.deepEqual(createdConnections[1].usedTokens, [tokenV2]);
});

test('High #4.4: stop() during in-flight refresh prevents old connection from reviving after logout', async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const expiredToken = makeJwt(nowSec - 60);
  const freshToken = makeJwt(nowSec + 900);

  let currentToken = expiredToken;
  let resolveRefresh;
  const refreshPromise = new Promise((resolve) => {
    resolveRefresh = resolve;
  });
  const createdConnections = [];

  const client = new SignalRChatClient({
    getHubUrl: () => 'http://localhost:5177/hubs/chat',
    getAccessToken: async () => currentToken,
    refreshSession: async () => {
      const result = await refreshPromise;
      currentToken = result;
      return result;
    },
    createConnection: (_url, factory) => {
      const conn = new FakeHubConnection(factory, {});
      createdConnections.push(conn);
      return conn;
    },
  });

  const startCall = client.start();
  // User logs out while token refresh is still in flight!
  await client.stop();
  resolveRefresh(freshToken);
  await startCall;

  assert.equal(client.getState(), 'disconnected');
  assert.equal(createdConnections.length, 0);

  // Calling reconnectWithFreshToken after logout must also be a no-op.
  await client.reconnectWithFreshToken();
  assert.equal(client.getState(), 'disconnected');
  assert.equal(createdConnections.length, 0);
});

test('High #4.5: isJwtExpiredOrNearExpiry accurately detects expired, near-expiry, and valid JWTs', () => {
  const nowMs = 1_700_000_000_000;
  const nowSec = Math.floor(nowMs / 1000);

  assert.equal(isJwtExpiredOrNearExpiry(makeJwt(nowSec - 10), nowMs), true);
  assert.equal(isJwtExpiredOrNearExpiry(makeJwt(nowSec + 20), nowMs), true); // within 30s safety buffer
  assert.equal(isJwtExpiredOrNearExpiry(makeJwt(nowSec + 120), nowMs), false);
  assert.equal(isJwtExpiredOrNearExpiry('not-a-jwt', nowMs), false);
});

test('ConversationDeleted event forwards payload to registered listeners and supports unsubscribe', async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const validToken = makeJwt(nowSec + 600);
  const createdConnections = [];

  const client = new SignalRChatClient({
    getHubUrl: () => 'http://localhost:5177/hubs/chat',
    getAccessToken: async () => validToken,
    refreshSession: async () => validToken,
    createConnection: (_url, factory) => {
      const conn = new FakeHubConnection(factory, {});
      createdConnections.push(conn);
      return conn;
    },
  });

  const received = [];
  const unsub = client.onConversationDeleted((payload) => {
    received.push(payload);
  });

  await client.start();
  const handler = createdConnections[0].handlers.get('ConversationDeleted');
  assert.equal(typeof handler, 'function');

  handler({ conversationId: 'conv-42', deletedByUserId: 'user-1' });
  assert.deepEqual(received, [{ conversationId: 'conv-42', deletedByUserId: 'user-1' }]);

  unsub();
  handler({ conversationId: 'conv-99', deletedByUserId: 'user-1' });
  assert.equal(received.length, 1);
});
