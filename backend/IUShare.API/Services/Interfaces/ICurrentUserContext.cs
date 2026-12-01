namespace IUShare.API.Services.Interfaces;

/// <summary>
/// Resolves the acting user identity for write and user-scoped endpoints.
/// In Phase 2 this is backed exclusively by a temporary Development/Testing-only mechanism
/// and will be replaced by JWT claims authentication in Phase 3.
/// </summary>
public interface ICurrentUserContext
{
    Task<Guid> GetRequiredUserIdAsync(CancellationToken cancellationToken = default);

    Task<Guid?> GetOptionalUserIdAsync(CancellationToken cancellationToken = default);
}
