namespace StudentFeeDueLedger.Application.Payments;

public sealed record RecordPaymentRequest(
    Guid BranchId,
    long Amount,
    DateTimeOffset? ReceivedAt = null);

public sealed record PaymentReceiptDto(
    Guid Id,
    Guid StudentId,
    string StudentName,
    Guid BranchId,
    string BranchCode,
    string BranchName,
    string ReceiptNumber,
    long Amount,
    DateTimeOffset ReceivedAt,
    string ReceivedAtDhakaDate,
    long TotalPayable,
    long TotalPaid,
    long DueAfterPayment,
    string InstituteName = "Onnorokom Projukti");
