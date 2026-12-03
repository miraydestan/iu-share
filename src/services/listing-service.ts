import { apiClient } from '@/services/api-client';
import { appendPickedImageToFormData, type PickedImageFile } from '@/utils/media-picker';
import type {
  AddListingImageRequest,
  CreateListingRequest,
  ListingDetailDto,
  ListingFilterQuery,
  ListingImageDto,
  ListingSummaryDto,
  ListingViewCountResponse,
  PagedResponse,
  UpdateListingImageOrderRequest,
  UpdateListingRequest,
  UpdateListingStatusRequest,
} from '@/types/api';

export const listingService = {
  getListings(query: ListingFilterQuery = {}): Promise<PagedResponse<ListingSummaryDto>> {
    return apiClient.get<PagedResponse<ListingSummaryDto>>('/api/listings', {
      page: query.page,
      pageSize: query.pageSize,
      search: query.search,
      type: query.type,
      category: query.category,
      condition: query.condition,
      status: query.status,
      isFree: query.isFree,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      location: query.location,
      faculty: query.faculty,
      ownerId: query.ownerId,
      sortBy: query.sortBy,
    });
  },

  getById(id: string): Promise<ListingDetailDto> {
    return apiClient.get<ListingDetailDto>(`/api/listings/${id}`);
  },

  incrementViewCount(id: string): Promise<ListingViewCountResponse> {
    return apiClient.post<ListingViewCountResponse>(`/api/listings/${id}/views`);
  },

  create(payload: CreateListingRequest): Promise<ListingDetailDto> {
    return apiClient.post<ListingDetailDto>('/api/listings', payload);
  },

  update(id: string, payload: UpdateListingRequest): Promise<ListingDetailDto> {
    return apiClient.put<ListingDetailDto>(`/api/listings/${id}`, payload);
  },

  updateStatus(id: string, payload: UpdateListingStatusRequest): Promise<ListingDetailDto> {
    return apiClient.patch<ListingDetailDto>(`/api/listings/${id}/status`, payload);
  },

  softDelete(id: string): Promise<void> {
    return apiClient.delete<void>(`/api/listings/${id}`);
  },

  getImages(listingId: string): Promise<ListingImageDto[]> {
    return apiClient.get<ListingImageDto[]>(`/api/listings/${listingId}/images`);
  },

  addImage(listingId: string, payload: AddListingImageRequest): Promise<ListingImageDto> {
    return apiClient.post<ListingImageDto>(`/api/listings/${listingId}/images`, payload);
  },

  uploadImage(
    listingId: string,
    image: PickedImageFile,
    options?: { isPrimary?: boolean; displayOrder?: number }
  ): Promise<ListingImageDto> {
    const formData = new FormData();
    appendPickedImageToFormData(formData, 'file', image);
    if (options?.isPrimary !== undefined) {
      formData.append('isPrimary', String(options.isPrimary));
    }
    if (options?.displayOrder !== undefined) {
      formData.append('displayOrder', String(options.displayOrder));
    }
    return apiClient.postFormData<ListingImageDto>(
      `/api/listings/${listingId}/images/upload`,
      formData
    );
  },

  updateImageOrder(
    listingId: string,
    imageId: string,
    payload: UpdateListingImageOrderRequest
  ): Promise<ListingImageDto> {
    return apiClient.patch<ListingImageDto>(
      `/api/listings/${listingId}/images/${imageId}/order`,
      payload
    );
  },

  setPrimaryImage(listingId: string, imageId: string): Promise<ListingImageDto> {
    return apiClient.patch<ListingImageDto>(
      `/api/listings/${listingId}/images/${imageId}/primary`
    );
  },

  removeImage(listingId: string, imageId: string): Promise<void> {
    return apiClient.delete<void>(`/api/listings/${listingId}/images/${imageId}`);
  },
};
