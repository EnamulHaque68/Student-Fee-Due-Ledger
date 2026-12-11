namespace StudentFeeDueLedger.Application.Programs;

public interface IProgramRepository
{
    Task<IReadOnlyList<ProgramDto>> GetAllWithCoursesAsync(CancellationToken cancellationToken = default);

    Task<ProgramDto> CreateProgramWithCoursesAsync(
        string programName,
        IReadOnlyList<CreateProgramCourseItem> courses,
        DateTimeOffset timestamp,
        CancellationToken cancellationToken = default);

    Task<CourseDto> UpdateCourseFeeAsync(
        Guid courseId,
        long newFee,
        DateTimeOffset updatedAt,
        CancellationToken cancellationToken = default);
}
