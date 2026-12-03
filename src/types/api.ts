// Exact TypeScript mirrors of IUShare.API DTOs and enums.
// Do not invent fields or enum values that do not exist in the backend contract.

export type UserRole = 'Student' | 'Admin';

export type BackendListingType = 'Sale' | 'Rent' | 'BorrowNeed';

export type BackendListingCategory =
  | 'LectureNotes'
  | 'BooksAndResources'
  | 'Electronics'
  | 'StationeryAndArt'
  | 'ClothingAndAccessories'
  | 'HomeAndDorm'
  | 'SportsAndOutdoor'
  | 'HobbiesAndGames'
  | 'MusicalInstruments'
  | 'BicyclesAndTransport'
  | 'PersonalCare'
  | 'Other';

export type BackendListingCondition = 'New' | 'Used';

export type BackendListingStatus =
  | 'Active'
  | 'Reserved'
  | 'Completed'
  | 'Cancelled'
  | 'Archived';

export type BackendRentalPeriod = 'Daily' | 'Weekly' | 'Monthly';

export type ListingSortBy =
  | 'newest'
  | 'oldest'
  | 'price_asc'
  | 'price_desc'
  | 'popularity';

// =============================================================================
// Common / Pagination / ProblemDetails
// =============================================================================

export interface PagedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface PaginationQuery {
  page?: number;
  pageSize?: number;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  traceId?: string;
  errors?: Record<string, string[]>;
}

// =============================================================================
// Auth DTOs (AuthDtos.cs)
// =============================================================================

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  faculty?: string | null;
  department?: string | null;
  grade?: string | null;
}

export interface RegisterResponseDto {
  userId: string;
  email: string;
  fullName: string;
  isEmailVerified: boolean;
  verificationCodeExpiresAtUtc: string;
  message: string;
}

export interface VerifyEmailRequest {
  email: string;
  code: string;
}

export interface ResendVerificationRequest {
  email: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  deviceName?: string | null;
}

export interface RefreshTokenRequest {
  refreshToken: string;
  deviceName?: string | null;
}

export interface LogoutRequest {
  refreshToken: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  email: string;
  code: string;
  newPassword: string;
}

export interface AuthMessageResponseDto {
  message: string;
}

export interface AuthTokenResponseDto {
  accessToken: string;
  accessTokenExpiresAtUtc: string;
  refreshToken: string;
  refreshTokenExpiresAtUtc: string;
  tokenType: string;
  user: UserProfileDto;
}

// =============================================================================
// User DTOs (UserDtos.cs)
// =============================================================================

export interface PublicUserProfileDto {
  id: string;
  fullName: string;
  university: string;
  faculty: string | null;
  department: string | null;
  grade: string | null;
  avatarUrl: string | null;
  isVerifiedStudent: boolean;
  createdAtUtc: string;
}

export interface UserProfileDto {
  id: string;
  email: string;
  fullName: string;
  university: string;
  faculty: string | null;
  department: string | null;
  grade: string | null;
  avatarUrl: string | null;
  role: UserRole;
  isEmailVerified: boolean;
  isVerifiedStudent: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface UpdateUserProfileRequest {
  fullName: string;
  faculty?: string | null;
  department?: string | null;
  grade?: string | null;
  avatarUrl?: string | null;
}

// =============================================================================
// Listing & ListingImage DTOs (ListingDtos.cs)
// =============================================================================

export interface ListingOwnerDto {
  id: string;
  fullName: string;
  university: string;
  faculty: string | null;
  avatarUrl: string | null;
  isVerifiedStudent: boolean;
}

export interface ListingImageDto {
  id: string;
  listingId: string;
  imageUrl: string;
  contentType: string | null;
  fileSizeBytes: number | null;
  displayOrder: number;
  isPrimary: boolean;
  createdAtUtc: string;
}

export interface ListingSummaryDto {
  id: string;
  ownerId: string;
  title: string;
  category: BackendListingCategory;
  type: BackendListingType;
  status: BackendListingStatus;
  condition: BackendListingCondition | null;
  price: number | null;
  currency: string;
  isFree: boolean;
  rentalPeriod: BackendRentalPeriod | null;
  durationText: string | null;
  durationDays: number | null;
  location: string;
  viewCount: number;
  primaryImageUrl: string | null;
  owner: ListingOwnerDto;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ListingDetailDto {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: BackendListingCategory;
  type: BackendListingType;
  status: BackendListingStatus;
  condition: BackendListingCondition | null;
  price: number | null;
  currency: string;
  isFree: boolean;
  rentalPeriod: BackendRentalPeriod | null;
  durationText: string | null;
  durationDays: number | null;
  location: string;
  viewCount: number;
  owner: ListingOwnerDto;
  images: ListingImageDto[];
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ListingFilterQuery extends PaginationQuery {
  search?: string;
  type?: BackendListingType;
  category?: BackendListingCategory;
  condition?: BackendListingCondition;
  status?: BackendListingStatus;
  isFree?: boolean;
  minPrice?: number;
  maxPrice?: number;
  location?: string;
  faculty?: string;
  ownerId?: string;
  sortBy?: ListingSortBy;
}

export interface CreateListingRequest {
  title: string;
  description: string;
  category: BackendListingCategory;
  type: BackendListingType;
  condition: BackendListingCondition | null;
  price: number | null;
  currency: string | null;
  isFree: boolean;
  rentalPeriod: BackendRentalPeriod | null;
  durationText: string | null;
  durationDays: number | null;
  location: string;
}

export type UpdateListingRequest = CreateListingRequest;

export interface UpdateListingStatusRequest {
  status: BackendListingStatus;
}

export interface ListingViewCountResponse {
  listingId: string;
  viewCount: number;
}

export interface AddListingImageRequest {
  imageUrl: string;
  contentType?: string | null;
  fileSizeBytes?: number | null;
  displayOrder: number;
  isPrimary: boolean;
}

export interface UpdateListingImageOrderRequest {
  displayOrder: number;
}

// =============================================================================
// Favorites DTOs (FavoriteDtos.cs)
// =============================================================================

export interface FavoriteItemDto {
  id: string;
  listingId: string;
  createdAtUtc: string;
  listing: ListingSummaryDto;
}

export interface FavoriteStatusDto {
  listingId: string;
  isFavorite: boolean;
}

// =============================================================================
// Messaging & Media DTOs (MessagingDtos.cs)
// =============================================================================

export type MessageDeliveryStatus = 'Sent' | 'Delivered' | 'Read';

export interface ConversationParticipantDto {
  id: string;
  fullName: string;
  faculty: string | null;
  avatarUrl: string | null;
}

export interface ConversationListingDto {
  id: string;
  title: string;
  type: BackendListingType;
  status: BackendListingStatus;
  price: number | null;
  currency: string;
  isFree: boolean;
  durationText: string | null;
  primaryImageUrl: string | null;
  isDeleted: boolean;
}

export interface ConversationDto {
  id: string;
  listingId: string;
  listing: ConversationListingDto;
  listingOwner: ConversationParticipantDto;
  participantUser: ConversationParticipantDto;
  otherParticipant: ConversationParticipantDto;
  lastMessagePreview: string | null;
  lastMessageAtUtc: string | null;
  unreadCount: number;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ReplyMessagePreviewDto {
  id: string;
  senderId: string;
  senderName: string;
  content: string | null;
  isDeleted: boolean;
}

export interface MessageAttachmentDto {
  id: string;
  url: string;
  fileName: string;
  contentType: string;
  fileSizeBytes: number;
  createdAtUtc: string;
}

export interface MessageDto {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  content: string;
  isRead: boolean;
  readAtUtc: string | null;
  replyToMessageId: string | null;
  replyTo: ReplyMessagePreviewDto | null;
  createdAtUtc: string;
  status: MessageDeliveryStatus;
  deliveredAtUtc: string | null;
  clientMessageId: string | null;
  attachments: MessageAttachmentDto[];
}

export interface CreateConversationRequest {
  listingId: string;
}

export interface SendMessageRequest {
  content: string;
  replyToMessageId?: string | null;
  clientMessageId?: string | null;
}

export interface MessageHistoryQuery extends PaginationQuery {
  latestFirst?: boolean;
}

export interface MarkReadResultDto {
  markedCount: number;
  readAtUtc: string | null;
}

export interface MarkDeliveredResultDto {
  updated: boolean;
  deliveredAtUtc: string | null;
}

export interface UnreadCountDto {
  unreadCount: number;
}

export interface MessagesReadEventDto {
  conversationId: string;
  readByUserId: string;
  readAtUtc: string;
  markedCount: number;
}

export interface MessageDeliveredEventDto {
  conversationId: string;
  messageId: string;
  deliveredToUserId: string;
  deliveredAtUtc: string;
}

export interface MessageDeletedEventDto {
  conversationId: string;
  messageId: string;
  deletedByUserId: string;
  lastMessageAtUtc: string | null;
  lastMessagePreview: string | null;
}

export interface ConversationUpdatedEventDto {
  conversationId: string;
  lastMessageAtUtc: string | null;
  lastMessagePreview: string | null;
  triggeredByUserId: string;
}

export interface ConversationDeletedEventDto {
  conversationId: string;
  deletedByUserId: string;
}
