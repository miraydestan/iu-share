import { apiClient } from '@/services/api-client';
import type {
  DeleteAllNotificationsDto,
  MarkAllNotificationsReadDto,
  NotificationDto,
  NotificationFilterQuery,
  NotificationPreferencesDto,
  NotificationUnreadCountDto,
  PagedResponse,
  PushTokenDto,
  RegisterPushTokenRequest,
  UnregisterPushTokenRequest,
  UpdateNotificationPreferencesRequest,
} from '@/types/api';

export const notificationService = {
  getNotifications(query: NotificationFilterQuery = {}): Promise<PagedResponse<NotificationDto>> {
    return apiClient.get<PagedResponse<NotificationDto>>('/api/notifications', {
      page: query.page,
      pageSize: query.pageSize,
      unreadOnly: query.unreadOnly,
    });
  },

  getUnreadCount(): Promise<NotificationUnreadCountDto> {
    return apiClient.get<NotificationUnreadCountDto>('/api/notifications/unread-count');
  },

  markAsRead(notificationId: string): Promise<NotificationDto> {
    return apiClient.patch<NotificationDto>(`/api/notifications/${notificationId}/read`);
  },

  markAllAsRead(): Promise<MarkAllNotificationsReadDto> {
    return apiClient.post<MarkAllNotificationsReadDto>('/api/notifications/read-all');
  },

  deleteNotification(notificationId: string): Promise<void> {
    return apiClient.delete<void>(`/api/notifications/${notificationId}`);
  },

  deleteAllNotifications(): Promise<DeleteAllNotificationsDto> {
    return apiClient.delete<DeleteAllNotificationsDto>('/api/notifications');
  },

  registerPushToken(payload: RegisterPushTokenRequest): Promise<PushTokenDto> {
    return apiClient.put<PushTokenDto>('/api/notifications/push-tokens', payload);
  },

  getPushTokens(): Promise<PushTokenDto[]> {
    return apiClient.get<PushTokenDto[]>('/api/notifications/push-tokens');
  },

  deletePushToken(tokenId: string): Promise<void> {
    return apiClient.delete<void>(`/api/notifications/push-tokens/${tokenId}`);
  },

  unregisterPushToken(payload: UnregisterPushTokenRequest): Promise<void> {
    return apiClient.post<void>('/api/notifications/push-tokens/unregister', payload);
  },

  getPreferences(): Promise<NotificationPreferencesDto> {
    return apiClient.get<NotificationPreferencesDto>('/api/notifications/preferences');
  },

  updatePreferences(
    payload: UpdateNotificationPreferencesRequest
  ): Promise<NotificationPreferencesDto> {
    return apiClient.put<NotificationPreferencesDto>('/api/notifications/preferences', payload);
  },
};
