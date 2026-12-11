using System.Data;
using Microsoft.EntityFrameworkCore;
using StudentFeeDueLedger.Application.Students;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;
using StudentFeeDueLedger.Domain.Services;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Repositories;

public sealed class StudentAdmissionRepository : IStudentAdmissionRepository
{
    private readonly AppDbContext _dbContext;

    public StudentAdmissionRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<StudentAdmissionDto> AdmitStudentAsync(
        AdmitStudentRequest request,
        DateTimeOffset admittedAt,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = await _dbContext.Database.BeginTransactionAsync(
            IsolationLevel.ReadCommitted,
            cancellationToken);

        var branch = await _dbContext.Branches
            .AsNoTracking()
            .Where(b => b.Id == request.BranchId)
            .Select(b => new { b.Id, b.Name })
            .SingleOrDefaultAsync(cancellationToken)
            ?? throw new EntityNotFoundException("Branch", request.BranchId);

        var program = await _dbContext.Programs
            .AsNoTracking()
            .Where(p => p.Id == request.ProgramId)
            .Select(p => new { p.Id, p.Name })
            .SingleOrDefaultAsync(cancellationToken)
            ?? throw new EntityNotFoundException("Program", request.ProgramId);

        var requestedCourseIds = request.CourseIds.ToHashSet();

        // Read authoritative current course fees directly from PostgreSQL (never from cache).
        var programCourses = await _dbContext.ProgramCourses
            .AsNoTracking()
            .Where(pc => pc.ProgramId == request.ProgramId && requestedCourseIds.Contains(pc.CourseId))
            .Select(pc => new CourseFeeInput(pc.Course.Id, pc.Course.Name, pc.Course.CurrentFee))
            .ToListAsync(cancellationToken);

        if (programCourses.Count != requestedCourseIds.Count)
        {
            var validIds = programCourses.Select(c => c.CourseId).ToHashSet();
            var invalidIds = requestedCourseIds.Where(id => !validIds.Contains(id));
            throw new ValidationDomainException(
                $"One or more selected courses do not belong to program '{program.Name}': {string.Join(", ", invalidIds)}.",
                "INVALID_COURSE_PROGRAM_COMBINATION");
        }

        var student = Student.Admit(
            branch.Id,
            program.Id,
            request.Name,
            request.Mobile,
            programCourses,
            request.DiscountPercent,
            admittedAt);

        _dbContext.Students.Add(student);
        await _dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var coursesDto = student.Courses
            .OrderBy(c => c.CourseNameSnapshot, StringComparer.OrdinalIgnoreCase)
            .Select(c => new AdmittedCourseDto(
                c.CourseId,
                c.CourseNameSnapshot,
                c.FeeSnapshot,
                c.DiscountAllocated,
                c.PayableAmount))
            .ToList();

        return new StudentAdmissionDto(
            student.Id,
            branch.Id,
            branch.Name,
            program.Id,
            program.Name,
            student.Name,
            student.Mobile,
            student.DiscountPercent,
            student.TotalFee,
            student.TotalDiscount,
            student.TotalPayable,
            0L,
            student.TotalPayable,
            student.AdmittedAt,
            coursesDto);
    }
}
