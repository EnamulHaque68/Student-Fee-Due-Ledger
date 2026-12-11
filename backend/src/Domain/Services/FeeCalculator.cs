using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Domain.Services;

public sealed record CourseFeeInput(Guid CourseId, string CourseName, long CurrentFee);

public sealed record CourseFeeAllocation(
    Guid CourseId,
    string CourseName,
    long FeeSnapshot,
    long DiscountAllocated,
    long PayableAmount);

public sealed record AdmissionFeeCalculation(
    decimal DiscountPercent,
    long TotalFee,
    long TotalDiscount,
    long TotalPayable,
    IReadOnlyList<CourseFeeAllocation> Courses);

public static class FeeCalculator
{
    public static AdmissionFeeCalculation CalculateAdmissionFees(
        IReadOnlyCollection<CourseFeeInput> courses,
        decimal discountPercent)
    {
        if (courses is null || courses.Count == 0)
        {
            throw new ValidationDomainException(
                "At least one course must be selected for student admission.",
                "COURSES_REQUIRED");
        }

        if (discountPercent < 0m || discountPercent > 100m)
        {
            throw new ValidationDomainException(
                "Discount percent must be between 0 and 100.",
                "INVALID_DISCOUNT_RANGE");
        }

        if (decimal.Round(discountPercent, 2) != discountPercent)
        {
            throw new ValidationDomainException(
                "Discount percent may have at most 2 decimal places.",
                "INVALID_DISCOUNT_PRECISION");
        }

        var distinctCount = courses.Select(c => c.CourseId).Distinct().Count();
        if (distinctCount != courses.Count)
        {
            throw new ValidationDomainException(
                "Duplicate courses cannot be selected in a single admission.",
                "DUPLICATE_COURSE_SELECTION");
        }

        foreach (var course in courses)
        {
            if (course.CurrentFee <= 0)
            {
                throw new ValidationDomainException(
                    $"Course '{course.CourseName}' must have a positive whole-Taka fee.",
                    "INVALID_COURSE_FEE");
            }
        }

        long totalFee = courses.Sum(c => c.CurrentFee);
        decimal rawTotalDiscount = (totalFee * discountPercent) / 100m;
        long totalDiscount = (long)Math.Round(rawTotalDiscount, 0, MidpointRounding.AwayFromZero);
        long totalPayable = totalFee - totalDiscount;

        var working = courses.Select(c =>
        {
            decimal exact = (c.CurrentFee * discountPercent) / 100m;
            long floored = (long)Math.Floor(exact);
            decimal remainder = exact - floored;
            return (Course: c, Floored: floored, Remainder: remainder);
        }).ToList();

        long remainderTakaToDistribute = totalDiscount - working.Sum(x => x.Floored);

        var remainderCourseIds = working
            .OrderByDescending(x => x.Remainder)
            .ThenBy(x => x.Course.CourseId)
            .Take((int)remainderTakaToDistribute)
            .Select(x => x.Course.CourseId)
            .ToHashSet();

        var allocations = working.Select(x =>
        {
            long allocatedDiscount = x.Floored + (remainderCourseIds.Contains(x.Course.CourseId) ? 1L : 0L);
            long payable = x.Course.CurrentFee - allocatedDiscount;
            return new CourseFeeAllocation(
                x.Course.CourseId,
                x.Course.CourseName,
                x.Course.CurrentFee,
                allocatedDiscount,
                payable);
        }).ToList();

        return new AdmissionFeeCalculation(
            discountPercent,
            totalFee,
            totalDiscount,
            totalPayable,
            allocations);
    }
}
