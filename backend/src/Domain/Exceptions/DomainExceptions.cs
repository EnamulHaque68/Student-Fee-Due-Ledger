namespace StudentFeeDueLedger.Domain.Exceptions;

/// <summary>
/// Base exception for all domain and business-rule violations.
/// </summary>
public abstract class DomainException : Exception
{
    public string ErrorCode { get; }
    public int HttpStatusCode { get; }

    protected DomainException(string message, string errorCode, int httpStatusCode)
        : base(message)
    {
        ErrorCode = errorCode;
        HttpStatusCode = httpStatusCode;
    }
}

public sealed class ValidationDomainException : DomainException
{
    public ValidationDomainException(string message, string errorCode = "VALIDATION_ERROR")
        : base(message, errorCode, 400)
    {
    }
}

public sealed class EntityNotFoundException : DomainException
{
    public EntityNotFoundException(string entityName, object key)
        : base($"{entityName} '{key}' was not found.", "NOT_FOUND", 404)
    {
    }
}

public sealed class ConflictException : DomainException
{
    public ConflictException(string message, string errorCode = "CONFLICT")
        : base(message, errorCode, 409)
    {
    }
}

public sealed class DuplicateReversalException : DomainException
{
    public DuplicateReversalException(Guid paymentId)
        : base($"Payment '{paymentId}' has already been reversed.", "PAYMENT_ALREADY_REVERSED", 409)
    {
    }
}

public sealed class OverpaymentException : DomainException
{
    public OverpaymentException(long attemptedAmount, long remainingDue)
        : base(
            $"Payment amount ({attemptedAmount} BDT) exceeds remaining due ({remainingDue} BDT).",
            "OVERPAYMENT_NOT_ALLOWED",
            422)
    {
    }
}

public sealed class BusinessRuleException : DomainException
{
    public BusinessRuleException(string message, string errorCode = "BUSINESS_RULE_VIOLATION")
        : base(message, errorCode, 422)
    {
    }
}
