using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Application.Branches;

public interface IBranchRepository
{
    Task<IReadOnlyList<BranchDto>> GetAllOrderedAsync(CancellationToken cancellationToken = default);
    Task<Branch> CreateWithCounterAsync(string name, string? requestedCode, DateTimeOffset createdAt, CancellationToken cancellationToken = default);
}
