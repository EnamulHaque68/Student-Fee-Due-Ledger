namespace StudentFeeDueLedger.Application.Payments;

public interface IPaymentRepository
{
    Task<PaymentReceiptDto> RecordPaymentAsync(
        Guid studentId,
        RecordPaymentRequest request,
        string? idempotencyKey,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken = default);
}
