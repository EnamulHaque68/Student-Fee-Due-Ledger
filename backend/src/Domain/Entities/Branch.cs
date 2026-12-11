using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Domain.Entities;

public sealed class Branch
{
    public Guid Id { get; private set; }
    public string Code { get; private set; } = string.Empty;
    public string Name { get; private set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; private set; }

    public BranchReceiptCounter? ReceiptCounter { get; private set; }

    private Branch()
    {
    }

    private Branch(Guid id, string code, string name, DateTimeOffset createdAt)
    {
        Id = id;
        Code = code;
        Name = name;
        CreatedAt = createdAt;
    }

    public static Branch Create(string code, string name, DateTimeOffset createdAt, Guid? id = null)
    {
        var trimmedCode = code?.Trim() ?? string.Empty;
        if (trimmedCode.Length != 3 || !trimmedCode.All(char.IsAsciiDigit) || trimmedCode == "000")
        {
            throw new ValidationDomainException(
                "Branch code must be a three-digit number between 001 and 999.",
                "INVALID_BRANCH_CODE");
        }

        var trimmedName = name?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedName) || trimmedName.Length > 120)
        {
            throw new ValidationDomainException(
                "Branch name is required and must not exceed 120 characters.",
                "INVALID_BRANCH_NAME");
        }

        return new Branch(id ?? Guid.NewGuid(), trimmedCode, trimmedName, createdAt);
    }
}
