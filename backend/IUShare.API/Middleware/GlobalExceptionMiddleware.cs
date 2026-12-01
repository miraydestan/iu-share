using System.Text.Json;
using IUShare.API.Exceptions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace IUShare.API.Middleware;

public sealed class GlobalExceptionMiddleware(
    RequestDelegate next,
    ILogger<GlobalExceptionMiddleware> logger)
{
    private static readonly JsonSerializerOptions ProblemJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            if (!context.Response.HasStarted)
            {
                context.Response.StatusCode = 499;
            }
        }
        catch (Exception ex)
        {
            await HandleExceptionAsync(context, ex);
        }
    }

    private async Task HandleExceptionAsync(HttpContext context, Exception exception)
    {
        if (context.Response.HasStarted)
        {
            logger.LogWarning(exception, "Response already started before exception could be handled.");
            return;
        }

        var problemDetails = MapExceptionToProblemDetails(context, exception);

        if (problemDetails.Status >= 500)
        {
            logger.LogError(
                exception,
                "Unhandled exception for {Method} {Path} (TraceId: {TraceId})",
                context.Request.Method,
                context.Request.Path,
                context.TraceIdentifier);
        }
        else
        {
            logger.LogWarning(
                "Request error {StatusCode} for {Method} {Path}: {Title} (TraceId: {TraceId})",
                problemDetails.Status,
                context.Request.Method,
                context.Request.Path,
                problemDetails.Title,
                context.TraceIdentifier);
        }

        context.Response.Clear();
        context.Response.StatusCode = problemDetails.Status ?? StatusCodes.Status500InternalServerError;
        context.Response.ContentType = "application/problem+json";

        await context.Response.WriteAsync(
            JsonSerializer.Serialize(problemDetails, problemDetails.GetType(), ProblemJsonOptions),
            context.RequestAborted);
    }

    private static ProblemDetails MapExceptionToProblemDetails(HttpContext context, Exception exception)
    {
        switch (exception)
        {
            case ApiException apiException:
                if (apiException.Errors is { Count: > 0 })
                {
                    var validationProblem = new ValidationProblemDetails(
                        apiException.Errors.ToDictionary(kvp => kvp.Key, kvp => kvp.Value))
                    {
                        Status = apiException.StatusCode,
                        Title = apiException.Title,
                        Detail = apiException.Message,
                        Instance = context.Request.Path
                    };
                    validationProblem.Extensions["traceId"] = context.TraceIdentifier;
                    return validationProblem;
                }

                return CreateProblemDetails(
                    context,
                    apiException.StatusCode,
                    apiException.Title,
                    apiException.Message);

            case DbUpdateConcurrencyException:
                return CreateProblemDetails(
                    context,
                    StatusCodes.Status409Conflict,
                    "Concurrency Conflict",
                    "The resource was modified by another operation. Please refresh and try again.");

            case DbUpdateException dbUpdateException when dbUpdateException.InnerException is PostgresException pgEx:
                return pgEx.SqlState switch
                {
                    PostgresErrorCodes.UniqueViolation => CreateProblemDetails(
                        context,
                        StatusCodes.Status409Conflict,
                        "Conflict",
                        "A conflicting record already exists."),
                    PostgresErrorCodes.ForeignKeyViolation => CreateProblemDetails(
                        context,
                        StatusCodes.Status400BadRequest,
                        "Invalid Reference",
                        "A referenced resource does not exist or cannot be removed while in use."),
                    PostgresErrorCodes.CheckViolation => CreateProblemDetails(
                        context,
                        StatusCodes.Status400BadRequest,
                        "Validation Failed",
                        "The request violates a database integrity rule."),
                    _ => CreateProblemDetails(
                        context,
                        StatusCodes.Status500InternalServerError,
                        "Database Error",
                        "A database error occurred while processing the request.")
                };

            case InvalidOperationException invalidOp when invalidOp.Message.Contains("DateTimeKind.Utc", StringComparison.Ordinal):
                return CreateProblemDetails(
                    context,
                    StatusCodes.Status400BadRequest,
                    "Invalid Timestamp",
                    "All timestamp values must be specified in UTC.");

            default:
                return CreateProblemDetails(
                    context,
                    StatusCodes.Status500InternalServerError,
                    "Internal Server Error",
                    "An unexpected error occurred while processing the request.");
        }
    }

    private static ProblemDetails CreateProblemDetails(
        HttpContext context,
        int statusCode,
        string title,
        string detail)
    {
        var problem = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = detail,
            Instance = context.Request.Path
        };
        problem.Extensions["traceId"] = context.TraceIdentifier;
        return problem;
    }
}
