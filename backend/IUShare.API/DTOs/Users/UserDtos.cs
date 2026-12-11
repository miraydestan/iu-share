using IUShare.API.Models.Enums;

namespace IUShare.API.DTOs.Users;

public sealed record PublicUserProfileDto(
    Guid Id,
    string FullName,
    string University,
    string? Faculty,
    string? Department,
    string? Grade,
    string? AvatarUrl,
    bool IsVerifiedStudent,
    DateTime CreatedAtUtc);

public sealed record UserProfileDto(
    Guid Id,
    string Email,
    string FullName,
    string University,
    string? Faculty,
    string? Department,
    string? Grade,
    string? AvatarUrl,
    UserRole Role,
    bool IsEmailVerified,
    bool IsVerifiedStudent,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record UpdateUserProfileRequest(
    string FullName,
    string? Faculty,
    string? Department,
    string? Grade,
    string? AvatarUrl);

public sealed record BlockedUserDto(
    Guid UserId,
    string FullName,
    string? Faculty,
    string? AvatarUrl,
    DateTime BlockedAtUtc);
