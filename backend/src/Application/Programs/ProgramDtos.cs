namespace StudentFeeDueLedger.Application.Programs;

public sealed record CourseDto(
    Guid Id,
    string Name,
    long Fee,
    DateTimeOffset UpdatedAt);

public sealed record ProgramDto(
    Guid Id,
    string Name,
    DateTimeOffset CreatedAt,
    IReadOnlyList<CourseDto> Courses);

public sealed record CreateProgramCourseItem(
    string Name,
    long Fee);

public sealed record CreateProgramRequest(
    string Name,
    IReadOnlyList<CreateProgramCourseItem> Courses,
    string? Batch = null);

public sealed record UpdateCourseFeeRequest(
    long Fee);
