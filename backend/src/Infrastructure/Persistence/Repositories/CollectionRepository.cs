using Microsoft.EntityFrameworkCore;
using StudentFeeDueLedger.Application.Collections;
using StudentFeeDueLedger.Domain.Time;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Repositories;

public sealed class CollectionRepository : ICollectionRepository
{
    private readonly AppDbContext _dbContext;

    public CollectionRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<DailyCollectionReportDto?> GetDailyCollectionAsync(
        Guid branchId,
        DateOnly dhakaDate,
        CancellationToken cancellationToken = default)
    {
        var branch = await _dbContext.Branches
            .AsNoTracking()
            .Where(b => b.Id == branchId)
            .Select(b => new { b.Id, b.Name, b.Code })
            .SingleOrDefaultAsync(cancellationToken);

        if (branch is null)
        {
            return null;
        }

        var (startUtc, endUtc) = DhakaTime.GetDhakaDayRangeUtc(dhakaDate);

        var payments = await _dbContext.Payments
            .AsNoTracking()
            .Where(p => p.BranchId == branchId && p.ReceivedAt >= startUtc && p.ReceivedAt < endUtc)
            .OrderBy(p => p.ReceivedAt)
            .ThenBy(p => p.ReceiptNumber)
            .Select(p => new DailyCollectionPaymentDto(
                p.Id,
                p.ReceiptNumber,
                p.StudentId,
                p.Student.Name,
                p.Student.Mobile,
                p.Amount,
                p.ReceivedAt,
                p.Reversal != null))
            .ToListAsync(cancellationToken);

        // Reversals are always attributed to the ORIGINAL payment's branch (r.Payment.BranchId)
        // on the Asia/Dhaka date of ReversedAt.
        var reversals = await _dbContext.PaymentReversals
            .AsNoTracking()
            .Where(r => r.Payment.BranchId == branchId && r.ReversedAt >= startUtc && r.ReversedAt < endUtc)
            .OrderBy(r => r.ReversedAt)
            .ThenBy(r => r.Payment.ReceiptNumber)
            .Select(r => new DailyCollectionReversalDto(
                r.Id,
                r.PaymentId,
                r.Payment.ReceiptNumber,
                r.Payment.StudentId,
                r.Payment.Student.Name,
                r.Payment.Amount,
                r.Reason,
                r.Payment.ReceivedAt,
                r.ReversedAt))
            .ToListAsync(cancellationToken);

        var grossCollection = payments.Sum(p => p.Amount);
        var totalReversal = reversals.Sum(r => r.Amount);

        return new DailyCollectionReportDto(
            branch.Id,
            branch.Name,
            branch.Code,
            dhakaDate.ToString("yyyy-MM-dd"),
            "Asia/Dhaka",
            grossCollection,
            totalReversal,
            grossCollection - totalReversal,
            payments.Count,
            reversals.Count,
            payments,
            reversals);
    }
}
