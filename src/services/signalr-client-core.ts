import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';

import type {
  ConversationDeletedEventDto,
  ConversationUpdatedEventDto,
  MessageDeletedEventDto,
  MessageDeliveredEventDto,
  MessageDto,
  MessagesReadEventDto,
  NotificationReceivedEventDto,
  NotificationUnreadCountDto,
} from '../types/api';

export type SignalRConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

type Listener<T> = (payload: T) => void;
type VoidListener = () => void;

export interface SignalRHubConnectionLike {
  readonly state: HubConnectionState;
  start(): Promise<void>;
  stop(): Promise<void>;
  invoke(methodName: string, ...args: unknown[]): Promise<unknown>;
  on(methodName: string, newMethod: (...args: any[]) => void): void;
  onreconnecting(callback: (error?: Error) => void): void;
  onreconnected(callback: (connectionId?: string) => void): void;
  onclose(callback: (error?: Error) => void): void;
}

export interface SignalRClientDeps {
  getHubUrl: () => string;
  getAccessToken: () => Promise<string | null>;
  refreshSession: () => Promise<string | null>;
  createConnection?: (
    hubUrl: string,
    accessTokenFactory: () => Promise<string>
  ) => SignalRHubConnectionLike;
  nowMs?: () => number;
}

const EXPIRY_SAFETY_BUFFER_MS = 30_000;

function decodeBase64UrlToUtf8(base64Url: string): string | null {
  try {
    const normalized = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);

    if (typeof globalThis.atob === 'function') {
      return globalThis.atob(padded);
    }

    const BufferCtor = (
      globalThis as unknown as {
        Buffer?: { from(input: string, enc: string): { toString(enc: string): string } };
      }
    ).Buffer;
    if (BufferCtor) {
      return BufferCtor.from(padded, 'base64').toString('utf8');
    }

    return null;
  } catch {
    return null;
  }
}

export function isJwtExpiredOrNearExpiry(
  token: string,
  nowMs: number = Date.now(),
  bufferMs: number = EXPIRY_SAFETY_BUFFER_MS
): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }

  const payloadText = decodeBase64UrlToUtf8(parts[1]);
  if (!payloadText) {
    return false;
  }

  try {
    const payload = JSON.parse(payloadText) as { exp?: unknown };
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
      return false;
    }

    return nowMs >= payload.exp * 1000 - bufferMs;
  } catch {
    return false;
  }
}

function isAuthError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return (
    message.includes('401') ||
    message.toLowerCase().includes('unauthorized') ||
    message.toLowerCase().includes('revoked') ||
    message.toLowerCase().includes('expired')
  );
}

function createDefaultHubConnection(
  hubUrl: string,
  accessTokenFactory: () => Promise<string>
): HubConnection {
  return new HubConnectionBuilder()
    .withUrl(hubUrl, { accessTokenFactory })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 20000])
    // Disable client logging to ensure tokens/URLs are never emitted to logs.
    .configureLogging(LogLevel.None)
    .build();
}

export class SignalRChatClient {
  private readonly getHubUrl: () => string;
  private readonly getAccessToken: () => Promise<string | null>;
  private readonly refreshSession: () => Promise<string | null>;
  private readonly createConnection: (
    hubUrl: string,
    accessTokenFactory: () => Promise<string>
  ) => SignalRHubConnectionLike;
  private readonly nowMs: () => number;

  private connection: SignalRHubConnectionLike | null = null;
  private startPromise: Promise<void> | null = null;
  private reconnectPromise: Promise<void> | null = null;
  private state: SignalRConnectionState = 'disconnected';
  private joinedConversations = new Set<string>();

  // Incremented ONLY on stop() (logout/teardown) so stale in-flight connects or refreshes
  // can never revive a connection after logout.
  private sessionEpoch = 0;
  private desiredConnected = false;
  private connectedToken: string | null = null;
  private lastFactoryToken: string | null = null;
  private reconnectQueued = false;
  private lastStartFailureWasAuth = false;

  private readonly messageListeners = new Set<Listener<MessageDto>>();
  private readonly messagesReadListeners = new Set<Listener<MessagesReadEventDto>>();
  private readonly messageDeliveredListeners = new Set<Listener<MessageDeliveredEventDto>>();
  private readonly messageDeletedListeners = new Set<Listener<MessageDeletedEventDto>>();
  private readonly conversationUpdatedListeners = new Set<Listener<ConversationUpdatedEventDto>>();
  private readonly conversationDeletedListeners = new Set<Listener<ConversationDeletedEventDto>>();
  private readonly notificationReceivedListeners = new Set<Listener<NotificationReceivedEventDto>>();
  private readonly notificationUnreadCountListeners = new Set<Listener<NotificationUnreadCountDto>>();
  private readonly stateListeners = new Set<Listener<SignalRConnectionState>>();
  private readonly reconnectedListeners = new Set<VoidListener>();

  public constructor(deps: SignalRClientDeps) {
    this.getHubUrl = deps.getHubUrl;
    this.getAccessToken = deps.getAccessToken;
    this.refreshSession = deps.refreshSession;
    this.createConnection = deps.createConnection ?? createDefaultHubConnection;
    this.nowMs = deps.nowMs ?? (() => Date.now());
  }

  public getState(): SignalRConnectionState {
    return this.state;
  }

  public onReceiveMessage(listener: Listener<MessageDto>): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  public onMessagesRead(listener: Listener<MessagesReadEventDto>): () => void {
    this.messagesReadListeners.add(listener);
    return () => this.messagesReadListeners.delete(listener);
  }

  public onMessageDelivered(listener: Listener<MessageDeliveredEventDto>): () => void {
    this.messageDeliveredListeners.add(listener);
    return () => this.messageDeliveredListeners.delete(listener);
  }

  public onMessageDeleted(listener: Listener<MessageDeletedEventDto>): () => void {
    this.messageDeletedListeners.add(listener);
    return () => this.messageDeletedListeners.delete(listener);
  }

  public onConversationUpdated(listener: Listener<ConversationUpdatedEventDto>): () => void {
    this.conversationUpdatedListeners.add(listener);
    return () => this.conversationUpdatedListeners.delete(listener);
  }

  public onConversationDeleted(listener: Listener<ConversationDeletedEventDto>): () => void {
    this.conversationDeletedListeners.add(listener);
    return () => this.conversationDeletedListeners.delete(listener);
  }

  public onNotificationReceived(listener: Listener<NotificationReceivedEventDto>): () => void {
    this.notificationReceivedListeners.add(listener);
    return () => this.notificationReceivedListeners.delete(listener);
  }

  public onNotificationUnreadCountUpdated(
    listener: Listener<NotificationUnreadCountDto>
  ): () => void {
    this.notificationUnreadCountListeners.add(listener);
    return () => this.notificationUnreadCountListeners.delete(listener);
  }

  public onConnectionStateChanged(listener: Listener<SignalRConnectionState>): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  public onReconnected(listener: VoidListener): () => void {
    this.reconnectedListeners.add(listener);
    return () => this.reconnectedListeners.delete(listener);
  }

  public async start(): Promise<void> {
    this.desiredConnected = true;

    if (this.connection?.state === HubConnectionState.Connected) {
      this.setState('connected');
      return;
    }

    if (this.startPromise) {
      return this.startPromise;
    }

    const epoch = this.sessionEpoch;
    this.startPromise = this.connectInternal(epoch).finally(() => {
      this.startPromise = null;
    });

    return this.startPromise;
  }

  public async stop(): Promise<void> {
    this.desiredConnected = false;
    this.reconnectQueued = false;
    this.sessionEpoch += 1;
    this.connectedToken = null;
    this.lastFactoryToken = null;
    this.joinedConversations.clear();

    const existing = this.connection;
    this.connection = null;
    this.setState('disconnected');

    if (existing) {
      try {
        await existing.stop();
      } catch {
        // Ignore transport close errors during teardown.
      }
    }
  }

  /**
   * Single-flight token-refresh reconnection:
   * - Never interrupts an active connectInternal() handshake that is already refreshing the token.
   * - Never revives a stopped/logged-out session.
   * - Skips redundant teardown when already connected with the newest access token.
   * - Preserves joined conversation rooms and notifies reconnected listeners once live.
   */
  public async reconnectWithFreshToken(): Promise<void> {
    if (!this.desiredConnected) {
      return;
    }

    if (this.reconnectPromise) {
      this.reconnectQueued = true;
      return this.reconnectPromise;
    }

    const epoch = this.sessionEpoch;
    this.reconnectPromise = this.executeReconnectLoop(epoch).finally(() => {
      this.reconnectPromise = null;
    });

    return this.reconnectPromise;
  }

  public async joinConversation(conversationId: string): Promise<void> {
    this.joinedConversations.add(conversationId);
    if (this.connection?.state === HubConnectionState.Connected) {
      try {
        await this.connection.invoke('JoinConversation', conversationId);
      } catch {
        // REST endpoints remain authoritative even if group join transiently fails.
      }
    }
  }

  public async leaveConversation(conversationId: string): Promise<void> {
    this.joinedConversations.delete(conversationId);
    if (this.connection?.state === HubConnectionState.Connected) {
      try {
        await this.connection.invoke('LeaveConversation', conversationId);
      } catch {
        // Ignore teardown errors.
      }
    }
  }

  public async acknowledgeDelivered(conversationId: string, messageId: string): Promise<void> {
    if (this.connection?.state === HubConnectionState.Connected) {
      try {
        await this.connection.invoke('AcknowledgeDelivered', conversationId, messageId);
      } catch {
        // Best-effort delivery receipt.
      }
    }
  }

  private async executeReconnectLoop(epoch: number): Promise<void> {
    do {
      this.reconnectQueued = false;

      if (this.startPromise) {
        await this.startPromise.catch(() => {});
      }

      if (!this.isEpochActive(epoch)) {
        return;
      }

      const latestToken = await this.getAccessToken();
      if (!this.isEpochActive(epoch) || !latestToken) {
        return;
      }

      // If start() (or a prior automatic reconnect) already connected with this exact token,
      // do not tear down a healthy socket.
      if (
        this.connection?.state === HubConnectionState.Connected &&
        this.connectedToken === latestToken
      ) {
        this.setState('connected');
        continue;
      }

      const previous = this.connection;
      this.connection = null;
      this.connectedToken = null;
      if (previous) {
        try {
          await previous.stop();
        } catch {
          // Ignore teardown errors on stale connection.
        }
      }

      if (!this.isEpochActive(epoch)) {
        return;
      }

      this.startPromise = this.connectInternal(epoch, true).finally(() => {
        this.startPromise = null;
      });
      await this.startPromise;
    } while (this.reconnectQueued && this.isEpochActive(epoch));
  }

  private async connectInternal(
    epoch: number,
    emitReconnectedOnSuccess = false
  ): Promise<void> {
    const initialToken = await this.resolveUsableToken(epoch);
    if (!this.isEpochActive(epoch)) {
      return;
    }

    if (!initialToken) {
      this.setState('disconnected');
      return;
    }

    this.setState(emitReconnectedOnSuccess ? 'reconnecting' : 'connecting');

    const started = await this.tryStartFreshConnection(epoch, initialToken);
    if (started) {
      if (emitReconnectedOnSuccess) {
        this.notifyReconnected();
      }
      return;
    }

    if (!this.isEpochActive(epoch)) {
      return;
    }

    // Initial connection failed — if caused by 401/auth rejection, refresh once and build a brand-new connection.
    if (this.lastStartFailureWasAuth) {
      const refreshedToken = await this.refreshSession();
      if (!this.isEpochActive(epoch)) {
        return;
      }

      if (refreshedToken) {
        const retried = await this.tryStartFreshConnection(epoch, refreshedToken);
        if (retried) {
          this.notifyReconnected();
          return;
        }
      }
    }

    if (this.isEpochActive(epoch) && this.connection === null) {
      this.setState('disconnected');
    }
  }

  private async tryStartFreshConnection(
    epoch: number,
    expectedToken: string
  ): Promise<boolean> {
    this.lastStartFailureWasAuth = false;

    const conn = this.buildConnection(epoch);
    this.connection = conn;

    try {
      await conn.start();
      if (!this.isEpochActive(epoch) || this.connection !== conn) {
        await conn.stop().catch(() => {});
        return false;
      }

      this.connectedToken = this.lastFactoryToken ?? expectedToken;
      this.setState('connected');
      await this.rejoinConversations(conn, epoch);
      return true;
    } catch (error) {
      this.lastStartFailureWasAuth = isAuthError(error);
      if (this.connection === conn) {
        this.connection = null;
        this.connectedToken = null;
      }
      await conn.stop().catch(() => {});
      return false;
    }
  }

  private async resolveUsableToken(epoch: number): Promise<string | null> {
    const token = await this.getAccessToken();
    if (!this.isEpochActive(epoch) || !token) {
      return null;
    }

    if (isJwtExpiredOrNearExpiry(token, this.nowMs())) {
      const refreshed = await this.refreshSession();
      if (!this.isEpochActive(epoch)) {
        return null;
      }
      return refreshed;
    }

    return token;
  }

  private buildConnection(epoch: number): SignalRHubConnectionLike {
    const conn = this.createConnection(this.getHubUrl(), async () => {
      if (!this.isEpochActive(epoch)) {
        return '';
      }

      const usable = await this.resolveUsableToken(epoch);
      if (!this.isEpochActive(epoch) || !usable) {
        return '';
      }

      this.lastFactoryToken = usable;
      return usable;
    });

    conn.on('ReceiveMessage', (payload: MessageDto) => {
      if (!this.isEpochActive(epoch) || this.connection !== conn) return;
      for (const listener of this.messageListeners) {
        listener(payload);
      }
    });

    conn.on('MessagesRead', (payload: MessagesReadEventDto) => {
      if (!this.isEpochActive(epoch) || this.connection !== conn) return;
      for (const listener of this.messagesReadListeners) {
        listener(payload);
      }
    });

    conn.on('MessageDelivered', (payload: MessageDeliveredEventDto) => {
      if (!this.isEpochActive(epoch) || this.connection !== conn) return;
      for (const listener of this.messageDeliveredListeners) {
        listener(payload);
      }
    });

    conn.on('MessageDeleted', (payload: MessageDeletedEventDto) => {
      if (!this.isEpochActive(epoch) || this.connection !== conn) return;
      for (const listener of this.messageDeletedListeners) {
        listener(payload);
      }
    });

    conn.on('ConversationUpdated', (payload: ConversationUpdatedEventDto) => {
      if (!this.isEpochActive(epoch) || this.connection !== conn) return;
      for (const listener of this.conversationUpdatedListeners) {
        listener(payload);
      }
    });

    conn.on('ConversationDeleted', (payload: ConversationDeletedEventDto) => {
      if (!this.isEpochActive(epoch) || this.connection !== conn) return;
      for (const listener of this.conversationDeletedListeners) {
        listener(payload);
      }
    });

    conn.on('NotificationReceived', (payload: NotificationReceivedEventDto) => {
      if (!this.isEpochActive(epoch) || this.connection !== conn) return;
      for (const listener of this.notificationReceivedListeners) {
        listener(payload);
      }
    });

    conn.on('NotificationUnreadCountUpdated', (payload: NotificationUnreadCountDto) => {
      if (!this.isEpochActive(epoch) || this.connection !== conn) return;
      for (const listener of this.notificationUnreadCountListeners) {
        listener(payload);
      }
    });

    conn.onreconnecting(() => {
      if (this.isEpochActive(epoch) && this.connection === conn) {
        this.setState('reconnecting');
      }
    });

    conn.onreconnected(async () => {
      if (!this.isEpochActive(epoch) || this.connection !== conn) {
        await conn.stop().catch(() => {});
        return;
      }
      this.connectedToken = this.lastFactoryToken ?? (await this.getAccessToken());
      this.setState('connected');
      await this.rejoinConversations(conn, epoch);
      if (this.isEpochActive(epoch) && this.connection === conn) {
        this.notifyReconnected();
      }
    });

    conn.onclose((error) => {
      if (this.connection !== conn) {
        return;
      }

      this.connection = null;
      this.connectedToken = null;
      this.setState('disconnected');

      // If an established socket was closed due to auth expiration/revocation while the user
      // is still authenticated, attempt one single-flight refresh + reconnect.
      if (this.isEpochActive(epoch) && error && isAuthError(error)) {
        void this.refreshSession().then((refreshed) => {
          if (refreshed && this.isEpochActive(epoch)) {
            void this.reconnectWithFreshToken();
          }
        });
      }
    });

    return conn;
  }

  private isEpochActive(epoch: number): boolean {
    return this.desiredConnected && this.sessionEpoch === epoch;
  }

  private async rejoinConversations(
    conn: SignalRHubConnectionLike,
    epoch: number
  ): Promise<void> {
    for (const conversationId of this.joinedConversations) {
      if (!this.isEpochActive(epoch) || conn.state !== HubConnectionState.Connected) {
        break;
      }
      try {
        await conn.invoke('JoinConversation', conversationId);
      } catch {
        // Ignore individual group rejoin failures.
      }
    }
  }

  private notifyReconnected(): void {
    for (const listener of this.reconnectedListeners) {
      listener();
    }
  }

  private setState(next: SignalRConnectionState): void {
    if (this.state === next) return;
    this.state = next;
    for (const listener of this.stateListeners) {
      listener(next);
    }
  }
}
