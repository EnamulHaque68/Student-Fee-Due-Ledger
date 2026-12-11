namespace StudentFeeDueLedger.Application.Students;

public sealed record StudentPaymentReversalDto(
    Guid Id,
    string Reason,
    DateTimeOffset ReversedAt);

public sealed record StudentPaymentItemDto(
    Guid Id,
    Guid BranchId,
    string BranchCode,
    string BranchName,
    string ReceiptNumber,
    long Amount,
    DateTimeOffset ReceivedAt,
    bool IsReversed,
    StudentPaymentReversalDto? Reversal);

public sealed record StudentDetailsDto(
    Guid Id,
    string Name,
    string Mobile,
    Guid BranchId,
    string BranchName,
    Guid ProgramId,
    string ProgramName,
    decimal DiscountPercent,
    long TotalFee,
    long TotalDiscount,
    long TotalPayable,
    long TotalPaid,
    long Due,
    DateTimeOffset AdmittedAt,
    IReadOnlyList<AdmittedCourseDto> Courses,
    IReadOnlyList<StudentPaymentItemDto> Payments);

public interface IStudentDetailsRepository
{
    Task<StudentDetailsDto?> GetByIdAsync(Guid studentId, CancellationToken cancellationToken = default);
}
