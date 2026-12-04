import assert from 'node:assert/strict';
import test from 'node:test';

import { PushRegistrationCoordinator } from '../push-registration-core.ts';

function createTestHarness(overrides = {}) {
  let currentNowMs = 1_000_000;
  let fetchCalls = 0;
  let registerCalls = 0;
  let unregisterCalls = 0;
  let storedToken = null;
  const loggedMessages = [];

  const coordinator = new PushRegistrationCoordinator({
    now: () => currentNowMs,
    random: () => 0.5, // deterministic midpoint jitter (0.75x)
    isSupportedEnvironment: () => null,
    ensureChannels: async () => {},
    ensurePermission: async () => true,
    getProjectId: () => 'proj-123',
    fetchExpoPushToken: async () => {
      fetchCalls += 1;
      return 'ExponentPushToken[secret-token-1]';
    },
    registerTokenWithBackend: async () => {
      registerCalls += 1;
    },
    unregisterTokenWithBackend: async () => {
      unregisterCalls += 1;
    },
    getStoredToken: async () => storedToken,
    setStoredToken: async (token) => {
      storedToken = token;
    },
    deleteStoredToken: async () => {
      storedToken = null;
    },
    onErrorLog: (context, err, nextRetryMs) => {
      loggedMessages.push({
        context,
        message: err instanceof Error ? err.message : String(err),
        nextRetryMs,
      });
    },
    ...overrides,
  });

  return {
    coordinator,
    advanceTime: (ms) => {
      currentNowMs += ms;
    },
    getCounts: () => ({ fetchCalls, registerCalls, unregisterCalls }),
    getStoredToken: () => storedToken,
    getLoggedMessages: () => loggedMessages,
  };
}

test('deduplicates concurrent registerForUser calls with single-flight lock and skips repeat calls after success', async () => {
  let resolveBackend;
  let backendCallCount = 0;

  const { coordinator, getCounts } = createTestHarness({
    registerTokenWithBackend: () => {
      backendCallCount += 1;
      return new Promise((resolve) => {
        resolveBackend = resolve;
      });
    },
  });

  const p1 = coordinator.registerForUser('user-1');
  const p2 = coordinator.registerForUser('user-1');
  const p3 = coordinator.registerForUser('user-1', 'foreground');

  // Allow microtasks to reach backend call
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(getCounts().fetchCalls, 1);
  assert.equal(backendCallCount, 1);

  resolveBackend();
  const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
  assert.equal(r1.status, 'registered');
  assert.equal(r2.status, 'registered');
  assert.equal(r3.status, 'registered');

  // Subsequent calls for the same user or same token must not hit backend
  const r4 = await coordinator.registerForUser('user-1');
  const r5 = await coordinator.syncTokenForUser('user-1', 'ExponentPushToken[secret-token-1]');
  assert.equal(r4.status, 'registered');
  assert.equal(r5.status, 'registered');
  assert.equal(backendCallCount, 1);
});

test('re-registers when token rotates or user changes', async () => {
  const registeredTokens = [];
  const { coordinator } = createTestHarness({
    registerTokenWithBackend: async (token) => {
      registeredTokens.push(token);
    },
  });

  await coordinator.registerForUser('user-1');
  assert.deepEqual(registeredTokens, ['ExponentPushToken[secret-token-1]']);

  // Same token -> skipped
  await coordinator.syncTokenForUser('user-1', 'ExponentPushToken[secret-token-1]');
  assert.equal(registeredTokens.length, 1);

  // Rotated token -> registered
  await coordinator.syncTokenForUser('user-1', 'ExponentPushToken[rotated-token-2]');
  assert.deepEqual(registeredTokens, [
    'ExponentPushToken[secret-token-1]',
    'ExponentPushToken[rotated-token-2]',
  ]);

  // Different user -> registered
  await coordinator.registerForUser('user-2');
  assert.equal(registeredTokens.length, 3);
});

test('enforces exponential backoff with jitter on 429 failures and never logs sensitive tokens', async () => {
  let attempt = 0;
  const { coordinator, advanceTime, getLoggedMessages } = createTestHarness({
    baseBackoffMs: 5_000,
    rateLimitMinBackoffMs: 15_000,
    foregroundCooldownMs: 1_000,
    registerTokenWithBackend: async () => {
      attempt += 1;
      if (attempt <= 2) {
        const err = new Error('Çok fazla istek gönderdiniz.');
        err.status = 429;
        throw err;
      }
    },
  });

  // 1st attempt fails with 429 -> min 15_000ms backoff
  const first = await coordinator.registerForUser('user-1');
  assert.equal(first.status, 'error');
  assert.equal(attempt, 1);

  // Immediate retries (initial, foreground, syncTokenForUser) must be blocked by backoff
  advanceTime(5_000);
  assert.equal((await coordinator.registerForUser('user-1')).status, 'error');
  assert.equal((await coordinator.registerForUser('user-1', 'foreground')).status, 'error');
  assert.equal(
    (await coordinator.syncTokenForUser('user-1', 'ExponentPushToken[secret-token-1]')).status,
    'error'
  );
  assert.equal(attempt, 1);

  // After 15s, 2nd attempt runs and fails -> 2nd failure with 5s*2=10s*0.75=7.5s -> clamped to 15s for 429
  advanceTime(10_001);
  assert.equal((await coordinator.registerForUser('user-1')).status, 'error');
  assert.equal(attempt, 2);

  // Blocked again during second backoff
  advanceTime(10_000);
  assert.equal((await coordinator.registerForUser('user-1')).status, 'error');
  assert.equal(attempt, 2);

  // After backoff elapses, 3rd attempt succeeds
  advanceTime(6_000);
  const third = await coordinator.registerForUser('user-1');
  assert.equal(third.status, 'registered');
  assert.equal(attempt, 3);

  // Verify no sensitive token was ever logged
  for (const entry of getLoggedMessages()) {
    assert.equal(entry.message.includes('ExponentPushToken'), false);
  }
});

test('applies foreground cooldown to prevent rapid AppState active bursts', async () => {
  let fetchCount = 0;
  const { coordinator, advanceTime } = createTestHarness({
    foregroundCooldownMs: 15_000,
    fetchExpoPushToken: async () => {
      fetchCount += 1;
      return null; // returns error without setting fetchFailure
    },
  });

  // First foreground call runs
  await coordinator.registerForUser('user-1', 'foreground');
  assert.equal(fetchCount, 1);

  // Rapid foreground call 2 seconds later is skipped by cooldown
  advanceTime(2_000);
  await coordinator.registerForUser('user-1', 'foreground');
  assert.equal(fetchCount, 1);

  // After 15s cooldown elapses, foreground call is allowed again
  advanceTime(13_001);
  await coordinator.registerForUser('user-1', 'foreground');
  assert.equal(fetchCount, 2);
});
