using System.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using StudentFeeDueLedger.Application.Programs;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;
using DomainProgram = StudentFeeDueLedger.Domain.Entities.Program;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Repositories;

public sealed class ProgramRepository : IProgramRepository
{
    private readonly AppDbContext _dbContext;

    public ProgramRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<IReadOnlyList<ProgramDto>> GetAllWithCoursesAsync(CancellationToken cancellationToken = default)
    {
        var programs = await _dbContext.Programs
            .AsNoTracking()
            .Include(p => p.ProgramCourses)
                .ThenInclude(pc => pc.Course)
            .OrderByDescending(p => p.CreatedAt)
            .ThenBy(p => p.Name)
            .ToListAsync(cancellationToken);

        return programs.Select(p => new ProgramDto(
            p.Id,
            p.Name,
            p.CreatedAt,
            p.ProgramCourses
                .Select(pc => pc.Course)
                .OrderBy(c => c.Name)
                .Select(c => new CourseDto(c.Id, c.Name, c.CurrentFee, c.UpdatedAt))
                .ToList()))
            .ToList();
    }

    public async Task<ProgramDto> CreateProgramWithCoursesAsync(
        string programName,
        IReadOnlyList<CreateProgramCourseItem> courses,
        DateTimeOffset timestamp,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = await _dbContext.Database.BeginTransactionAsync(
            IsolationLevel.ReadCommitted,
            cancellationToken);

        var normalizedProgramName = programName.Trim();
        var duplicateExists = await _dbContext.Programs
            .AsNoTracking()
            .AnyAsync(p => p.Name.ToLower() == normalizedProgramName.ToLower(), cancellationToken);

        if (duplicateExists)
        {
            throw new ConflictException(
                $"A program named '{normalizedProgramName}' already exists.",
                "DUPLICATE_PROGRAM_NAME");
        }

        var program = DomainProgram.Create(normalizedProgramName, timestamp);
        var createdCourses = new List<Course>(courses.Count);

        foreach (var item in courses)
        {
            var course = Course.Create(item.Name, item.Fee, timestamp);
            program.AddCourse(course);
            createdCourses.Add(course);
        }

        _dbContext.Programs.Add(program);
        _dbContext.Courses.AddRange(createdCourses);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException pgEx &&
                                           pgEx.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw new ConflictException(
                $"A program named '{normalizedProgramName}' already exists.",
                "DUPLICATE_PROGRAM_NAME");
        }

        return new ProgramDto(
            program.Id,
            program.Name,
            program.CreatedAt,
            createdCourses
                .OrderBy(c => c.Name)
                .Select(c => new CourseDto(c.Id, c.Name, c.CurrentFee, c.UpdatedAt))
                .ToList());
    }

    public async Task<CourseDto> UpdateCourseFeeAsync(
        Guid courseId,
        long newFee,
        DateTimeOffset updatedAt,
        CancellationToken cancellationToken = default)
    {
        var course = await _dbContext.Courses
            .SingleOrDefaultAsync(c => c.Id == courseId, cancellationToken);

        if (course is null)
        {
            throw new EntityNotFoundException("Course", courseId);
        }

        course.UpdateFee(newFee, updatedAt);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return new CourseDto(course.Id, course.Name, course.CurrentFee, course.UpdatedAt);
    }
}
