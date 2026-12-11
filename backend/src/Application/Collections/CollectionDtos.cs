namespace StudentFeeDueLedger.Application.Collections;

public static class CollectionCacheKeys
{
    public static readonly TimeSpan HistoricalReportTtl = TimeSpan.FromMinutes(60);

    public static string DailyCollection(Guid branchId, DateOnly dhakaDate) =>
        $"ledger:collections:{branchId:D}:{dhakaDate:yyyy-MM-dd}";
}

public sealed record DailyCollectionPaymentDto(
    Guid PaymentId,
    string ReceiptNumber,
    Guid StudentId,
    string StudentName,
    string StudentMobile,
    long Amount,
    DateTimeOffset ReceivedAt,
    bool IsReversed);

public sealed record DailyCollectionReversalDto(
    Guid ReversalId,
    Guid PaymentId,
    string ReceiptNumber,
    Guid StudentId,
    string StudentName,
    long Amount,
    string Reason,
    DateTimeOffset OriginalReceivedAt,
    DateTimeOffset ReversedAt);

public sealed record DailyCollectionReportDto(
    Guid BranchId,
    string BranchName,
    string BranchCode,
    string Date,
    string Timezone,
    long GrossCollection,
    long TotalReversal,
    long NetCollection,
    int PaymentCount,
    int ReversalCount,
    IReadOnlyList<DailyCollectionPaymentDto> Payments,
    IReadOnlyList<DailyCollectionReversalDto> Reversals);

public interface ICollectionRepository
{
    Task<DailyCollectionReportDto?> GetDailyCollectionAsync(
        Guid branchId,
        DateOnly dhakaDate,
        CancellationToken cancellationToken = default);
}
