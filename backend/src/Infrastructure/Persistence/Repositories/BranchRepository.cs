using System.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using StudentFeeDueLedger.Application.Branches;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Repositories;

public sealed class BranchRepository : IBranchRepository
{
    // Fixed PostgreSQL transaction advisory lock key for serializing branch code allocation across instances.
    private const long BranchCodeAllocationLockKey = 1001L;

    private readonly AppDbContext _dbContext;

    public BranchRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<IReadOnlyList<BranchDto>> GetAllOrderedAsync(CancellationToken cancellationToken = default)
    {
        return await _dbContext.Branches
            .AsNoTracking()
            .OrderBy(b => b.Code)
            .Select(b => new BranchDto(b.Id, b.Code, b.Name, b.CreatedAt))
            .ToListAsync(cancellationToken);
    }

    public async Task<Branch> CreateWithCounterAsync(
        string name,
        string? requestedCode,
        DateTimeOffset createdAt,
        CancellationToken cancellationToken = default)
    {
        await using var transaction = await _dbContext.Database.BeginTransactionAsync(
            IsolationLevel.ReadCommitted,
            cancellationToken);

        await _dbContext.Database.ExecuteSqlRawAsync(
            $"SELECT pg_advisory_xact_lock({BranchCodeAllocationLockKey});",
            cancellationToken);

        var normalizedName = name.Trim();
        var duplicateNameExists = await _dbContext.Branches
            .AsNoTracking()
            .AnyAsync(b => b.Name.ToLower() == normalizedName.ToLower(), cancellationToken);

        if (duplicateNameExists)
        {
            throw new ConflictException(
                $"A branch named '{normalizedName}' already exists.",
                "DUPLICATE_BRANCH_NAME");
        }

        var existingCodes = await _dbContext.Branches
            .AsNoTracking()
            .Select(b => b.Code)
            .ToListAsync(cancellationToken);

        var codeSet = existingCodes.ToHashSet(StringComparer.Ordinal);
        string assignedCode;

        if (!string.IsNullOrWhiteSpace(requestedCode))
        {
            assignedCode = requestedCode.Trim();
            if (codeSet.Contains(assignedCode))
            {
                throw new ConflictException(
                    $"Branch code '{assignedCode}' is already in use.",
                    "DUPLICATE_BRANCH_CODE");
            }
        }
        else
        {
            assignedCode = AllocateNextAvailableCode(codeSet);
        }

        var branch = Branch.Create(assignedCode, normalizedName, createdAt);
        var counter = BranchReceiptCounter.Initialize(branch.Id, createdAt);

        _dbContext.Branches.Add(branch);
        _dbContext.BranchReceiptCounters.Add(counter);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return branch;
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException pgEx &&
                                           pgEx.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            if (pgEx.ConstraintName == "UX_Branches_Code")
            {
                throw new ConflictException(
                    $"Branch code '{assignedCode}' is already in use.",
                    "DUPLICATE_BRANCH_CODE");
            }

            throw new ConflictException(
                $"A branch named '{normalizedName}' already exists.",
                "DUPLICATE_BRANCH_NAME");
        }
    }

    private static string AllocateNextAvailableCode(HashSet<string> usedCodes)
    {
        for (var i = 1; i <= 999; i++)
        {
            var candidate = i.ToString("D3");
            if (!usedCodes.Contains(candidate))
            {
                return candidate;
            }
        }

        throw new BusinessRuleException(
            "Maximum branch capacity (999 branches) has been reached for 3-digit receipt codes.",
            "BRANCH_CAPACITY_EXCEEDED");
    }
}
