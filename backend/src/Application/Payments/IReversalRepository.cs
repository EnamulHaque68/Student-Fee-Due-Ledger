namespace StudentFeeDueLedger.Application.Payments;

public interface IReversalRepository
{
    Task<PaymentReversalDto> ReversePaymentAsync(
        Guid paymentId,
        string reason,
        DateTimeOffset reversedAt,
        CancellationToken cancellationToken = default);
}
