using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Domain.Entities;

public sealed class BranchReceiptCounter
{
    public const long MaxSequence = 99_999_999L;

    public Guid BranchId { get; private set; }
    public long LastSequence { get; private set; }
    public DateTimeOffset UpdatedAt { get; private set; }

    public Branch Branch { get; private set; } = null!;

    private BranchReceiptCounter()
    {
    }

    private BranchReceiptCounter(Guid branchId, long lastSequence, DateTimeOffset updatedAt)
    {
        BranchId = branchId;
        LastSequence = lastSequence;
        UpdatedAt = updatedAt;
    }

    public static BranchReceiptCounter Initialize(Guid branchId, DateTimeOffset timestamp) =>
        new(branchId, 0L, timestamp);

    public static string FormatReceiptNumber(string branchCode, long sequence)
    {
        if (sequence < 1 || sequence > MaxSequence)
        {
            throw new BusinessRuleException(
                $"Receipt sequence {sequence} exceeds branch 8-digit capacity ({MaxSequence}).",
                "RECEIPT_CAPACITY_EXCEEDED");
        }

        return $"{branchCode}{sequence:D8}";
    }
}
