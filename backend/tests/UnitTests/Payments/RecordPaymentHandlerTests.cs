using FluentAssertions;
using FluentValidation;
using Microsoft.Extensions.Logging.Abstractions;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.UnitTests.Payments;

public sealed class RecordPaymentHandlerTests
{
    private sealed class FakeClock : IDateTimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = new(2026, 12, 11, 5, 0, 0, TimeSpan.Zero);
        public DateOnly TodayDhakaDate => new(2026, 12, 11);
    }

    private sealed class FakePaymentRepository : IPaymentRepository
    {
        public long RemainingDue { get; set; } = 10000;
        public long Sequence { get; private set; }
        public int CallCount { get; private set; }

        public Task<PaymentReceiptDto> RecordPaymentAsync(
            Guid studentId,
            RecordPaymentRequest request,
            string? idempotencyKey,
            DateTimeOffset utcNow,
            CancellationToken cancellationToken = default)
        {
            CallCount++;
            if (RemainingDue <= 0 || request.Amount > RemainingDue)
            {
                throw new OverpaymentException(request.Amount, RemainingDue);
            }

            Sequence++;
            RemainingDue -= request.Amount;
            var receipt = BranchReceiptCounter.FormatReceiptNumber("001", Sequence);

            return Task.FromResult(new PaymentReceiptDto(
                Guid.NewGuid(),
                studentId,
                "MD Enamul Haque",
                request.BranchId,
                "001",
                "Dhaka",
                receipt,
                request.Amount,
                request.ReceivedAt ?? utcNow,
                "11-12-2026",
                10000,
                10000 - RemainingDue,
                RemainingDue));
        }
    }

    [Fact]
    public async Task HandleAsync_ValidPayment_GeneratesTenDigitReceiptAndDefaultsReceivedAt()
    {
        var repo = new FakePaymentRepository { RemainingDue = 10000 };
        var clock = new FakeClock();
        var handler = new RecordPaymentHandler(
            repo,
            new RecordPaymentRequestValidator(),
            clock,
            NullLogger<RecordPaymentHandler>.Instance);

        var receipt = await handler.HandleAsync(
            Guid.NewGuid(),
            new RecordPaymentRequest(Guid.NewGuid(), 10000, null));

        receipt.ReceiptNumber.Should().Be("0010000001");
        receipt.ReceivedAt.Should().Be(clock.UtcNow);
        receipt.ReceivedAtDhakaDate.Should().Be("11-12-2026");
        receipt.DueAfterPayment.Should().Be(0);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-500)]
    public async Task HandleAsync_NonPositiveAmount_ThrowsValidationExceptionWithoutTouchingRepo(long amount)
    {
        var repo = new FakePaymentRepository();
        var handler = new RecordPaymentHandler(
            repo,
            new RecordPaymentRequestValidator(),
            new FakeClock(),
            NullLogger<RecordPaymentHandler>.Instance);

        var act = () => handler.HandleAsync(
            Guid.NewGuid(),
            new RecordPaymentRequest(Guid.NewGuid(), amount));

        await act.Should().ThrowAsync<ValidationException>();
        repo.CallCount.Should().Be(0);
    }

    [Fact]
    public async Task HandleAsync_FutureReceivedAt_ThrowsBusinessRuleExceptionWithoutTouchingRepo()
    {
        var repo = new FakePaymentRepository();
        var clock = new FakeClock();
        var handler = new RecordPaymentHandler(
            repo,
            new RecordPaymentRequestValidator(),
            clock,
            NullLogger<RecordPaymentHandler>.Instance);

        var futureDhaka = new DateTimeOffset(2026, 12, 11, 11, 5, 0, TimeSpan.FromHours(6)); // 05:05Z > 05:00Z

        var act = () => handler.HandleAsync(
            Guid.NewGuid(),
            new RecordPaymentRequest(Guid.NewGuid(), 1000, futureDhaka));

        await act.Should().ThrowAsync<BusinessRuleException>()
            .Where(e => e.ErrorCode == "FUTURE_RECEIVED_AT" && e.HttpStatusCode == 422);
        repo.CallCount.Should().Be(0);
    }

    private sealed class RecordingCacheService : ICacheService
    {
        public List<string> RemovedKeys { get; } = [];
        public Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default) => Task.FromResult<T?>(default);
        public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task RemoveAsync(string key, CancellationToken cancellationToken = default)
        {
            RemovedKeys.Add(key);
            return Task.CompletedTask;
        }
    }

    [Fact]
    public async Task HandleAsync_OverpaymentOrZeroDue_ThrowsOverpaymentExceptionAndPreservesSequence()
    {
        var repo = new FakePaymentRepository { RemainingDue = 0 };
        var handler = new RecordPaymentHandler(
            repo,
            new RecordPaymentRequestValidator(),
            new FakeClock(),
            NullLogger<RecordPaymentHandler>.Instance);

        var act = () => handler.HandleAsync(
            Guid.NewGuid(),
            new RecordPaymentRequest(Guid.NewGuid(), 100));

        await act.Should().ThrowAsync<OverpaymentException>()
            .Where(e => e.HttpStatusCode == 422);
        repo.Sequence.Should().Be(0);
    }

    [Fact]
    public async Task HandleAsync_InvalidatesDailyCollectionCacheForReceivedDhakaDate()
    {
        var repo = new FakePaymentRepository { RemainingDue = 10000 };
        var cache = new RecordingCacheService();
        var branchId = Guid.NewGuid();
        var handler = new RecordPaymentHandler(
            repo,
            new RecordPaymentRequestValidator(),
            new FakeClock(),
            NullLogger<RecordPaymentHandler>.Instance,
            cache);

        var yesterdayDhaka = new DateTimeOffset(2026, 12, 10, 22, 0, 0, TimeSpan.FromHours(6));
        await handler.HandleAsync(Guid.NewGuid(), new RecordPaymentRequest(branchId, 2500, yesterdayDhaka));

        cache.RemovedKeys.Should().ContainSingle($"ledger:collections:{branchId:D}:2026-12-10");
    }
}
