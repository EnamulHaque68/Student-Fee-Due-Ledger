namespace StudentFeeDueLedger.Domain.Entities;

public sealed class PaymentIdempotencyRecord
{
    public string IdempotencyKey { get; private set; } = string.Empty;
    public Guid StudentId { get; private set; }
    public string RequestHash { get; private set; } = string.Empty;
    public Guid PaymentId { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }

    public Payment Payment { get; private set; } = null!;

    private PaymentIdempotencyRecord()
    {
    }

    private PaymentIdempotencyRecord(
        string idempotencyKey,
        Guid studentId,
        string requestHash,
        Guid paymentId,
        DateTimeOffset createdAt)
    {
        IdempotencyKey = idempotencyKey;
        StudentId = studentId;
        RequestHash = requestHash;
        PaymentId = paymentId;
        CreatedAt = createdAt;
    }

    public static PaymentIdempotencyRecord Create(
        string idempotencyKey,
        Guid studentId,
        string requestHash,
        Guid paymentId,
        DateTimeOffset createdAt) =>
        new(idempotencyKey.Trim(), studentId, requestHash, paymentId, createdAt);
}
