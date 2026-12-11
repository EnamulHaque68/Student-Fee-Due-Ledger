using FluentValidation;
using Microsoft.Extensions.Logging;
using StudentFeeDueLedger.Application.Collections;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Domain.Time;

namespace StudentFeeDueLedger.Application.Payments;

public interface IReversePaymentHandler
{
    Task<PaymentReversalDto> HandleAsync(
        Guid paymentId,
        ReversePaymentRequest request,
        CancellationToken cancellationToken = default);
}

public sealed class ReversePaymentHandler : IReversePaymentHandler
{
    private readonly IReversalRepository _reversalRepository;
    private readonly IValidator<ReversePaymentRequest> _validator;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly ILogger<ReversePaymentHandler> _logger;
    private readonly ICacheService? _cacheService;

    public ReversePaymentHandler(
        IReversalRepository reversalRepository,
        IValidator<ReversePaymentRequest> validator,
        IDateTimeProvider dateTimeProvider,
        ILogger<ReversePaymentHandler> logger,
        ICacheService? cacheService = null)
    {
        _reversalRepository = reversalRepository;
        _validator = validator;
        _dateTimeProvider = dateTimeProvider;
        _logger = logger;
        _cacheService = cacheService;
    }

    public async Task<PaymentReversalDto> HandleAsync(
        Guid paymentId,
        ReversePaymentRequest request,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var validationResult = await _validator.ValidateAsync(request, cancellationToken);
        if (!validationResult.IsValid)
        {
            throw new ValidationException(validationResult.Errors);
        }

        var trimmedReason = request.Reason.Trim();
        var reversed = await _reversalRepository.ReversePaymentAsync(
            paymentId,
            trimmedReason,
            _dateTimeProvider.UtcNow,
            cancellationToken);

        _logger.LogInformation(
            "Reversed payment {PaymentId} (Receipt={ReceiptNumber}, OriginalBranch={BranchCode}, Amount={Amount} BDT, Student={StudentId}, DueAfter={DueAfter}, Reason={Reason}).",
            reversed.PaymentId, reversed.ReceiptNumber, reversed.BranchCode,
            reversed.Amount, reversed.StudentId, reversed.StudentDueAfterReversal, reversed.Reason);

        if (_cacheService is not null && reversed.OriginalReceivedAt.HasValue)
        {
            var originalDhakaDate = DhakaTime.ToDhakaDate(reversed.OriginalReceivedAt.Value);
            await _cacheService.RemoveAsync(
                CollectionCacheKeys.DailyCollection(reversed.BranchId, originalDhakaDate),
                cancellationToken);
        }

        return reversed;
    }
}
