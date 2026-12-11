namespace StudentFeeDueLedger.Domain.Entities;

public sealed class ProgramCourse
{
    public Guid ProgramId { get; private set; }
    public Guid CourseId { get; private set; }

    public Program Program { get; private set; } = null!;
    public Course Course { get; private set; } = null!;

    private ProgramCourse()
    {
    }

    private ProgramCourse(Guid programId, Guid courseId)
    {
        ProgramId = programId;
        CourseId = courseId;
    }

    public static ProgramCourse Create(Guid programId, Guid courseId) =>
        new(programId, courseId);
}
