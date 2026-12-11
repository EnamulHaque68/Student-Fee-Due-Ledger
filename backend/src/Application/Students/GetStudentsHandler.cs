namespace StudentFeeDueLedger.Application.Students;

public interface IGetStudentsHandler
{
    Task<IReadOnlyList<StudentListItemDto>> HandleAsync(
        string? search = null,
        CancellationToken cancellationToken = default);
}

public sealed class GetStudentsHandler : IGetStudentsHandler
{
    private readonly IStudentListRepository _studentListRepository;

    public GetStudentsHandler(IStudentListRepository studentListRepository)
    {
        _studentListRepository = studentListRepository;
    }

    public Task<IReadOnlyList<StudentListItemDto>> HandleAsync(
        string? search = null,
        CancellationToken cancellationToken = default)
    {
        var normalized = string.IsNullOrWhiteSpace(search) ? null : search.Trim();
        return _studentListRepository.SearchAsync(normalized, cancellationToken);
    }
}
