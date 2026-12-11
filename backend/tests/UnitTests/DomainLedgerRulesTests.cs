using FluentAssertions;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;
using StudentFeeDueLedger.Domain.Services;
using StudentFeeDueLedger.Domain.Time;

namespace StudentFeeDueLedger.UnitTests;

public sealed class DomainLedgerRulesTests
{
    [Fact]
    public void Course_CreateAndUpdateFee_EnforcesPositiveWholeTaka()
    {
        var t0 = new DateTimeOffset(2026, 12, 11, 2, 0, 0, TimeSpan.Zero);
        var course = Course.Create("System Design", 12000, t0);

        course.CurrentFee.Should().Be(12000);
        course.UpdateFee(15000, t0.AddHours(1));
        course.CurrentFee.Should().Be(15000);

        var invalidCreate = () => Course.Create("Free Course", 0, t0);
        invalidCreate.Should().Throw<ValidationDomainException>()
            .Where(e => e.ErrorCode == "INVALID_COURSE_FEE");

        var invalidUpdate = () => course.UpdateFee(-100, t0.AddHours(2));
        invalidUpdate.Should().Throw<ValidationDomainException>()
            .Where(e => e.ErrorCode == "INVALID_COURSE_FEE");
    }

    [Fact]
    public void Student_Admit_PreservesFeeSnapshotEvenIfCatalogCourseFeeChangesLater()
    {
        var t0 = new DateTimeOffset(2026, 12, 11, 2, 0, 0, TimeSpan.Zero);
        var course = Course.Create("Backend Architecture", 10000, t0);

        var student = Student.Admit(
            Guid.NewGuid(),
            Guid.NewGuid(),
            "Tariqul Islam",
            "01711223344",
            [new CourseFeeInput(course.Id, course.Name, course.CurrentFee)],
            10m,
            t0);

        course.UpdateFee(18000, t0.AddDays(1));

        student.TotalFee.Should().Be(10000);
        student.TotalDiscount.Should().Be(1000);
        student.TotalPayable.Should().Be(9000);
        student.Courses.Should().ContainSingle(sc =>
            sc.CourseId == course.Id &&
            sc.FeeSnapshot == 10000 &&
            sc.DiscountAllocated == 1000 &&
            sc.PayableAmount == 9000);
    }

    [Fact]
    public void Student_Admit_SupportsZeroAndHundredPercentDiscounts()
    {
        var t0 = new DateTimeOffset(2026, 12, 11, 2, 0, 0, TimeSpan.Zero);
        var courses = new[]
        {
            new CourseFeeInput(Guid.NewGuid(), "C#", 8000),
            new CourseFeeInput(Guid.NewGuid(), "PostgreSQL", 4000)
        };

        var fullPay = Student.Admit(Guid.NewGuid(), Guid.NewGuid(), "A", "01700000001", courses, 0m, t0);
        fullPay.TotalFee.Should().Be(12000);
        fullPay.TotalDiscount.Should().Be(0);
        fullPay.TotalPayable.Should().Be(12000);

        var scholarship = Student.Admit(Guid.NewGuid(), Guid.NewGuid(), "B", "01700000002", courses, 100m, t0);
        scholarship.TotalFee.Should().Be(12000);
        scholarship.TotalDiscount.Should().Be(12000);
        scholarship.TotalPayable.Should().Be(0);
        scholarship.CalculateDue(0).Should().Be(0);
    }

    [Fact]
    public void Student_CalculateDue_ExcludesReversedPaymentsWhenComputingValidPaidTotal()
    {
        var t0 = new DateTimeOffset(2026, 12, 11, 2, 0, 0, TimeSpan.Zero);
        var student = Student.Admit(
            Guid.NewGuid(),
            Guid.NewGuid(),
            "Nadia",
            "01811223344",
            [new CourseFeeInput(Guid.NewGuid(), "React", 10000)],
            0m,
            t0);

        var p1 = Payment.Create(student.Id, student.AdmissionBranchId, "0010000001", 4000, t0.AddMinutes(1), t0.AddMinutes(1));
        var p2 = Payment.Create(student.Id, student.AdmissionBranchId, "0010000002", 3000, t0.AddMinutes(2), t0.AddMinutes(2));

        var reversedIds = new HashSet<Guid> { p2.Id };
        var validPaid = new[] { p1, p2 }.Where(p => !reversedIds.Contains(p.Id)).Sum(p => p.Amount);

        student.CalculateDue(validPaid).Should().Be(6000);
    }

    [Theory]
    [InlineData("001000001")]
    [InlineData("00100000001")]
    [InlineData("001000000A")]
    [InlineData("")]
    public void Payment_Create_RejectsMalformedReceiptNumbers(string receiptNumber)
    {
        var now = new DateTimeOffset(2026, 12, 11, 5, 0, 0, TimeSpan.Zero);
        var act = () => Payment.Create(Guid.NewGuid(), Guid.NewGuid(), receiptNumber, 1000, now, now);

        act.Should().Throw<BusinessRuleException>()
            .Where(e => e.ErrorCode == "INVALID_RECEIPT_NUMBER");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-50)]
    public void Payment_Create_RejectsNonPositiveWholeTakaAmount(long amount)
    {
        var now = new DateTimeOffset(2026, 12, 11, 5, 0, 0, TimeSpan.Zero);
        var act = () => Payment.Create(Guid.NewGuid(), Guid.NewGuid(), "0010000001", amount, now, now);

        act.Should().Throw<ValidationDomainException>()
            .Where(e => e.ErrorCode == "INVALID_PAYMENT_AMOUNT");
    }

    [Fact]
    public void FeeCalculator_ThreeUnequalCourses_SumsAllocatedDiscountsExactly()
    {
        var courses = new[]
        {
            new CourseFeeInput(Guid.Parse("00000000-0000-0000-0000-000000000003"), "Course 3", 3333),
            new CourseFeeInput(Guid.Parse("00000000-0000-0000-0000-000000000001"), "Course 1", 3333),
            new CourseFeeInput(Guid.Parse("00000000-0000-0000-0000-000000000002"), "Course 2", 3334)
        };

        var result = FeeCalculator.CalculateAdmissionFees(courses, 13.37m);

        result.TotalFee.Should().Be(10000);
        result.TotalDiscount.Should().Be(1337);
        result.TotalPayable.Should().Be(8663);
        result.Courses.Sum(c => c.DiscountAllocated).Should().Be(result.TotalDiscount);
        result.Courses.Sum(c => c.PayableAmount).Should().Be(result.TotalPayable);
        result.Courses.Should().OnlyContain(c => c.PayableAmount == c.FeeSnapshot - c.DiscountAllocated);
    }

    [Fact]
    public void DhakaTime_NormalizesDifferentSourceTimezonesAndMidnightBoundary()
    {
        // Equivalent instant across EST (-05:00), UTC (+00:00), and JST (+09:00): 2026-12-10 17:59:59 UTC
        var estBefore = new DateTimeOffset(2026, 12, 10, 12, 59, 59, TimeSpan.FromHours(-5));
        var utcBefore = new DateTimeOffset(2026, 12, 10, 17, 59, 59, TimeSpan.Zero);
        var jstBefore = new DateTimeOffset(2026, 12, 11, 2, 59, 59, TimeSpan.FromHours(9));

        DhakaTime.ToDhakaDate(estBefore).Should().Be(new DateOnly(2026, 12, 10));
        DhakaTime.ToDhakaDate(utcBefore).Should().Be(new DateOnly(2026, 12, 10));
        DhakaTime.ToDhakaDate(jstBefore).Should().Be(new DateOnly(2026, 12, 10));
        DhakaTime.ToDhakaOffset(estBefore).Offset.Should().Be(TimeSpan.FromHours(6));

        // 1 second later -> 2026-12-11 00:00:00 +06:00
        var estAfter = estBefore.AddSeconds(1);
        DhakaTime.ToDhakaDate(estAfter).Should().Be(new DateOnly(2026, 12, 11));
        DhakaTime.ToDhakaOffset(estAfter).Hour.Should().Be(0);
    }
}
