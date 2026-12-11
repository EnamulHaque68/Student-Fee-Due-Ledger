using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Application.Students;

public interface IGetStudentDetailsHandler
{
    Task<StudentDetailsDto> HandleAsync(Guid studentId, CancellationToken cancellationToken = default);
}

public sealed class GetStudentDetailsHandler : IGetStudentDetailsHandler
{
    private readonly IStudentDetailsRepository _studentDetailsRepository;

    public GetStudentDetailsHandler(IStudentDetailsRepository studentDetailsRepository)
    {
        _studentDetailsRepository = studentDetailsRepository;
    }

    public async Task<StudentDetailsDto> HandleAsync(Guid studentId, CancellationToken cancellationToken = default)
    {
        return await _studentDetailsRepository.GetByIdAsync(studentId, cancellationToken)
            ?? throw new EntityNotFoundException("Student", studentId);
    }
}
