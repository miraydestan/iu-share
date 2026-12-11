import { apiClient } from '@/services/api-client';
import type {
  BlockedUserDto,
  ListingSummaryDto,
  PagedResponse,
  PaginationQuery,
  PublicUserProfileDto,
  UpdateUserProfileRequest,
  UserProfileDto,
} from '@/types/api';
import { appendPickedImageToFormData, type PickedImageFile } from '@/utils/media-picker';

export const userService = {
  getCurrentProfile(): Promise<UserProfileDto> {
    return apiClient.get<UserProfileDto>('/api/users/me');
  },

  updateCurrentProfile(payload: UpdateUserProfileRequest): Promise<UserProfileDto> {
    return apiClient.put<UserProfileDto>('/api/users/me', payload);
  },

  uploadAvatar(image: PickedImageFile): Promise<UserProfileDto> {
    const formData = new FormData();
    appendPickedImageToFormData(formData, 'file', image);
    return apiClient.postFormData<UserProfileDto>('/api/users/me/avatar', formData);
  },

  deleteAvatar(): Promise<UserProfileDto> {
    return apiClient.delete<UserProfileDto>('/api/users/me/avatar');
  },

  deleteCurrentAccount(): Promise<void> {
    return apiClient.delete<void>('/api/users/me');
  },

  getPublicProfile(userId: string): Promise<PublicUserProfileDto> {
    return apiClient.get<PublicUserProfileDto>(`/api/users/${userId}`);
  },

  getUserListings(
    userId: string,
    pagination: PaginationQuery = { page: 1, pageSize: 20 }
  ): Promise<PagedResponse<ListingSummaryDto>> {
    return apiClient.get<PagedResponse<ListingSummaryDto>>(`/api/users/${userId}/listings`, {
      page: pagination.page,
      pageSize: pagination.pageSize,
    });
  },

  getBlockedUsers(): Promise<BlockedUserDto[]> {
    return apiClient.get<BlockedUserDto[]>('/api/users/me/blocks');
  },

  blockUser(userId: string): Promise<BlockedUserDto> {
    return apiClient.post<BlockedUserDto>(`/api/users/${userId}/block`);
  },

  unblockUser(userId: string): Promise<void> {
    return apiClient.delete<void>(`/api/users/${userId}/block`);
  },
};
