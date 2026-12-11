using FluentAssertions;
using FluentValidation;
using Microsoft.Extensions.Logging.Abstractions;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.UnitTests.Payments;

public sealed class ReversePaymentHandlerTests
{
    private sealed class FakeClock : IDateTimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = new(2026, 12, 11, 6, 0, 0, TimeSpan.Zero);
        public DateOnly TodayDhakaDate => new(2026, 12, 11);
    }

    private sealed class FakeReversalRepository : IReversalRepository
    {
        public HashSet<Guid> KnownPayments { get; } = [];
        public HashSet<Guid> ReversedPayments { get; } = [];
        public int Calls { get; private set; }

        public Func<Guid, string, DateTimeOffset, PaymentReversalDto>? CustomResult { get; set; }

        public Task<PaymentReversalDto> ReversePaymentAsync(
            Guid paymentId,
            string reason,
            DateTimeOffset reversedAt,
            CancellationToken cancellationToken = default)
        {
            Calls++;
            if (!KnownPayments.Contains(paymentId))
            {
                throw new EntityNotFoundException("Payment", paymentId);
            }

            if (!ReversedPayments.Add(paymentId))
            {
                throw new DuplicateReversalException(paymentId);
            }

            if (CustomResult is not null)
            {
                return Task.FromResult(CustomResult(paymentId, reason, reversedAt));
            }

            return Task.FromResult(new PaymentReversalDto(
                Guid.NewGuid(),
                paymentId,
                Guid.NewGuid(),
                Guid.NewGuid(),
                "001",
                "Dhaka",
                "0010000001",
                5000,
                reason,
                reversedAt,
                15000));
        }
    }

    [Fact]
    public async Task HandleAsync_ValidReversal_ReturnsAuditDtoAndPreservesOriginalReceipt()
    {
        var paymentId = Guid.NewGuid();
        var repo = new FakeReversalRepository();
        repo.KnownPayments.Add(paymentId);
        var clock = new FakeClock();
        var handler = new ReversePaymentHandler(
            repo,
            new ReversePaymentRequestValidator(),
            clock,
            NullLogger<ReversePaymentHandler>.Instance);

        var result = await handler.HandleAsync(paymentId, new ReversePaymentRequest("  Incorrect payment amount  "));

        result.PaymentId.Should().Be(paymentId);
        result.ReceiptNumber.Should().Be("0010000001");
        result.Amount.Should().Be(5000);
        result.Reason.Should().Be("Incorrect payment amount");
        result.ReversedAt.Should().Be(clock.UtcNow);
        result.StudentDueAfterReversal.Should().Be(15000);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task HandleAsync_EmptyReason_ThrowsValidationExceptionWithoutTouchingRepository(string reason)
    {
        var repo = new FakeReversalRepository();
        var handler = new ReversePaymentHandler(
            repo,
            new ReversePaymentRequestValidator(),
            new FakeClock(),
            NullLogger<ReversePaymentHandler>.Instance);

        var act = () => handler.HandleAsync(Guid.NewGuid(), new ReversePaymentRequest(reason));

        await act.Should().ThrowAsync<ValidationException>();
        repo.Calls.Should().Be(0);
    }

    [Fact]
    public async Task HandleAsync_MissingPayment_ThrowsEntityNotFoundException()
    {
        var repo = new FakeReversalRepository();
        var handler = new ReversePaymentHandler(
            repo,
            new ReversePaymentRequestValidator(),
            new FakeClock(),
            NullLogger<ReversePaymentHandler>.Instance);

        var act = () => handler.HandleAsync(Guid.NewGuid(), new ReversePaymentRequest("Wrong entry"));

        await act.Should().ThrowAsync<EntityNotFoundException>()
            .Where(e => e.HttpStatusCode == 404);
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
    public async Task HandleAsync_DuplicateReversal_ThrowsDuplicateReversalExceptionWithHttp409()
    {
        var paymentId = Guid.NewGuid();
        var repo = new FakeReversalRepository();
        repo.KnownPayments.Add(paymentId);
        var handler = new ReversePaymentHandler(
            repo,
            new ReversePaymentRequestValidator(),
            new FakeClock(),
            NullLogger<ReversePaymentHandler>.Instance);

        await handler.HandleAsync(paymentId, new ReversePaymentRequest("First reversal"));
        var duplicateAct = () => handler.HandleAsync(paymentId, new ReversePaymentRequest("Second reversal"));

        await duplicateAct.Should().ThrowAsync<DuplicateReversalException>()
            .Where(e => e.HttpStatusCode == 409 && e.ErrorCode == "PAYMENT_ALREADY_REVERSED");
    }

    [Fact]
    public async Task HandleAsync_InvalidatesCachedReportForOriginalPaymentDhakaDate()
    {
        var paymentId = Guid.NewGuid();
        var branchId = Guid.NewGuid();
        var cache = new RecordingCacheService();
        var repo = new FakeReversalRepository
        {
            CustomResult = (id, reason, reversedAt) => new PaymentReversalDto(
                Guid.NewGuid(),
                id,
                Guid.NewGuid(),
                branchId,
                "001",
                "Dhaka",
                "0010000001",
                5000,
                reason,
                reversedAt,
                5000,
                new DateTimeOffset(2026, 12, 9, 20, 0, 0, TimeSpan.FromHours(6)))
        };
        repo.KnownPayments.Add(paymentId);

        var handler = new ReversePaymentHandler(
            repo,
            new ReversePaymentRequestValidator(),
            new FakeClock(),
            NullLogger<ReversePaymentHandler>.Instance,
            cache);

        await handler.HandleAsync(paymentId, new ReversePaymentRequest("Wrong amount"));

        cache.RemovedKeys.Should().ContainSingle($"ledger:collections:{branchId:D}:2026-12-09");
    }
}
