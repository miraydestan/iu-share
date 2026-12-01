namespace IUShare.API.Exceptions;

public abstract class ApiException(
    int statusCode,
    string title,
    string message,
    IReadOnlyDictionary<string, string[]>? errors = null) : Exception(message)
{
    public int StatusCode { get; } = statusCode;

    public string Title { get; } = title;

    public IReadOnlyDictionary<string, string[]>? Errors { get; } = errors;
}

public sealed class ValidationException : ApiException
{
    public ValidationException(string message)
        : base(StatusCodes.Status400BadRequest, "Validation Failed", message)
    {
    }

    public ValidationException(string field, string errorMessage)
        : base(
            StatusCodes.Status400BadRequest,
            "Validation Failed",
            errorMessage,
            new Dictionary<string, string[]> { [field] = [errorMessage] })
    {
    }

    public ValidationException(IReadOnlyDictionary<string, string[]> errors, string? message = null)
        : base(
            StatusCodes.Status400BadRequest,
            "Validation Failed",
            message ?? "One or more validation errors occurred.",
            errors)
    {
    }
}

public sealed class UnauthorizedException(string message)
    : ApiException(StatusCodes.Status401Unauthorized, "Unauthorized", message);

public sealed class ForbiddenException(string message)
    : ApiException(StatusCodes.Status403Forbidden, "Forbidden", message);

public sealed class NotFoundException(string message)
    : ApiException(StatusCodes.Status404NotFound, "Not Found", message);

public sealed class ConflictException(string message)
    : ApiException(StatusCodes.Status409Conflict, "Conflict", message);

public sealed class TooManyRequestsException(string message)
    : ApiException(StatusCodes.Status429TooManyRequests, "Too Many Requests", message);

public sealed class ServiceUnavailableException(string message)
    : ApiException(StatusCodes.Status503ServiceUnavailable, "Service Unavailable", message);
