using FluentAssertions;
using StudentFeeDueLedger.Domain.Exceptions;
using StudentFeeDueLedger.Domain.Services;

namespace StudentFeeDueLedger.UnitTests;

public sealed class FeeCalculatorTests
{
    [Fact]
    public void CalculateAdmissionFees_RoundsHalfUpAwayFromZero_MatchesBriefExample()
    {
        var courses = new[]
        {
            new CourseFeeInput(Guid.NewGuid(), "Course A", 875)
        };

        var result = FeeCalculator.CalculateAdmissionFees(courses, 10m);

        result.TotalFee.Should().Be(875);
        result.TotalDiscount.Should().Be(88); // 87.5 -> 88
        result.TotalPayable.Should().Be(787);
        result.Courses.Should().ContainSingle(c => c.DiscountAllocated == 88 && c.PayableAmount == 787);
    }

    [Fact]
    public void CalculateAdmissionFees_AllocatesRemainderDeterministicallySoCourseDiscountsSumToTotal()
    {
        var id1 = Guid.Parse("00000000-0000-0000-0000-000000000001");
        var id2 = Guid.Parse("00000000-0000-0000-0000-000000000002");

        var courses = new[]
        {
            new CourseFeeInput(id2, "Course B", 1050),
            new CourseFeeInput(id1, "Course A", 1050)
        };

        var result = FeeCalculator.CalculateAdmissionFees(courses, 15m);

        result.TotalFee.Should().Be(2100);
        result.TotalDiscount.Should().Be(315);
        result.TotalPayable.Should().Be(1785);
        result.Courses.Sum(c => c.DiscountAllocated).Should().Be(result.TotalDiscount);
        result.Courses.Sum(c => c.PayableAmount).Should().Be(result.TotalPayable);
        result.Courses.Single(c => c.CourseId == id1).DiscountAllocated.Should().Be(158);
        result.Courses.Single(c => c.CourseId == id2).DiscountAllocated.Should().Be(157);
    }

    [Theory]
    [InlineData(-0.01)]
    [InlineData(100.01)]
    public void CalculateAdmissionFees_RejectsOutOfRangeDiscount(decimal discount)
    {
        var courses = new[] { new CourseFeeInput(Guid.NewGuid(), "Frontend", 10000) };

        var act = () => FeeCalculator.CalculateAdmissionFees(courses, discount);

        act.Should().Throw<ValidationDomainException>()
            .Where(e => e.ErrorCode == "INVALID_DISCOUNT_RANGE");
    }

    [Fact]
    public void CalculateAdmissionFees_RejectsMoreThanTwoDecimalPlaces()
    {
        var courses = new[] { new CourseFeeInput(Guid.NewGuid(), "Frontend", 10000) };

        var act = () => FeeCalculator.CalculateAdmissionFees(courses, 12.345m);

        act.Should().Throw<ValidationDomainException>()
            .Where(e => e.ErrorCode == "INVALID_DISCOUNT_PRECISION");
    }
}
