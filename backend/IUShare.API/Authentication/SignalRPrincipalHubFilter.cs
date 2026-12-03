using System.Security.Claims;
using IUShare.API.Exceptions;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.SignalR;

namespace IUShare.API.Authentication;

/// <summary>
/// Scoped holder populated by SignalRPrincipalHubFilter during each hub method invocation so
/// JwtCurrentUserContext always validates the Hub's authenticated JWT ClaimsPrincipal against
/// live database state and current token expiration, never reusing a stale WebSocket handshake snapshot.
/// </summary>
public sealed class SignalRInvocationPrincipalAccessor
{
    public ClaimsPrincipal? Principal { get; set; }

    public Guid? ValidatedUserId { get; set; }
}

public sealed class SignalRPrincipalHubFilter(ILogger<SignalRPrincipalHubFilter> logger) : IHubFilter
{
    public async ValueTask<object?> InvokeMethodAsync(
        HubInvocationContext invocationContext,
        Func<HubInvocationContext, ValueTask<object?>> next)
    {
        var accessor = invocationContext.ServiceProvider
            .GetRequiredService<SignalRInvocationPrincipalAccessor>();

        var previousPrincipal = accessor.Principal;
        var previousValidatedUserId = accessor.ValidatedUserId;
        accessor.Principal = invocationContext.Context.User;
        accessor.ValidatedUserId = null;

        try
        {
            var currentUserContext = invocationContext.ServiceProvider
                .GetRequiredService<ICurrentUserContext>();

            try
            {
                accessor.ValidatedUserId = await currentUserContext.GetRequiredUserIdAsync(
                    invocationContext.Context.ConnectionAborted);
            }
            catch (ApiException ex) when (ex is UnauthorizedException or ForbiddenException)
            {
                logger.LogWarning(
                    "Terminating SignalR connection {ConnectionId} during {HubMethod} due to failed live auth validation: {Reason}",
                    invocationContext.Context.ConnectionId,
                    invocationContext.HubMethodName,
                    ex.Message);

                // Abort the revoked/expired WebSocket shortly after SignalR flushes the HubException frame
                // so the client receives the structured auth error while the connection is still terminated
                // and stops receiving future broadcasts.
                var hubContext = invocationContext.Context;
                _ = Task.Run(async () =>
                {
                    await Task.Delay(50);
                    try
                    {
                        hubContext.Abort();
                    }
                    catch
                    {
                        // Connection may already be closed.
                    }
                });

                throw new HubException(ex.Message);
            }

            return await next(invocationContext);
        }
        finally
        {
            accessor.Principal = previousPrincipal;
            accessor.ValidatedUserId = previousValidatedUserId;
        }
    }
}
