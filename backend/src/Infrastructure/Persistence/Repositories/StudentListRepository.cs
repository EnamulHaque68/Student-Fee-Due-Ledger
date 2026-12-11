using Microsoft.EntityFrameworkCore;
using StudentFeeDueLedger.Application.Students;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Repositories;

public sealed class StudentListRepository : IStudentListRepository
{
    private readonly AppDbContext _dbContext;

    public StudentListRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<IReadOnlyList<StudentListItemDto>> SearchAsync(
        string? search,
        CancellationToken cancellationToken = default)
    {
        var query = _dbContext.Students.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var escaped = EscapeLikePattern(search.Trim());
            var pattern = $"%{escaped}%";
            query = query.Where(s =>
                EF.Functions.ILike(s.Name, pattern, "\\") ||
                EF.Functions.ILike(s.Mobile, pattern, "\\"));
        }

        var rows = await query
            .OrderByDescending(s => s.AdmittedAt)
            .ThenBy(s => s.Name)
            .Select(s => new
            {
                s.Id,
                s.Name,
                s.Mobile,
                BranchId = s.AdmissionBranchId,
                BranchName = s.AdmissionBranch.Name,
                s.ProgramId,
                ProgramName = s.Program.Name,
                s.TotalPayable,
                TotalPaid = s.Payments
                    .Where(p => p.Reversal == null)
                    .Sum(p => (long?)p.Amount) ?? 0L,
                s.AdmittedAt
            })
            .ToListAsync(cancellationToken);

        return rows.Select(r => new StudentListItemDto(
            r.Id,
            r.Name,
            r.Mobile,
            r.BranchId,
            r.BranchName,
            r.ProgramId,
            r.ProgramName,
            r.TotalPayable,
            r.TotalPaid,
            r.TotalPayable - r.TotalPaid,
            r.AdmittedAt))
            .ToList();
    }

    private static string EscapeLikePattern(string value) =>
        value
            .Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);
}
