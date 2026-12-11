namespace StudentFeeDueLedger.Application.Branches;

public sealed record BranchDto(
    Guid Id,
    string Code,
    string Name,
    DateTimeOffset CreatedAt);

public sealed record CreateBranchRequest(
    string Name,
    string? Code = null);
