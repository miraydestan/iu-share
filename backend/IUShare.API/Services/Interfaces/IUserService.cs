using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Users;

namespace IUShare.API.Services.Interfaces;

public interface IUserService
{
    Task<UserProfileDto> GetCurrentProfileAsync(CancellationToken cancellationToken = default);

    Task<UserProfileDto> UpdateCurrentProfileAsync(
        UpdateUserProfileRequest request,
        CancellationToken cancellationToken = default);

    Task<UserProfileDto> UploadCurrentUserAvatarAsync(
        IFormFile file,
        CancellationToken cancellationToken = default);

    Task<UserProfileDto> DeleteCurrentUserAvatarAsync(
        CancellationToken cancellationToken = default);

    Task DeleteCurrentAccountAsync(CancellationToken cancellationToken = default);

    Task<PublicUserProfileDto> GetPublicProfileAsync(
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<ListingSummaryDto>> GetUserListingsAsync(
        Guid userId,
        PaginationQuery pagination,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<BlockedUserDto>> GetBlockedUsersAsync(
        CancellationToken cancellationToken = default);

    Task<BlockedUserDto> BlockUserAsync(
        Guid targetUserId,
        CancellationToken cancellationToken = default);

    Task UnblockUserAsync(
        Guid targetUserId,
        CancellationToken cancellationToken = default);
}
