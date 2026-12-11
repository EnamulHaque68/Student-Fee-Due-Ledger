using FluentValidation;
using Microsoft.Extensions.Logging;
using StudentFeeDueLedger.Application.Collections;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Domain.Exceptions;
using StudentFeeDueLedger.Domain.Time;

namespace StudentFeeDueLedger.Application.Payments;

public interface IRecordPaymentHandler
{
    Task<PaymentReceiptDto> HandleAsync(
        Guid studentId,
        RecordPaymentRequest request,
        string? idempotencyKey = null,
        CancellationToken cancellationToken = default);
}

public sealed class RecordPaymentHandler : IRecordPaymentHandler
{
    private readonly IPaymentRepository _paymentRepository;
    private readonly IValidator<RecordPaymentRequest> _validator;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly ILogger<RecordPaymentHandler> _logger;
    private readonly ICacheService? _cacheService;

    public RecordPaymentHandler(
        IPaymentRepository paymentRepository,
        IValidator<RecordPaymentRequest> validator,
        IDateTimeProvider dateTimeProvider,
        ILogger<RecordPaymentHandler> logger,
        ICacheService? cacheService = null)
    {
        _paymentRepository = paymentRepository;
        _validator = validator;
        _dateTimeProvider = dateTimeProvider;
        _logger = logger;
        _cacheService = cacheService;
    }

    public async Task<PaymentReceiptDto> HandleAsync(
        Guid studentId,
        RecordPaymentRequest request,
        string? idempotencyKey = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var validationResult = await _validator.ValidateAsync(request, cancellationToken);
        if (!validationResult.IsValid)
        {
            throw new ValidationException(validationResult.Errors);
        }

        var utcNow = _dateTimeProvider.UtcNow;
        var effectiveReceivedAt = (request.ReceivedAt ?? utcNow).ToUniversalTime();

        if (effectiveReceivedAt > utcNow)
        {
            throw new BusinessRuleException(
                "Payment receivedAt timestamp cannot be in the future.",
                "FUTURE_RECEIVED_AT");
        }

        var normalizedKey = string.IsNullOrWhiteSpace(idempotencyKey) ? null : idempotencyKey.Trim();
        if (normalizedKey is not null && normalizedKey.Length > 100)
        {
            throw new ValidationDomainException(
                "Idempotency-Key header must not exceed 100 characters.",
                "INVALID_IDEMPOTENCY_KEY");
        }

        var normalizedRequest = request with { ReceivedAt = effectiveReceivedAt };
        var receipt = await _paymentRepository.RecordPaymentAsync(
            studentId,
            normalizedRequest,
            normalizedKey,
            utcNow,
            cancellationToken);

        _logger.LogInformation(
            "Recorded payment {PaymentId} (Receipt={ReceiptNumber}) for student {StudentId} at branch {BranchCode} ({BranchId}): Amount={Amount} BDT, DueAfter={DueAfter}.",
            receipt.Id, receipt.ReceiptNumber, receipt.StudentId,
            receipt.BranchCode, receipt.BranchId, receipt.Amount, receipt.DueAfterPayment);

        if (_cacheService is not null)
        {
            var receivedDhakaDate = DhakaTime.ToDhakaDate(receipt.ReceivedAt);
            await _cacheService.RemoveAsync(
                CollectionCacheKeys.DailyCollection(receipt.BranchId, receivedDhakaDate),
                cancellationToken);
        }

        return receipt;
    }
}
