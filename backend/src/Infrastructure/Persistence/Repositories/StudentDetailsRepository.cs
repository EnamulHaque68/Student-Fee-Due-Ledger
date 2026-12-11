using Microsoft.EntityFrameworkCore;
using StudentFeeDueLedger.Application.Students;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Repositories;

public sealed class StudentDetailsRepository : IStudentDetailsRepository
{
    private readonly AppDbContext _dbContext;

    public StudentDetailsRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<StudentDetailsDto?> GetByIdAsync(Guid studentId, CancellationToken cancellationToken = default)
    {
        var student = await _dbContext.Students
            .AsNoTracking()
            .Where(s => s.Id == studentId)
            .Select(s => new
            {
                s.Id,
                s.Name,
                s.Mobile,
                BranchId = s.AdmissionBranchId,
                BranchName = s.AdmissionBranch.Name,
                s.ProgramId,
                ProgramName = s.Program.Name,
                s.DiscountPercent,
                s.TotalFee,
                s.TotalDiscount,
                s.TotalPayable,
                s.AdmittedAt,
                Courses = s.Courses
                    .OrderBy(c => c.CourseNameSnapshot)
                    .Select(c => new AdmittedCourseDto(
                        c.CourseId,
                        c.CourseNameSnapshot,
                        c.FeeSnapshot,
                        c.DiscountAllocated,
                        c.PayableAmount))
                    .ToList(),
                Payments = s.Payments
                    .OrderByDescending(p => p.ReceivedAt)
                    .ThenByDescending(p => p.ReceiptNumber)
                    .Select(p => new StudentPaymentItemDto(
                        p.Id,
                        p.BranchId,
                        p.Branch.Code,
                        p.Branch.Name,
                        p.ReceiptNumber,
                        p.Amount,
                        p.ReceivedAt,
                        p.Reversal != null,
                        p.Reversal != null
                            ? new StudentPaymentReversalDto(
                                p.Reversal.Id,
                                p.Reversal.Reason,
                                p.Reversal.ReversedAt)
                            : null))
                    .ToList()
            })
            .SingleOrDefaultAsync(cancellationToken);

        if (student is null)
        {
            return null;
        }

        var totalPaid = student.Payments
            .Where(p => !p.IsReversed)
            .Sum(p => p.Amount);

        return new StudentDetailsDto(
            student.Id,
            student.Name,
            student.Mobile,
            student.BranchId,
            student.BranchName,
            student.ProgramId,
            student.ProgramName,
            student.DiscountPercent,
            student.TotalFee,
            student.TotalDiscount,
            student.TotalPayable,
            totalPaid,
            student.TotalPayable - totalPaid,
            student.AdmittedAt,
            student.Courses,
            student.Payments);
    }
}
