using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Application.Students;

public interface IStudentAdmissionRepository
{
    Task<StudentAdmissionDto> AdmitStudentAsync(
        AdmitStudentRequest request,
        DateTimeOffset admittedAt,
        CancellationToken cancellationToken = default);
}
