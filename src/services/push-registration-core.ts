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
