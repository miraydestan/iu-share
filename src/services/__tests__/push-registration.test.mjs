import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildDevLocalNotificationPayload,
  ensurePushPermission,
  generateUuidV4,
  InstallationIdProvider,
  PushRegistrationCoordinator,
  scheduleDevLocalNotificationWithDeps,
} from '../push-registration-core.ts';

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

test('InstallationIdProvider persists UUID across restarts, deduplicates concurrent calls, and produces unique IDs per device', async () => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  // Device A storage
  let deviceAStore = null;
  let storeWritesA = 0;
  const providerA1 = new InstallationIdProvider({
    getStoredId: async () => deviceAStore,
    setStoredId: async (id) => {
      storeWritesA += 1;
      deviceAStore = id;
    },
  });

  // Concurrent calls on first launch must resolve to the exact same UUID and write once
  const [id1, id2] = await Promise.all([providerA1.getOrCreateId(), providerA1.getOrCreateId()]);
  assert.equal(id1, id2);
  assert.match(id1, uuidRegex);
  assert.equal(storeWritesA, 1);

  // Simulated app restart / update (new provider reading the same persisted SecureStore)
  const providerA2 = new InstallationIdProvider({
    getStoredId: async () => deviceAStore,
    setStoredId: async (id) => {
      storeWritesA += 1;
      deviceAStore = id;
    },
  });
  const idAfterRestart = await providerA2.getOrCreateId();
  assert.equal(idAfterRestart, id1);
  assert.equal(storeWritesA, 1);

  // Device B (separate SecureStore, e.g., second iPhone on same iOS version) gets a distinct UUID
  let deviceBStore = null;
  const providerB = new InstallationIdProvider({
    getStoredId: async () => deviceBStore,
    setStoredId: async (id) => {
      deviceBStore = id;
    },
  });
  const idDeviceB = await providerB.getOrCreateId();
  assert.match(idDeviceB, uuidRegex);
  assert.notEqual(idDeviceB, id1);

  // Direct generateUuidV4 produces unique v4 UUIDs
  assert.notEqual(generateUuidV4(), generateUuidV4());
});

test('ensurePushPermission requests alert/badge/sound on iOS when undetermined and does not re-prompt when denied', async () => {
  const requestCalls = [];

  // Undetermined -> requests with explicit iOS alert/badge/sound options
  const grantedFirstTime = await ensurePushPermission({
    platform: 'ios',
    getPermissions: async () => ({ status: 'undetermined', granted: false, canAskAgain: true }),
    requestPermissions: async (options) => {
      requestCalls.push(options);
      return { status: 'granted', granted: true, canAskAgain: true };
    },
  });
  assert.equal(grantedFirstTime, true);
  assert.deepEqual(requestCalls, [
    { ios: { allowAlert: true, allowBadge: true, allowSound: true } },
  ]);

  // Previously denied -> must NOT call requestPermissions again
  const deniedAgain = await ensurePushPermission({
    platform: 'ios',
    getPermissions: async () => ({ status: 'denied', granted: false, canAskAgain: false }),
    requestPermissions: async (options) => {
      requestCalls.push(options);
      return { status: 'denied', granted: false, canAskAgain: false };
    },
  });
  assert.equal(deniedAgain, false);
  assert.equal(requestCalls.length, 1);

  // Provisional iOS authorization counts as granted without prompting
  const provisionalGranted = await ensurePushPermission({
    platform: 'ios',
    getPermissions: async () => ({
      status: 'denied',
      granted: false,
      canAskAgain: true,
      isProvisionalIos: true,
    }),
    requestPermissions: async (options) => {
      requestCalls.push(options);
      return { status: 'granted', granted: true };
    },
  });
  assert.equal(provisionalGranted, true);
  assert.equal(requestCalls.length, 1);
});

test('ensurePushPermission preserves existing Android permission flow without iOS-specific options', async () => {
  const androidRequestCalls = [];
  const granted = await ensurePushPermission({
    platform: 'android',
    getPermissions: async () => ({ status: 'undetermined', granted: false, canAskAgain: true }),
    requestPermissions: async (options) => {
      androidRequestCalls.push(options);
      return { status: 'granted', granted: true, canAskAgain: true };
    },
  });
  assert.equal(granted, true);
  assert.deepEqual(androidRequestCalls, [undefined]);
});

test('buildDevLocalNotificationPayload creates 3s Conversation/Listing payloads without notificationId and rejects empty IDs', () => {
  const convPayload = buildDevLocalNotificationPayload({
    kind: 'conversation',
    referenceId: '  conv-real-123  ',
  });
  assert.equal(convPayload.delaySeconds, 3);
  assert.deepEqual(convPayload.data, {
    type: 'NewMessage',
    referenceType: 'Conversation',
    referenceId: 'conv-real-123',
  });
  assert.equal('notificationId' in convPayload.data, false);

  const listingPayload = buildDevLocalNotificationPayload({
    kind: 'listing',
    referenceId: 'listing-real-456',
  });
  assert.equal(listingPayload.delaySeconds, 3);
  assert.deepEqual(listingPayload.data, {
    type: 'NewListing',
    referenceType: 'Listing',
    referenceId: 'listing-real-456',
  });
  assert.equal('notificationId' in listingPayload.data, false);

  assert.throws(
    () => buildDevLocalNotificationPayload({ kind: 'conversation', referenceId: '   ' }),
    /Conversation ID veya Listing ID/
  );
});

test('scheduleDevLocalNotificationWithDeps enforces __DEV__, iOS platform, and permission checks', async () => {
  let permissionCalls = 0;
  let scheduleCalls = 0;

  // Production (__DEV__ === false) must never check permissions or schedule
  await assert.rejects(
    () =>
      scheduleDevLocalNotificationWithDeps(
        { kind: 'conversation', referenceId: 'conv-1' },
        {
          isDev: false,
          platform: 'ios',
          ensurePermission: async () => {
            permissionCalls += 1;
            return true;
          },
          schedule: async () => {
            scheduleCalls += 1;
            return 'id-1';
          },
        }
      ),
    /__DEV__/
  );
  assert.equal(permissionCalls, 0);
  assert.equal(scheduleCalls, 0);

  // Android must never schedule this iOS dev test
  await assert.rejects(
    () =>
      scheduleDevLocalNotificationWithDeps(
        { kind: 'listing', referenceId: 'listing-1' },
        {
          isDev: true,
          platform: 'android',
          ensurePermission: async () => {
            permissionCalls += 1;
            return true;
          },
          schedule: async () => {
            scheduleCalls += 1;
            return 'id-2';
          },
        }
      ),
    /yalnızca iOS/
  );
  assert.equal(permissionCalls, 0);
  assert.equal(scheduleCalls, 0);

  // Permission denied must fail clearly without scheduling
  await assert.rejects(
    () =>
      scheduleDevLocalNotificationWithDeps(
        { kind: 'listing', referenceId: 'listing-1' },
        {
          isDev: true,
          platform: 'ios',
          ensurePermission: async () => {
            permissionCalls += 1;
            return false;
          },
          schedule: async () => {
            scheduleCalls += 1;
            return 'id-3';
          },
        }
      ),
    /Bildirim izni/
  );
  assert.equal(permissionCalls, 1);
  assert.equal(scheduleCalls, 0);

  // Valid iOS dev run schedules with 3s delay
  let scheduledPayload = null;
  const result = await scheduleDevLocalNotificationWithDeps(
    { kind: 'conversation', referenceId: 'conv-99' },
    {
      isDev: true,
      platform: 'ios',
      ensurePermission: async () => true,
      schedule: async (payload) => {
        scheduleCalls += 1;
        scheduledPayload = payload;
        return 'local-notif-1';
      },
    }
  );
  assert.equal(result.identifier, 'local-notif-1');
  assert.equal(scheduleCalls, 1);
  assert.equal(scheduledPayload.delaySeconds, 3);
  assert.equal(scheduledPayload.data.referenceId, 'conv-99');
});
