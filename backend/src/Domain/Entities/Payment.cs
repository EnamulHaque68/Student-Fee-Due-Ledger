using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Domain.Entities;

public sealed class Payment
{
    public Guid Id { get; private set; }
    public Guid StudentId { get; private set; }
    public Guid BranchId { get; private set; }
    public string ReceiptNumber { get; private set; } = string.Empty;
    public long Amount { get; private set; }
    public DateTimeOffset ReceivedAt { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }

    public Student Student { get; private set; } = null!;
    public Branch Branch { get; private set; } = null!;
    public PaymentReversal? Reversal { get; private set; }

    private Payment()
    {
    }

    private Payment(
        Guid id,
        Guid studentId,
        Guid branchId,
        string receiptNumber,
        long amount,
        DateTimeOffset receivedAt,
        DateTimeOffset createdAt)
    {
        Id = id;
        StudentId = studentId;
        BranchId = branchId;
        ReceiptNumber = receiptNumber;
        Amount = amount;
        ReceivedAt = receivedAt;
        CreatedAt = createdAt;
    }

    public static Payment Create(
        Guid studentId,
        Guid branchId,
        string receiptNumber,
        long amount,
        DateTimeOffset receivedAt,
        DateTimeOffset createdAt,
        Guid? id = null)
    {
        if (amount <= 0)
        {
            throw new ValidationDomainException(
                "Payment amount must be a positive whole-Taka integer.",
                "INVALID_PAYMENT_AMOUNT");
        }

        if (string.IsNullOrWhiteSpace(receiptNumber) ||
            receiptNumber.Length != 10 ||
            !receiptNumber.All(char.IsAsciiDigit))
        {
            throw new BusinessRuleException(
                "Receipt number must be an exact 10-digit numeric string.",
                "INVALID_RECEIPT_NUMBER");
        }

        if (receivedAt > createdAt)
        {
            throw new BusinessRuleException(
                "Payment receivedAt timestamp cannot be in the future.",
                "FUTURE_RECEIVED_AT");
        }

        return new Payment(
            id ?? Guid.NewGuid(),
            studentId,
            branchId,
            receiptNumber,
            amount,
            receivedAt,
            createdAt);
    }
}
