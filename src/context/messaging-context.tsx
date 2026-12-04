import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { apiClient } from '@/services/api-client';
import { ApiError, getErrorMessage } from '@/services/api-error';
import { messagingService } from '@/services/messaging-service';
import { setForegroundActiveConversationId } from '@/services/push-notifications';
import {
  signalRClient,
  type SignalRConnectionState,
} from '@/services/signalr-client';
import type { ConversationDto } from '@/types/api';

interface MessagingContextValue {
  conversations: ConversationDto[];
  totalUnreadCount: number;
  isLoadingConversations: boolean;
  conversationsError: string | null;
  connectionState: SignalRConnectionState;
  refreshConversations: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  openConversationForListing: (listingId: string) => Promise<ConversationDto>;
  deleteConversation: (conversationId: string) => Promise<void>;
  isDeletingConversation: (conversationId: string) => boolean;
  markConversationRead: (conversationId: string) => Promise<void>;
  setActiveConversationId: (conversationId: string | null) => void;
  ensureRealtimeConnected: () => Promise<void>;
}

const MessagingContext = createContext<MessagingContextValue | null>(null);

function sortConversationsByActivity(list: ConversationDto[]): ConversationDto[] {
  return [...list].sort((a, b) => {
    const timeA = new Date(a.lastMessageAtUtc ?? a.createdAtUtc).getTime();
    const timeB = new Date(b.lastMessageAtUtc ?? b.createdAtUtc).getTime();
    return timeB - timeA;
  });
}

export function MessagingProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const userId = user?.id ?? null;

  const [conversations, setConversations] = useState<ConversationDto[]>([]);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [conversationsError, setConversationsError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<SignalRConnectionState>('disconnected');
  const [deletingConversationIds, setDeletingConversationIds] = useState<Set<string>>(
    () => new Set()
  );

  const activeConversationIdRef = useRef<string | null>(null);
  const deletingIdsRef = useRef<Set<string>>(new Set());

  const refreshUnreadCount = useCallback(async () => {
    if (!isAuthenticated) {
      setTotalUnreadCount(0);
      return;
    }

    try {
      const res = await messagingService.getUnreadCount();
      setTotalUnreadCount(res.unreadCount);
    } catch {
      // Keep previous badge count on transient errors.
    }
  }, [isAuthenticated]);

  const refreshConversations = useCallback(async () => {
    if (!isAuthenticated) {
      setConversations([]);
      setTotalUnreadCount(0);
      setConversationsError(null);
      return;
    }

    setIsLoadingConversations(true);
    setConversationsError(null);
    try {
      const [convPage, unreadRes] = await Promise.all([
        messagingService.getConversations({ page: 1, pageSize: 50 }),
        messagingService.getUnreadCount(),
      ]);
      setConversations(sortConversationsByActivity(convPage.items));
      setTotalUnreadCount(unreadRes.unreadCount);
    } catch (err) {
      setConversationsError(getErrorMessage(err, 'Konuşmalar yüklenirken bir sorun oluştu.'));
    } finally {
      setIsLoadingConversations(false);
    }
  }, [isAuthenticated]);

  const ensureRealtimeConnected = useCallback(async () => {
    if (!isAuthenticated) return;
    await signalRClient.start();
  }, [isAuthenticated]);

  // Connect SignalR & load conversations when authenticated; cleanly tear down on logout.
  useEffect(() => {
    let cancelled = false;

    const unsubState = signalRClient.onConnectionStateChanged((next) => {
      if (!cancelled) {
        setConnectionState(next);
      }
    });

    if (!isAuthenticated || !userId) {
      // Synchronously stop SignalR immediately on logout or session clear so no stale socket
      // or in-flight reconnect can outlive the user session.
      activeConversationIdRef.current = null;
      deletingIdsRef.current.clear();
      void signalRClient.stop();

      void Promise.resolve().then(() => {
        if (cancelled) return;
        setConversations([]);
        setTotalUnreadCount(0);
        setConversationsError(null);
        setConnectionState('disconnected');
        setDeletingConversationIds(new Set());
      });

      return () => {
        cancelled = true;
        unsubState();
      };
    }

    void Promise.resolve().then(() => {
      if (cancelled) return;
      void refreshConversations();
      void signalRClient.start();
    });

    const unsubMessage = signalRClient.onReceiveMessage((msg) => {
      if (cancelled) return;

      // Acknowledge delivery for incoming messages immediately.
      if (msg.senderId !== userId) {
        void signalRClient.acknowledgeDelivered(msg.conversationId, msg.id);
      }

      const isActiveChat = activeConversationIdRef.current === msg.conversationId;
      const preview =
        msg.content.trim().length > 0
          ? msg.content
          : msg.attachments.length > 0
          ? 'Fotoğraf'
          : '';

      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.id === msg.conversationId);
        if (idx < 0) {
          // Brand-new conversation — fetch full DTO from server.
          void refreshConversations();
          return prev;
        }

        const existing = prev[idx];
        const incrementUnread = msg.senderId !== userId && !isActiveChat ? 1 : 0;
        const updated: ConversationDto = {
          ...existing,
          lastMessagePreview: preview,
          lastMessageAtUtc: msg.createdAtUtc,
          unreadCount: existing.unreadCount + incrementUnread,
        };
        const nextList = [...prev];
        nextList[idx] = updated;
        return sortConversationsByActivity(nextList);
      });

      if (msg.senderId !== userId && !isActiveChat) {
        setTotalUnreadCount((prev) => prev + 1);
      }
    });

    const unsubRead = signalRClient.onMessagesRead((evt) => {
      if (cancelled) return;
      if (evt.readByUserId === userId) {
        setConversations((prev) =>
          prev.map((c) => (c.id === evt.conversationId ? { ...c, unreadCount: 0 } : c))
        );
        void refreshUnreadCount();
      }
    });

    const unsubDeleted = signalRClient.onMessageDeleted((evt) => {
      if (cancelled) return;
      setConversations((prev) =>
        sortConversationsByActivity(
          prev.map((c) =>
            c.id === evt.conversationId
              ? {
                  ...c,
                  lastMessageAtUtc: evt.lastMessageAtUtc,
                  lastMessagePreview: evt.lastMessagePreview,
                }
              : c
          )
        )
      );
      void refreshUnreadCount();
    });

    const unsubConversationDeleted = signalRClient.onConversationDeleted((evt) => {
      if (cancelled) return;
      if (evt.deletedByUserId === userId) {
        if (activeConversationIdRef.current === evt.conversationId) {
          activeConversationIdRef.current = null;
        }
        void signalRClient.leaveConversation(evt.conversationId);
        setConversations((prev) => prev.filter((c) => c.id !== evt.conversationId));
        void refreshUnreadCount();
      }
    });

    const unsubReconnected = signalRClient.onReconnected(() => {
      if (!cancelled) {
        void refreshConversations();
      }
    });

    const unsubTokensRefreshed = apiClient.onTokensRefreshed(() => {
      if (!cancelled) {
        void signalRClient.reconnectWithFreshToken();
      }
    });

    const unsubSessionExpired = apiClient.onSessionExpired(() => {
      if (!cancelled) {
        void signalRClient.stop();
        setConversations([]);
        setTotalUnreadCount(0);
      }
    });

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (cancelled) return;
      if (nextState === 'active') {
        void signalRClient.start().then(() => {
          if (!cancelled) {
            void refreshConversations();
          }
        });
      }
    });

    return () => {
      cancelled = true;
      unsubState();
      unsubMessage();
      unsubRead();
      unsubDeleted();
      unsubConversationDeleted();
      unsubReconnected();
      unsubTokensRefreshed();
      unsubSessionExpired();
      appStateSub.remove();
    };
  }, [isAuthenticated, userId, refreshConversations, refreshUnreadCount]);

  const openConversationForListing = useCallback(
    async (listingId: string): Promise<ConversationDto> => {
      const conversation = await messagingService.createOrGetConversation({ listingId });
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== conversation.id);
        return sortConversationsByActivity([conversation, ...filtered]);
      });
      return conversation;
    },
    []
  );

  const isDeletingConversation = useCallback(
    (conversationId: string) => deletingConversationIds.has(conversationId),
    [deletingConversationIds]
  );

  const deleteConversation = useCallback(
    async (conversationId: string): Promise<void> => {
      if (!isAuthenticated) {
        throw new ApiError({
          message: 'Sohbeti silmek için oturum açmanız gerekiyor.',
          status: 401,
          code: 'UNAUTHORIZED',
        });
      }

      if (deletingIdsRef.current.has(conversationId)) {
        return;
      }

      deletingIdsRef.current.add(conversationId);
      setDeletingConversationIds(new Set(deletingIdsRef.current));

      try {
        try {
          await messagingService.deleteConversation(conversationId);
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 404)) {
            throw err;
          }
        }

        if (activeConversationIdRef.current === conversationId) {
          activeConversationIdRef.current = null;
        }
        void signalRClient.leaveConversation(conversationId);

        setConversations((prev) => prev.filter((c) => c.id !== conversationId));

        await refreshUnreadCount();
      } finally {
        deletingIdsRef.current.delete(conversationId);
        setDeletingConversationIds(new Set(deletingIdsRef.current));
      }
    },
    [isAuthenticated, refreshUnreadCount]
  );

  const markConversationRead = useCallback(
    async (conversationId: string): Promise<void> => {
      try {
        const res = await messagingService.markAsRead(conversationId);
        if (res.markedCount > 0) {
          setConversations((prev) =>
            prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
          );
          await refreshUnreadCount();
        }
      } catch {
        // Silently ignore transient read-receipt failures; next open will retry.
      }
    },
    [refreshUnreadCount]
  );

  const setActiveConversationId = useCallback((conversationId: string | null) => {
    activeConversationIdRef.current = conversationId;
    setForegroundActiveConversationId(conversationId);
  }, []);

  const value = useMemo<MessagingContextValue>(
    () => ({
      conversations,
      totalUnreadCount,
      isLoadingConversations,
      conversationsError,
      connectionState,
      refreshConversations,
      refreshUnreadCount,
      openConversationForListing,
      deleteConversation,
      isDeletingConversation,
      markConversationRead,
      setActiveConversationId,
      ensureRealtimeConnected,
    }),
    [
      conversations,
      totalUnreadCount,
      isLoadingConversations,
      conversationsError,
      connectionState,
      refreshConversations,
      refreshUnreadCount,
      openConversationForListing,
      deleteConversation,
      isDeletingConversation,
      markConversationRead,
      setActiveConversationId,
      ensureRealtimeConnected,
    ]
  );

  return <MessagingContext.Provider value={value}>{children}</MessagingContext.Provider>;
}

export function useMessaging(): MessagingContextValue {
  const ctx = useContext(MessagingContext);
  if (!ctx) {
    throw new Error('useMessaging must be used within a MessagingProvider.');
  }
  return ctx;
}
