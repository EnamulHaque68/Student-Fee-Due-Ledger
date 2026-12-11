using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Domain.Entities;

public sealed class PaymentReversal
{
    public Guid Id { get; private set; }
    public Guid PaymentId { get; private set; }
    public string Reason { get; private set; } = string.Empty;
    public DateTimeOffset ReversedAt { get; private set; }

    public Payment Payment { get; private set; } = null!;

    private PaymentReversal()
    {
    }

    private PaymentReversal(Guid id, Guid paymentId, string reason, DateTimeOffset reversedAt)
    {
        Id = id;
        PaymentId = paymentId;
        Reason = reason;
        ReversedAt = reversedAt;
    }

    public static PaymentReversal Create(Guid paymentId, string reason, DateTimeOffset reversedAt, Guid? id = null)
    {
        var trimmedReason = reason?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedReason) || trimmedReason.Length > 500)
        {
            throw new ValidationDomainException(
                "Reversal reason is required and must not exceed 500 characters.",
                "INVALID_REVERSAL_REASON");
        }

        return new PaymentReversal(id ?? Guid.NewGuid(), paymentId, trimmedReason, reversedAt);
    }
}
