import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';

import { HubConnectionState } from '@microsoft/signalr';

import {
  DELETE_ALL_CANCEL_LABEL,
  DELETE_ALL_CONFIRM_LABEL,
  DELETE_ALL_CONFIRM_MESSAGE,
  DELETE_ALL_CONFIRM_TITLE,
  DELETE_ALL_SUCCESS_MESSAGE,
  requestDeleteAllNotifications,
} from '../../utils/notification-delete-all.ts';
import { resolveNotificationNavigationTarget } from '../../utils/notification-navigation.ts';
import { SignalRChatClient } from '../signalr-client-core.ts';

function makeJwt(expUnixSeconds) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: 'user-1', exp: expUnixSeconds })).toString(
    'base64url'
  );
  return `${header}.${payload}.signature`;
}

class FakeHubConnection {
  constructor(accessTokenFactory) {
    this.accessTokenFactory = accessTokenFactory;
    this.state = HubConnectionState.Disconnected;
    this.handlers = new Map();
  }

  async start() {
    await this.accessTokenFactory();
    this.state = HubConnectionState.Connected;
  }

  async stop() {
    this.state = HubConnectionState.Disconnected;
  }

  async invoke() {}

  on(methodName, handler) {
    this.handlers.set(methodName, handler);
  }

  onreconnecting() {}

  onreconnected() {}

  onclose() {}

  emit(methodName, payload) {
    const handler = this.handlers.get(methodName);
    if (handler) {
      handler(payload);
    }
  }
}

test('SignalRChatClient delivers NotificationReceived and NotificationUnreadCountUpdated without breaking ReceiveMessage', async () => {
  const token = makeJwt(Math.floor(Date.now() / 1000) + 600);
  let conn = null;

  const client = new SignalRChatClient({
    getHubUrl: () => 'http://localhost:5177/hubs/chat',
    getAccessToken: async () => token,
    refreshSession: async () => token,
    createConnection: (_url, factory) => {
      conn = new FakeHubConnection(factory);
      return conn;
    },
  });

  const receivedNotifs = [];
  const unreadCounts = [];
  const chatMessages = [];

  client.onNotificationReceived((evt) => receivedNotifs.push(evt));
  client.onNotificationUnreadCountUpdated((evt) => unreadCounts.push(evt));
  client.onReceiveMessage((msg) => chatMessages.push(msg));

  await client.start();

  conn.emit('NotificationReceived', {
    notification: {
      id: 'notif-1',
      type: 'NewMessage',
      title: 'Yeni mesajın var',
      body: 'Mehmet sana yeni bir mesaj gönderdi.',
      referenceType: 'Conversation',
      referenceId: 'conv-1',
    },
    unreadCount: 3,
  });

  conn.emit('NotificationUnreadCountUpdated', { unreadCount: 2 });
  conn.emit('ReceiveMessage', { id: 'msg-1', conversationId: 'conv-1', content: 'Selam' });

  assert.equal(receivedNotifs.length, 1);
  assert.equal(receivedNotifs[0].notification.id, 'notif-1');
  assert.equal(unreadCounts.length, 1);
  assert.equal(unreadCounts[0].unreadCount, 2);
  assert.equal(chatMessages.length, 1);

  // After stop(), stale connection events are ignored.
  await client.stop();
  conn.emit('NotificationReceived', { notification: { id: 'notif-2' }, unreadCount: 4 });
  assert.equal(receivedNotifs.length, 1);
});

test('resolveNotificationNavigationTarget routes each notification type accurately and separates BorrowNeed from BorrowRequest', () => {
  assert.deepEqual(
    resolveNotificationNavigationTarget({
      type: 'NewMessage',
      referenceType: 'Conversation',
      referenceId: 'conv-123',
    }),
    { pathname: '/chat/[id]', params: { id: 'conv-123' } }
  );

  assert.deepEqual(
    resolveNotificationNavigationTarget({
      type: 'NewListing',
      referenceType: 'Listing',
      referenceId: 'listing-456',
    }),
    { pathname: '/listing/[id]', params: { id: 'listing-456' } }
  );

  assert.deepEqual(
    resolveNotificationNavigationTarget({
      type: 'BorrowNeedCreated',
      referenceType: 'BorrowNeed',
      referenceId: 'need-789',
    }),
    { pathname: '/borrow-request/[id]', params: { id: 'need-789' } }
  );

  assert.deepEqual(
    resolveNotificationNavigationTarget({
      type: 'BorrowRequestReceived',
      referenceType: 'BorrowRequest',
      referenceId: 'req-111',
    }),
    { pathname: '/borrow-activity/[id]', params: { id: 'req-111', kind: 'request' } }
  );

  assert.deepEqual(
    resolveNotificationNavigationTarget({
      type: 'BorrowRequestApproved',
      referenceType: 'BorrowTransaction',
      referenceId: 'tx-222',
    }),
    { pathname: '/borrow-activity/[id]', params: { id: 'tx-222', kind: 'transaction' } }
  );

  assert.deepEqual(
    resolveNotificationNavigationTarget({
      type: 'ListingFavorited',
      referenceType: 'BorrowNeed',
      referenceId: 'need-999',
    }),
    { pathname: '/borrow-request/[id]', params: { id: 'need-999' } }
  );

  assert.deepEqual(
    resolveNotificationNavigationTarget({
      type: 'System',
      referenceType: null,
      referenceId: null,
    }),
    { pathname: '/notifications' }
  );
});

test('requestDeleteAllNotifications shows Turkish confirmation, preserves state on cancel, clears on confirm, and reports errors', async () => {
  let shownDialog = null;
  let executeCalls = 0;
  const busyTransitions = [];
  const successes = [];
  const errors = [];

  // Empty list or busy state must not open dialog
  requestDeleteAllNotifications({
    hasNotifications: false,
    isBusy: false,
    showConfirm: (title, message, buttons) => {
      shownDialog = { title, message, buttons };
    },
    executeDeleteAll: async () => {
      executeCalls += 1;
    },
    setBusy: (b) => busyTransitions.push(b),
    onSuccess: (msg) => successes.push(msg),
    onError: (err) => errors.push(err),
  });
  assert.equal(shownDialog, null);

  // Cancel preserves notifications
  requestDeleteAllNotifications({
    hasNotifications: true,
    isBusy: false,
    showConfirm: (title, message, buttons) => {
      shownDialog = { title, message, buttons };
    },
    executeDeleteAll: async () => {
      executeCalls += 1;
    },
    setBusy: (b) => busyTransitions.push(b),
    onSuccess: (msg) => successes.push(msg),
    onError: (err) => errors.push(err),
  });

  assert.equal(shownDialog.title, DELETE_ALL_CONFIRM_TITLE);
  assert.equal(shownDialog.message, DELETE_ALL_CONFIRM_MESSAGE);
  assert.equal(shownDialog.buttons[0].text, DELETE_ALL_CANCEL_LABEL);
  assert.equal(shownDialog.buttons[1].text, DELETE_ALL_CONFIRM_LABEL);
  shownDialog.buttons[0].onPress?.();
  assert.equal(executeCalls, 0);

  // Confirm executes delete all and delivers success message
  shownDialog.buttons[1].onPress?.();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(executeCalls, 1);
  assert.deepEqual(busyTransitions, [true, false]);
  assert.deepEqual(successes, [DELETE_ALL_SUCCESS_MESSAGE]);
  assert.equal(errors.length, 0);

  // Error path resets busy state and notifies onError
  const errorTransitions = [];
  const errorResults = [];
  requestDeleteAllNotifications({
    hasNotifications: true,
    isBusy: false,
    showConfirm: (_title, _message, buttons) => {
      buttons[1].onPress?.();
    },
    executeDeleteAll: async () => {
      throw new Error('Sunucu hatası');
    },
    setBusy: (b) => errorTransitions.push(b),
    onSuccess: () => {},
    onError: (err) => errorResults.push(err),
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(errorTransitions, [true, false]);
  assert.equal(errorResults.length, 1);
});
