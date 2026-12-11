namespace StudentFeeDueLedger.Application.Students;

public sealed record AdmittedCourseDto(
    Guid CourseId,
    string CourseName,
    long Fee,
    long Discount,
    long Payable);

public sealed record AdmitStudentRequest(
    Guid BranchId,
    string Name,
    string Mobile,
    Guid ProgramId,
    IReadOnlyList<Guid> CourseIds,
    decimal DiscountPercent = 0m);

public sealed record StudentAdmissionDto(
    Guid Id,
    Guid BranchId,
    string BranchName,
    Guid ProgramId,
    string ProgramName,
    string Name,
    string Mobile,
    decimal DiscountPercent,
    long TotalFee,
    long TotalDiscount,
    long TotalPayable,
    long TotalPaid,
    long Due,
    DateTimeOffset AdmittedAt,
    IReadOnlyList<AdmittedCourseDto> Courses);
