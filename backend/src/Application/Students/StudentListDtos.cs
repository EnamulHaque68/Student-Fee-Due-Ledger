namespace StudentFeeDueLedger.Application.Students;

public sealed record StudentListItemDto(
    Guid Id,
    string Name,
    string Mobile,
    Guid BranchId,
    string BranchName,
    Guid ProgramId,
    string ProgramName,
    long TotalPayable,
    long TotalPaid,
    long Due,
    DateTimeOffset AdmittedAt);

public interface IStudentListRepository
{
    Task<IReadOnlyList<StudentListItemDto>> SearchAsync(
        string? search,
        CancellationToken cancellationToken = default);
}
