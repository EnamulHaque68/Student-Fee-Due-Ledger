using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Domain.Entities;

public sealed class StudentCourse
{
    public Guid Id { get; private set; }
    public Guid StudentId { get; private set; }
    public Guid ProgramId { get; private set; }
    public Guid CourseId { get; private set; }
    public string CourseNameSnapshot { get; private set; } = string.Empty;
    public long FeeSnapshot { get; private set; }
    public long DiscountAllocated { get; private set; }
    public long PayableAmount { get; private set; }

    public Student Student { get; private set; } = null!;
    public ProgramCourse ProgramCourse { get; private set; } = null!;

    private StudentCourse()
    {
    }

    private StudentCourse(
        Guid id,
        Guid studentId,
        Guid programId,
        Guid courseId,
        string courseNameSnapshot,
        long feeSnapshot,
        long discountAllocated,
        long payableAmount)
    {
        Id = id;
        StudentId = studentId;
        ProgramId = programId;
        CourseId = courseId;
        CourseNameSnapshot = courseNameSnapshot;
        FeeSnapshot = feeSnapshot;
        DiscountAllocated = discountAllocated;
        PayableAmount = payableAmount;
    }

    public static StudentCourse CreateSnapshot(
        Guid studentId,
        Guid programId,
        Guid courseId,
        string courseNameSnapshot,
        long feeSnapshot,
        long discountAllocated,
        long payableAmount)
    {
        if (feeSnapshot <= 0)
        {
            throw new ValidationDomainException("Fee snapshot must be positive.", "INVALID_FEE_SNAPSHOT");
        }

        if (discountAllocated < 0 || discountAllocated > feeSnapshot)
        {
            throw new ValidationDomainException(
                "Allocated discount cannot be negative or exceed course fee.",
                "INVALID_COURSE_DISCOUNT");
        }

        if (payableAmount != feeSnapshot - discountAllocated)
        {
            throw new ValidationDomainException(
                "Payable amount must equal fee snapshot minus allocated discount.",
                "INVALID_COURSE_PAYABLE");
        }

        return new StudentCourse(
            Guid.NewGuid(),
            studentId,
            programId,
            courseId,
            courseNameSnapshot,
            feeSnapshot,
            discountAllocated,
            payableAmount);
    }
}
