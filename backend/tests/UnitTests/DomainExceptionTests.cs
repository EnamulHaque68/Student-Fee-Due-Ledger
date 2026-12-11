using FluentAssertions;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.UnitTests;

public sealed class DomainExceptionTests
{
    [Fact]
    public void OverpaymentException_MapsToHttp422WithExpectedCode()
    {
        var ex = new OverpaymentException(6000, 5000);

        ex.HttpStatusCode.Should().Be(422);
        ex.ErrorCode.Should().Be("OVERPAYMENT_NOT_ALLOWED");
    }

    [Fact]
    public void DuplicateReversalException_MapsToHttp409WithExpectedCode()
    {
        var ex = new DuplicateReversalException(Guid.NewGuid());

        ex.HttpStatusCode.Should().Be(409);
        ex.ErrorCode.Should().Be("PAYMENT_ALREADY_REVERSED");
    }
}
