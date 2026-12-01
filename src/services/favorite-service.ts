import { apiClient } from '@/services/api-client';
import type {
  FavoriteItemDto,
  FavoriteStatusDto,
  PagedResponse,
  PaginationQuery,
} from '@/types/api';

export const favoriteService = {
  getFavorites(
    pagination: PaginationQuery = { page: 1, pageSize: 50 }
  ): Promise<PagedResponse<FavoriteItemDto>> {
    return apiClient.get<PagedResponse<FavoriteItemDto>>('/api/favorites', {
      page: pagination.page,
      pageSize: pagination.pageSize,
    });
  },

  getStatus(listingId: string): Promise<FavoriteStatusDto> {
    return apiClient.get<FavoriteStatusDto>(`/api/favorites/${listingId}/status`);
  },

  addFavorite(listingId: string): Promise<FavoriteItemDto> {
    return apiClient.post<FavoriteItemDto>(`/api/favorites/${listingId}`);
  },

  removeFavorite(listingId: string): Promise<void> {
    return apiClient.delete<void>(`/api/favorites/${listingId}`);
  },
};
