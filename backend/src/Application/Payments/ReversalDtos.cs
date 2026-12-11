using System.Text.Json.Serialization;

namespace StudentFeeDueLedger.Application.Payments;

public sealed record ReversePaymentRequest(
    string Reason);

public sealed record PaymentReversalDto(
    Guid Id,
    Guid PaymentId,
    Guid StudentId,
    Guid BranchId,
    string BranchCode,
    string BranchName,
    string ReceiptNumber,
    long Amount,
    string Reason,
    DateTimeOffset ReversedAt,
    long StudentDueAfterReversal,
    [property: JsonIgnore] DateTimeOffset? OriginalReceivedAt = null);
