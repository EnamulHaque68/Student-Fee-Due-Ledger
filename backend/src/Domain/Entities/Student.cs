using StudentFeeDueLedger.Domain.Exceptions;
using StudentFeeDueLedger.Domain.Services;

namespace StudentFeeDueLedger.Domain.Entities;

public sealed class Student
{
    private readonly List<StudentCourse> _courses = [];
    private readonly List<Payment> _payments = [];

    public Guid Id { get; private set; }
    public Guid AdmissionBranchId { get; private set; }
    public Guid ProgramId { get; private set; }
    public string Name { get; private set; } = string.Empty;
    public string Mobile { get; private set; } = string.Empty;
    public decimal DiscountPercent { get; private set; }
    public long TotalFee { get; private set; }
    public long TotalDiscount { get; private set; }
    public long TotalPayable { get; private set; }
    public DateTimeOffset AdmittedAt { get; private set; }

    public Branch AdmissionBranch { get; private set; } = null!;
    public Program Program { get; private set; } = null!;
    public IReadOnlyCollection<StudentCourse> Courses => _courses.AsReadOnly();
    public IReadOnlyCollection<Payment> Payments => _payments.AsReadOnly();

    private Student()
    {
    }

    private Student(
        Guid id,
        Guid admissionBranchId,
        Guid programId,
        string name,
        string mobile,
        decimal discountPercent,
        long totalFee,
        long totalDiscount,
        long totalPayable,
        DateTimeOffset admittedAt)
    {
        Id = id;
        AdmissionBranchId = admissionBranchId;
        ProgramId = programId;
        Name = name;
        Mobile = mobile;
        DiscountPercent = discountPercent;
        TotalFee = totalFee;
        TotalDiscount = totalDiscount;
        TotalPayable = totalPayable;
        AdmittedAt = admittedAt;
    }

    public static Student Admit(
        Guid admissionBranchId,
        Guid programId,
        string name,
        string mobile,
        IReadOnlyCollection<CourseFeeInput> selectedCourses,
        decimal discountPercent,
        DateTimeOffset admittedAt,
        Guid? id = null)
    {
        var trimmedName = name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedName) || trimmedName.Length > 150)
        {
            throw new ValidationDomainException(
                "Student name is required and must not exceed 150 characters.",
                "INVALID_STUDENT_NAME");
        }

        var trimmedMobile = mobile?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedMobile) || trimmedMobile.Length > 30)
        {
            throw new ValidationDomainException(
                "Student mobile number is required and must not exceed 30 characters.",
                "INVALID_STUDENT_MOBILE");
        }

        var calculation = FeeCalculator.CalculateAdmissionFees(selectedCourses, discountPercent);
        var studentId = id ?? Guid.NewGuid();

        var student = new Student(
            studentId,
            admissionBranchId,
            programId,
            trimmedName,
            trimmedMobile,
            calculation.DiscountPercent,
            calculation.TotalFee,
            calculation.TotalDiscount,
            calculation.TotalPayable,
            admittedAt);

        foreach (var course in calculation.Courses)
        {
            student._courses.Add(StudentCourse.CreateSnapshot(
                studentId,
                programId,
                course.CourseId,
                course.CourseName,
                course.FeeSnapshot,
                course.DiscountAllocated,
                course.PayableAmount));
        }

        return student;
    }

    public long CalculateDue(long nonReversedPaidAmount) => TotalPayable - nonReversedPaidAmount;
}
