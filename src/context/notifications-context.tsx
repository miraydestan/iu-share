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
import { getErrorMessage } from '@/services/api-error';
import { notificationService } from '@/services/notification-service';
import {
  isPushTokenRegisteredForUser,
  registerDevicePushTokenForUserAsync,
  subscribeToPushTokenUpdates,
  syncExpoPushTokenWithBackendAsync,
  type PushRegistrationStatus,
} from '@/services/push-notifications';
import { signalRClient } from '@/services/signalr-client';
import type { DeleteAllNotificationsDto, NotificationDto } from '@/types/api';

const PAGE_SIZE = 20;

interface NotificationsContextValue {
  notifications: NotificationDto[];
  unreadCount: number;
  isLoading: boolean;
  isLoadingMore: boolean;
  isRefreshing: boolean;
  hasNextPage: boolean;
  errorMessage: string | null;
  pushRegistrationStatus: PushRegistrationStatus | null;
  refreshNotifications: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  loadMoreNotifications: () => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (notificationId: string) => Promise<void>;
  deleteAllNotifications: () => Promise<DeleteAllNotificationsDto>;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const userId = user?.id ?? null;

  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pushRegistrationStatus, setPushRegistrationStatus] =
    useState<PushRegistrationStatus | null>(null);

  const seenRealtimeIdsRef = useRef<Set<string>>(new Set());

  const refreshUnreadCount = useCallback(async () => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }

    try {
      const res = await notificationService.getUnreadCount();
      setUnreadCount(res.unreadCount);
    } catch {
      // Keep previous badge count on transient errors.
    }
  }, [isAuthenticated]);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      setPage(1);
      setHasNextPage(false);
      setErrorMessage(null);
      return;
    }

    setIsRefreshing(true);
    setErrorMessage(null);
    try {
      const [pageRes, unreadRes] = await Promise.all([
        notificationService.getNotifications({ page: 1, pageSize: PAGE_SIZE }),
        notificationService.getUnreadCount(),
      ]);

      setNotifications(pageRes.items);
      setPage(pageRes.page);
      setHasNextPage(pageRes.hasNextPage);
      setUnreadCount(unreadRes.unreadCount);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Bildirimler yüklenirken bir sorun oluştu.'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [isAuthenticated]);

  const loadMoreNotifications = useCallback(async () => {
    if (!isAuthenticated || isLoading || isLoadingMore || !hasNextPage) {
      return;
    }

    setIsLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await notificationService.getNotifications({
        page: nextPage,
        pageSize: PAGE_SIZE,
      });

      setNotifications((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        const appended = res.items.filter((item) => !existingIds.has(item.id));
        return [...prev, ...appended];
      });
      setPage(res.page);
      setHasNextPage(res.hasNextPage);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Daha fazla bildirim yüklenemedi.'));
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasNextPage, isAuthenticated, isLoading, isLoadingMore, page]);

  const markAsRead = useCallback(
    async (notificationId: string) => {
      const existing = notifications.find((n) => n.id === notificationId);
      if (existing?.isRead) {
        return;
      }

      const updated = await notificationService.markAsRead(notificationId);
      setNotifications((prev) =>
        prev.map((item) => (item.id === notificationId ? updated : item))
      );
      if (existing && !existing.isRead) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } else {
        void refreshUnreadCount();
      }
    },
    [notifications, refreshUnreadCount]
  );

  const markAllAsRead = useCallback(async () => {
    await notificationService.markAllAsRead();
    const readAt = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((item) => (item.isRead ? item : { ...item, isRead: true, readAtUtc: readAt }))
    );
    setUnreadCount(0);
  }, []);

  const deleteNotification = useCallback(
    async (notificationId: string) => {
      const existing = notifications.find((n) => n.id === notificationId);
      await notificationService.deleteNotification(notificationId);
      setNotifications((prev) => prev.filter((item) => item.id !== notificationId));
      if (existing && !existing.isRead) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    },
    [notifications]
  );

  const deleteAllNotifications = useCallback(async () => {
    const res = await notificationService.deleteAllNotifications();
    seenRealtimeIdsRef.current.clear();
    setNotifications([]);
    setUnreadCount(0);
    setPage(1);
    setHasNextPage(false);
    setErrorMessage(null);
    return res;
  }, []);

  // Sync push token, initial notifications & SignalR listeners when authenticated.
  useEffect(() => {
    let cancelled = false;

    if (!isAuthenticated || !userId) {
      seenRealtimeIdsRef.current.clear();
      void Promise.resolve().then(() => {
        if (cancelled) return;
        setNotifications([]);
        setUnreadCount(0);
        setPage(1);
        setHasNextPage(false);
        setIsLoading(false);
        setErrorMessage(null);
        setPushRegistrationStatus(null);
      });
      return () => {
        cancelled = true;
      };
    }

    void Promise.resolve().then(() => {
      if (cancelled) return;
      setIsLoading(true);
      void refreshNotifications();
    });

    void registerDevicePushTokenForUserAsync(userId).then((res) => {
      if (!cancelled) {
        setPushRegistrationStatus(res.status);
      }
    });

    const unsubTokenUpdates = subscribeToPushTokenUpdates((newToken) => {
      if (!cancelled) {
        void syncExpoPushTokenWithBackendAsync(userId, newToken).then((res) => {
          if (!cancelled) {
            setPushRegistrationStatus(res.status);
          }
        });
      }
    });

    const unsubReceived = signalRClient.onNotificationReceived((evt) => {
      if (cancelled) return;
      const incoming = evt.notification;
      if (seenRealtimeIdsRef.current.has(incoming.id)) {
        return;
      }
      seenRealtimeIdsRef.current.add(incoming.id);

      setUnreadCount(evt.unreadCount);
      setNotifications((prev) => {
        if (prev.some((n) => n.id === incoming.id)) {
          return prev;
        }
        return [incoming, ...prev];
      });
    });

    const unsubUnreadUpdated = signalRClient.onNotificationUnreadCountUpdated((evt) => {
      if (!cancelled) {
        setUnreadCount(evt.unreadCount);
      }
    });

    const unsubReconnected = signalRClient.onReconnected(() => {
      if (!cancelled) {
        void refreshNotifications();
      }
    });

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (!cancelled && nextState === 'active') {
        void refreshUnreadCount();
        if (!isPushTokenRegisteredForUser(userId)) {
          void registerDevicePushTokenForUserAsync(userId, 'foreground').then((res) => {
            if (!cancelled) {
              setPushRegistrationStatus(res.status);
            }
          });
        }
      }
    });

    return () => {
      cancelled = true;
      unsubTokenUpdates();
      unsubReceived();
      unsubUnreadUpdated();
      unsubReconnected();
      appStateSub.remove();
    };
  }, [isAuthenticated, userId, refreshNotifications, refreshUnreadCount]);

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      unreadCount,
      isLoading,
      isLoadingMore,
      isRefreshing,
      hasNextPage,
      errorMessage,
      pushRegistrationStatus,
      refreshNotifications,
      refreshUnreadCount,
      loadMoreNotifications,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      deleteAllNotifications,
    }),
    [
      notifications,
      unreadCount,
      isLoading,
      isLoadingMore,
      isRefreshing,
      hasNextPage,
      errorMessage,
      pushRegistrationStatus,
      refreshNotifications,
      refreshUnreadCount,
      loadMoreNotifications,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      deleteAllNotifications,
    ]
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationsProvider.');
  }
  return ctx;
}
