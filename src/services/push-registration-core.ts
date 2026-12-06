export type PushRegistrationStatus =
  | 'registered'
  | 'permission_denied'
  | 'simulator_or_web'
  | 'expo_go_android_unsupported'
  | 'missing_project_id'
  | 'error';

export interface PushRegistrationResult {
  status: PushRegistrationStatus;
  token?: string;
}

export type PushRegistrationTrigger = 'initial' | 'foreground' | 'token_refresh';

export interface PushRegistrationCoordinatorDeps {
  now?: () => number;
  random?: () => number;
  isSupportedEnvironment: () => PushRegistrationStatus | null;
  ensureChannels: () => Promise<void>;
  ensurePermission: () => Promise<boolean>;
  getProjectId: () => string | undefined;
  fetchExpoPushToken: (projectId: string) => Promise<string | null>;
  registerTokenWithBackend: (expoPushToken: string) => Promise<void>;
  unregisterTokenWithBackend: (expoPushToken: string) => Promise<void>;
  getStoredToken: () => Promise<string | null>;
  setStoredToken: (expoPushToken: string) => Promise<void>;
  deleteStoredToken: () => Promise<void>;
  onErrorLog?: (context: 'fetch' | 'sync', error: unknown, nextRetryMs: number) => void;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  rateLimitMinBackoffMs?: number;
  foregroundCooldownMs?: number;
}

interface FailureRecord {
  key: string;
  consecutiveFailures: number;
  nextRetryAtMs: number;
}

const DEFAULT_BASE_BACKOFF_MS = 5_000;
const DEFAULT_MAX_BACKOFF_MS = 5 * 60_000;
const DEFAULT_RATE_LIMIT_MIN_BACKOFF_MS = 15_000;
const DEFAULT_FOREGROUND_COOLDOWN_MS = 15_000;

export interface InstallationIdDeps {
  getStoredId: () => Promise<string | null>;
  setStoredId: (id: string) => Promise<void>;
  generateUuid?: () => string;
}

/**
 * Generates an RFC 4122 v4 UUID using Web Crypto when available, with a
 * Math.random fallback for runtimes without crypto.getRandomValues.
 */
export function generateUuidV4(): string {
  const cryptoObj = (
    globalThis as {
      crypto?: {
        randomUUID?: () => string;
        getRandomValues?: (arr: Uint8Array) => Uint8Array;
      };
    }
  ).crypto;

  if (typeof cryptoObj?.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof cryptoObj?.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // RFC 4122 v4 version (4) and variant (10xx) bits.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Resolves a persistent per-installation UUID, deduplicating concurrent callers
 * so two simultaneous lookups never generate different IDs.
 */
export class InstallationIdProvider {
  private readonly deps: InstallationIdDeps;
  private cachedId: string | null = null;
  private inFlight: Promise<string> | null = null;

  constructor(deps: InstallationIdDeps) {
    this.deps = deps;
  }

  public async getOrCreateId(): Promise<string> {
    if (this.cachedId) {
      return this.cachedId;
    }

    if (this.inFlight) {
      return this.inFlight;
    }

    const promise = this.resolveInternal().finally(() => {
      if (this.inFlight === promise) {
        this.inFlight = null;
      }
    });

    this.inFlight = promise;
    return promise;
  }

  private async resolveInternal(): Promise<string> {
    const existing = (await this.deps.getStoredId())?.trim();
    if (existing) {
      this.cachedId = existing;
      return existing;
    }

    const created = (this.deps.generateUuid ?? generateUuidV4)().trim();
    this.cachedId = created;
    await this.deps.setStoredId(created);
    return created;
  }
}

export interface PermissionSnapshot {
  status: string;
  granted?: boolean;
  canAskAgain?: boolean;
  isProvisionalIos?: boolean;
}

export interface EnsurePushPermissionDeps {
  platform: string;
  getPermissions: () => Promise<PermissionSnapshot>;
  requestPermissions: (options?: {
    ios?: { allowAlert: boolean; allowBadge: boolean; allowSound: boolean };
  }) => Promise<PermissionSnapshot>;
}

/**
 * Checks and (when appropriate) requests notification permissions.
 * - On iOS: requests alert/badge/sound explicitly and never re-prompts if previously denied.
 * - On Android/other: preserves the existing permission check flow.
 */
export async function ensurePushPermission(deps: EnsurePushPermissionDeps): Promise<boolean> {
  const existing = await deps.getPermissions();

  if (deps.platform === 'ios') {
    if (existing.granted || existing.status === 'granted' || existing.isProvisionalIos) {
      return true;
    }

    // Apple does not re-display the prompt after denial; avoid repeated requestPermissionsAsync calls.
    if (existing.status === 'denied' || existing.canAskAgain === false) {
      return false;
    }

    const requested = await deps.requestPermissions({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });
    return Boolean(
      requested.granted || requested.status === 'granted' || requested.isProvisionalIos
    );
  }

  let finalStatus = existing.status;
  if (existing.status !== 'granted') {
    const requested = await deps.requestPermissions();
    finalStatus = requested.status;
  }
  return finalStatus === 'granted';
}

export type DevLocalNotificationKind = 'conversation' | 'listing';

export interface DevLocalNotificationInput {
  kind: DevLocalNotificationKind;
  referenceId: string;
  delaySeconds?: number;
}

export interface DevLocalNotificationPayload {
  title: string;
  body: string;
  sound: 'default';
  data: {
    type: 'NewMessage' | 'NewListing';
    referenceType: 'Conversation' | 'Listing';
    referenceId: string;
  };
  delaySeconds: number;
}

/**
 * Builds a dev-only local notification payload without `notificationId` so tapping
 * exercises deep linking without triggering backend mark-as-read calls.
 */
export function buildDevLocalNotificationPayload(
  input: DevLocalNotificationInput
): DevLocalNotificationPayload {
  const referenceId = input.referenceId.trim();
  if (!referenceId) {
    throw new Error('Lütfen geçerli bir Conversation ID veya Listing ID girin.');
  }

  const delaySeconds = input.delaySeconds ?? 3;

  if (input.kind === 'conversation') {
    return {
      title: 'Test Mesaj Bildirimi',
      body: `Sohbet (${referenceId}) için 3 sn gecikmeli test bildirimi.`,
      sound: 'default',
      data: {
        type: 'NewMessage',
        referenceType: 'Conversation',
        referenceId,
      },
      delaySeconds,
    };
  }

  return {
    title: 'Test İlan Bildirimi',
    body: `İlan (${referenceId}) için 3 sn gecikmeli test bildirimi.`,
    sound: 'default',
    data: {
      type: 'NewListing',
      referenceType: 'Listing',
      referenceId,
    },
    delaySeconds,
  };
}

export interface ScheduleDevLocalNotificationDeps {
  isDev: boolean;
  platform: string;
  ensurePermission: () => Promise<boolean>;
  schedule: (payload: DevLocalNotificationPayload) => Promise<string>;
}

/**
 * Schedules a dev-only iOS local notification via injected dependencies.
 * Never schedules in production (`!isDev`) or on non-iOS platforms.
 */
export async function scheduleDevLocalNotificationWithDeps(
  input: DevLocalNotificationInput,
  deps: ScheduleDevLocalNotificationDeps
): Promise<{ identifier: string; payload: DevLocalNotificationPayload }> {
  if (!deps.isDev) {
    throw new Error('Yerel test bildirimi yalnızca geliştirme (__DEV__) ortamında kullanılabilir.');
  }

  if (deps.platform !== 'ios') {
    throw new Error('Bu yerel bildirim testi yalnızca iOS geliştirme ortamı içindir.');
  }

  const payload = buildDevLocalNotificationPayload(input);
  const granted = await deps.ensurePermission();
  if (!granted) {
    throw new Error('Bildirim izni verilmedi. iOS Ayarlar üzerinden Vefalaş bildirim iznini açın.');
  }

  const identifier = await deps.schedule(payload);
  return { identifier, payload };
}

function extractErrorStatus(error: unknown): number | null {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number') {
      return status;
    }
  }
  return null;
}

export class PushRegistrationCoordinator {
  private readonly deps: PushRegistrationCoordinatorDeps;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly rateLimitMinBackoffMs: number;
  private readonly foregroundCooldownMs: number;

  private lastRegisteredKey: string | null = null;
  private lastRegisteredToken: string | null = null;
  private inFlightRegistration: { userId: string; promise: Promise<PushRegistrationResult> } | null =
    null;
  private inFlightSync: { key: string; promise: Promise<PushRegistrationResult> } | null = null;
  private syncFailure: FailureRecord | null = null;
  private fetchFailure: FailureRecord | null = null;
  private lastForegroundAttemptAtMs: number | null = null;

  constructor(deps: PushRegistrationCoordinatorDeps) {
    this.deps = deps;
    this.now = deps.now ?? (() => Date.now());
    this.random = deps.random ?? (() => Math.random());
    this.baseBackoffMs = deps.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS;
    this.maxBackoffMs = deps.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;
    this.rateLimitMinBackoffMs = deps.rateLimitMinBackoffMs ?? DEFAULT_RATE_LIMIT_MIN_BACKOFF_MS;
    this.foregroundCooldownMs = deps.foregroundCooldownMs ?? DEFAULT_FOREGROUND_COOLDOWN_MS;
  }

  public isRegisteredForUser(userId: string): boolean {
    return (
      this.lastRegisteredKey !== null &&
      this.lastRegisteredToken !== null &&
      this.lastRegisteredKey.startsWith(`${userId}:`)
    );
  }

  public async registerForUser(
    userId: string,
    trigger: PushRegistrationTrigger = 'initial'
  ): Promise<PushRegistrationResult> {
    const unsupported = this.deps.isSupportedEnvironment();
    if (unsupported) {
      return { status: unsupported };
    }

    if (this.isRegisteredForUser(userId) && this.lastRegisteredToken) {
      return { status: 'registered', token: this.lastRegisteredToken };
    }

    if (this.inFlightRegistration?.userId === userId) {
      return this.inFlightRegistration.promise;
    }

    const currentMs = this.now();

    if (trigger === 'foreground') {
      if (
        this.lastForegroundAttemptAtMs !== null &&
        currentMs - this.lastForegroundAttemptAtMs < this.foregroundCooldownMs
      ) {
        return { status: 'error' };
      }
      this.lastForegroundAttemptAtMs = currentMs;
    }

    if (this.fetchFailure?.key === userId && currentMs < this.fetchFailure.nextRetryAtMs) {
      return { status: 'error' };
    }

    if (
      this.syncFailure &&
      this.syncFailure.key.startsWith(`${userId}:`) &&
      currentMs < this.syncFailure.nextRetryAtMs
    ) {
      return { status: 'error' };
    }

    const promise = this.performRegisterForUser(userId).finally(() => {
      if (this.inFlightRegistration?.promise === promise) {
        this.inFlightRegistration = null;
      }
    });

    this.inFlightRegistration = { userId, promise };
    return promise;
  }

  public async syncTokenForUser(
    userId: string,
    expoPushToken: string
  ): Promise<PushRegistrationResult> {
    const normalizedToken = expoPushToken.trim();
    if (!normalizedToken) {
      return { status: 'error' };
    }

    const registrationKey = `${userId}:${normalizedToken}`;
    if (this.lastRegisteredKey === registrationKey) {
      return { status: 'registered', token: normalizedToken };
    }

    if (this.inFlightSync?.key === registrationKey) {
      return this.inFlightSync.promise;
    }

    const currentMs = this.now();
    if (
      this.syncFailure?.key === registrationKey &&
      currentMs < this.syncFailure.nextRetryAtMs
    ) {
      return { status: 'error' };
    }

    const promise = this.performSyncTokenForUser(registrationKey, normalizedToken).finally(() => {
      if (this.inFlightSync?.promise === promise) {
        this.inFlightSync = null;
      }
    });

    this.inFlightSync = { key: registrationKey, promise };
    return promise;
  }

  public async unregister(): Promise<void> {
    const tokenToRemove = this.lastRegisteredToken ?? (await this.deps.getStoredToken());
    this.clearCachedState();
    await this.deps.deleteStoredToken();

    if (!tokenToRemove) {
      return;
    }

    try {
      await this.deps.unregisterTokenWithBackend(tokenToRemove);
    } catch {
      // Best-effort unregister during logout; never block local session teardown.
    }
  }

  public clearCache(): void {
    this.clearCachedState();
    void this.deps.deleteStoredToken();
  }

  private clearCachedState(): void {
    this.lastRegisteredKey = null;
    this.lastRegisteredToken = null;
    this.syncFailure = null;
    this.fetchFailure = null;
    this.lastForegroundAttemptAtMs = null;
  }

  private computeBackoffDelayMs(consecutiveFailures: number, error: unknown): number {
    const expDelay = Math.min(
      this.maxBackoffMs,
      this.baseBackoffMs * 2 ** Math.max(0, consecutiveFailures - 1)
    );
    const clampedRandom = Math.min(1, Math.max(0, this.random()));
    const jitteredDelay = Math.round(expDelay * (0.5 + clampedRandom * 0.5));
    const status = extractErrorStatus(error);
    if (status === 429) {
      return Math.max(jitteredDelay, this.rateLimitMinBackoffMs);
    }
    return jitteredDelay;
  }

  private async performRegisterForUser(userId: string): Promise<PushRegistrationResult> {
    try {
      await this.deps.ensureChannels();

      const granted = await this.deps.ensurePermission();
      if (!granted) {
        return { status: 'permission_denied' };
      }

      const projectId = this.deps.getProjectId();
      if (!projectId) {
        return { status: 'missing_project_id' };
      }

      const expoPushToken = (await this.deps.fetchExpoPushToken(projectId))?.trim();
      if (!expoPushToken) {
        return { status: 'error' };
      }

      this.fetchFailure = null;
      return await this.syncTokenForUser(userId, expoPushToken);
    } catch (err) {
      const consecutiveFailures =
        (this.fetchFailure?.key === userId ? this.fetchFailure.consecutiveFailures : 0) + 1;
      const delayMs = this.computeBackoffDelayMs(consecutiveFailures, err);
      this.fetchFailure = {
        key: userId,
        consecutiveFailures,
        nextRetryAtMs: this.now() + delayMs,
      };
      this.deps.onErrorLog?.('fetch', err, delayMs);
      return { status: 'error' };
    }
  }

  private async performSyncTokenForUser(
    registrationKey: string,
    normalizedToken: string
  ): Promise<PushRegistrationResult> {
    try {
      await this.deps.registerTokenWithBackend(normalizedToken);
      this.lastRegisteredKey = registrationKey;
      this.lastRegisteredToken = normalizedToken;
      this.syncFailure = null;
      this.fetchFailure = null;
      await this.deps.setStoredToken(normalizedToken);
      return { status: 'registered', token: normalizedToken };
    } catch (err) {
      const consecutiveFailures =
        (this.syncFailure?.key === registrationKey ? this.syncFailure.consecutiveFailures : 0) + 1;
      const delayMs = this.computeBackoffDelayMs(consecutiveFailures, err);
      this.syncFailure = {
        key: registrationKey,
        consecutiveFailures,
        nextRetryAtMs: this.now() + delayMs,
      };
      this.deps.onErrorLog?.('sync', err, delayMs);
      return { status: 'error' };
    }
  }
}
