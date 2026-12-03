import { apiClient } from '@/services/api-client';
import type {
  ConversationDto,
  CreateConversationRequest,
  MarkDeliveredResultDto,
  MarkReadResultDto,
  MessageDto,
  MessageHistoryQuery,
  PagedResponse,
  PaginationQuery,
  SendMessageRequest,
  UnreadCountDto,
} from '@/types/api';
import { appendPickedImageToFormData, type PickedImageFile } from '@/utils/media-picker';

export const messagingService = {
  createOrGetConversation(payload: CreateConversationRequest): Promise<ConversationDto> {
    return apiClient.post<ConversationDto>('/api/conversations', payload);
  },

  getConversations(pagination: PaginationQuery = {}): Promise<PagedResponse<ConversationDto>> {
    return apiClient.get<PagedResponse<ConversationDto>>('/api/conversations', {
      page: pagination.page,
      pageSize: pagination.pageSize,
    });
  },

  getConversationById(conversationId: string): Promise<ConversationDto> {
    return apiClient.get<ConversationDto>(`/api/conversations/${conversationId}`);
  },

  deleteConversation(conversationId: string): Promise<void> {
    return apiClient.delete<void>(`/api/conversations/${conversationId}`);
  },

  getUnreadCount(): Promise<UnreadCountDto> {
    return apiClient.get<UnreadCountDto>('/api/conversations/unread-count');
  },

  getMessages(
    conversationId: string,
    query: MessageHistoryQuery = {}
  ): Promise<PagedResponse<MessageDto>> {
    return apiClient.get<PagedResponse<MessageDto>>(
      `/api/conversations/${conversationId}/messages`,
      {
        page: query.page,
        pageSize: query.pageSize,
        latestFirst: query.latestFirst,
      }
    );
  },

  sendMessage(conversationId: string, payload: SendMessageRequest): Promise<MessageDto> {
    return apiClient.post<MessageDto>(
      `/api/conversations/${conversationId}/messages`,
      payload
    );
  },

  sendMediaMessage(
    conversationId: string,
    params: {
      files: PickedImageFile[];
      content?: string;
      replyToMessageId?: string | null;
      clientMessageId?: string | null;
    }
  ): Promise<MessageDto> {
    const formData = new FormData();
    for (const file of params.files) {
      appendPickedImageToFormData(formData, 'files', file);
    }
    if (params.content && params.content.trim().length > 0) {
      formData.append('content', params.content.trim());
    }
    if (params.replyToMessageId) {
      formData.append('replyToMessageId', params.replyToMessageId);
    }
    if (params.clientMessageId) {
      formData.append('clientMessageId', params.clientMessageId);
    }

    return apiClient.postFormData<MessageDto>(
      `/api/conversations/${conversationId}/messages/media`,
      formData
    );
  },

  deleteMessage(conversationId: string, messageId: string): Promise<void> {
    return apiClient.delete<void>(`/api/conversations/${conversationId}/messages/${messageId}`);
  },

  markAsRead(conversationId: string): Promise<MarkReadResultDto> {
    return apiClient.post<MarkReadResultDto>(`/api/conversations/${conversationId}/read`);
  },

  markDelivered(conversationId: string, messageId: string): Promise<MarkDeliveredResultDto> {
    return apiClient.post<MarkDeliveredResultDto>(
      `/api/conversations/${conversationId}/messages/${messageId}/delivered`
    );
  },
};
