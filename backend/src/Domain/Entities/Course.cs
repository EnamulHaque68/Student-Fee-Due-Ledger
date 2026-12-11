using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Domain.Entities;

public sealed class Course
{
    private readonly List<ProgramCourse> _programCourses = [];

    public Guid Id { get; private set; }
    public string Name { get; private set; } = string.Empty;
    public long CurrentFee { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public IReadOnlyCollection<ProgramCourse> ProgramCourses => _programCourses.AsReadOnly();

    private Course()
    {
    }

    private Course(Guid id, string name, long currentFee, DateTimeOffset createdAt, DateTimeOffset updatedAt)
    {
        Id = id;
        Name = name;
        CurrentFee = currentFee;
        CreatedAt = createdAt;
        UpdatedAt = updatedAt;
    }

    public static Course Create(string name, long currentFee, DateTimeOffset timestamp, Guid? id = null)
    {
        var trimmedName = name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedName) || trimmedName.Length > 150)
        {
            throw new ValidationDomainException(
                "Course name is required and must not exceed 150 characters.",
                "INVALID_COURSE_NAME");
        }

        if (currentFee <= 0)
        {
            throw new ValidationDomainException(
                "Course fee must be a positive whole-Taka integer.",
                "INVALID_COURSE_FEE");
        }

        return new Course(id ?? Guid.NewGuid(), trimmedName, currentFee, timestamp, timestamp);
    }

    /// <summary>
    /// Updates the current catalog fee for future admissions only.
    /// Existing StudentCourse snapshots remain untouched.
    /// </summary>
    public void UpdateFee(long newFee, DateTimeOffset updatedAt)
    {
        if (newFee <= 0)
        {
            throw new ValidationDomainException(
                "Course fee must be a positive whole-Taka integer.",
                "INVALID_COURSE_FEE");
        }

        CurrentFee = newFee;
        UpdatedAt = updatedAt;
    }
}
