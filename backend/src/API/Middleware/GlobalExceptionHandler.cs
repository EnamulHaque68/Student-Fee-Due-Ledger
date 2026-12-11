using FluentValidation;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.API.Middleware;

public sealed class GlobalExceptionHandler : IExceptionHandler
{
    private readonly ILogger<GlobalExceptionHandler> _logger;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger)
    {
        _logger = logger;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (statusCode, title, errorCode, detail, errors) = MapException(exception);

        if (statusCode >= 500)
        {
            _logger.LogError(exception, "Unhandled server error at {Path} (TraceId: {TraceId})",
                httpContext.Request.Path, httpContext.TraceIdentifier);
        }
        else
        {
            _logger.LogWarning("Handled {ErrorCode} ({StatusCode}) at {Path}: {Message}",
                errorCode, statusCode, httpContext.Request.Path, detail);
        }

        var problemDetails = new ProblemDetails
        {
            Type = $"https://httpstatuses.com/{statusCode}",
            Title = title,
            Status = statusCode,
            Detail = detail,
            Instance = httpContext.Request.Path
        };

        problemDetails.Extensions["code"] = errorCode;
        problemDetails.Extensions["traceId"] = httpContext.TraceIdentifier;
        if (errors is not null)
        {
            problemDetails.Extensions["errors"] = errors;
        }

        httpContext.Response.StatusCode = statusCode;
        httpContext.Response.ContentType = "application/problem+json";
        await httpContext.Response.WriteAsJsonAsync(problemDetails, cancellationToken);
        return true;
    }

    private static (
        int StatusCode,
        string Title,
        string ErrorCode,
        string Detail,
        IDictionary<string, string[]>? Errors) MapException(Exception exception)
    {
        switch (exception)
        {
            case DomainException domainEx:
                return (
                    domainEx.HttpStatusCode,
                    GetTitle(domainEx.HttpStatusCode),
                    domainEx.ErrorCode,
                    domainEx.Message,
                    null);

            case ValidationException validationEx:
                var groupedErrors = validationEx.Errors
                    .GroupBy(e => e.PropertyName)
                    .ToDictionary(
                        g => g.Key,
                        g => g.Select(e => e.ErrorMessage).Distinct().ToArray());

                return (
                    StatusCodes.Status400BadRequest,
                    "Validation Failed",
                    "VALIDATION_ERROR",
                    "One or more validation errors occurred.",
                    groupedErrors);

            case BadHttpRequestException badReqEx:
                return (
                    StatusCodes.Status400BadRequest,
                    "Invalid Request",
                    "BAD_REQUEST",
                    badReqEx.Message,
                    null);

            default:
                return (
                    StatusCodes.Status500InternalServerError,
                    "Internal Server Error",
                    "INTERNAL_ERROR",
                    "An unexpected error occurred while processing your request. Please try again.",
                    null);
        }
    }

    private static string GetTitle(int statusCode) => statusCode switch
    {
        400 => "Bad Request",
        404 => "Resource Not Found",
        409 => "Conflict",
        422 => "Unprocessable Entity",
        _ => "Server Error"
    };
}
