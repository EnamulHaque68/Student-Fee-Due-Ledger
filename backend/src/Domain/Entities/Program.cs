using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Domain.Entities;

public sealed class Program
{
    private readonly List<ProgramCourse> _programCourses = [];

    public Guid Id { get; private set; }
    public string Name { get; private set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; private set; }

    public IReadOnlyCollection<ProgramCourse> ProgramCourses => _programCourses.AsReadOnly();

    private Program()
    {
    }

    private Program(Guid id, string name, DateTimeOffset createdAt)
    {
        Id = id;
        Name = name;
        CreatedAt = createdAt;
    }

    public static Program Create(string name, DateTimeOffset createdAt, Guid? id = null)
    {
        var trimmedName = name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedName) || trimmedName.Length > 150)
        {
            throw new ValidationDomainException(
                "Program name is required and must not exceed 150 characters.",
                "INVALID_PROGRAM_NAME");
        }

        return new Program(id ?? Guid.NewGuid(), trimmedName, createdAt);
    }

    public ProgramCourse AddCourse(Course course)
    {
        ArgumentNullException.ThrowIfNull(course);

        if (_programCourses.Any(pc => pc.CourseId == course.Id))
        {
            throw new ConflictException(
                $"Course '{course.Name}' is already assigned to program '{Name}'.",
                "DUPLICATE_PROGRAM_COURSE");
        }

        var link = ProgramCourse.Create(Id, course.Id);
        _programCourses.Add(link);
        return link;
    }
}
