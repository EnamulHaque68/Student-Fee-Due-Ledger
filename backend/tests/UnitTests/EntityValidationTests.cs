using FluentAssertions;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.UnitTests;

public sealed class EntityValidationTests
{
    [Fact]
    public void BranchReceiptCounter_FormatsTenDigitBranchReceipt()
    {
        var receipt = BranchReceiptCounter.FormatReceiptNumber("001", 42);

        receipt.Should().Be("0010000042");
        receipt.Length.Should().Be(10);
    }

    [Theory]
    [InlineData("000")]
    [InlineData("01")]
    [InlineData("ABC")]
    [InlineData("1000")]
    public void Branch_Create_RejectsInvalidBranchCode(string code)
    {
        var act = () => Branch.Create(code, "Dhaka", DateTimeOffset.UtcNow);

        act.Should().Throw<ValidationDomainException>()
            .Where(e => e.ErrorCode == "INVALID_BRANCH_CODE");
    }

    [Fact]
    public void Payment_Create_RejectsFutureReceivedAt()
    {
        var now = DateTimeOffset.UtcNow;
        var act = () => Payment.Create(
            Guid.NewGuid(),
            Guid.NewGuid(),
            "0100000001",
            1000,
            now.AddMinutes(5),
            now);

        act.Should().Throw<BusinessRuleException>()
            .Where(e => e.ErrorCode == "FUTURE_RECEIVED_AT");
    }

    [Fact]
    public void PaymentReversal_Create_RejectsBlankReason()
    {
        var act = () => PaymentReversal.Create(Guid.NewGuid(), "   ", DateTimeOffset.UtcNow);

        act.Should().Throw<ValidationDomainException>()
            .Where(e => e.ErrorCode == "INVALID_REVERSAL_REASON");
    }
}
