using FluentValidation;

namespace StudentFeeDueLedger.Application.Payments;

public sealed class RecordPaymentRequestValidator : AbstractValidator<RecordPaymentRequest>
{
    public RecordPaymentRequestValidator()
    {
        RuleFor(x => x.BranchId)
            .NotEmpty().WithMessage("Collecting branch is required.");

        RuleFor(x => x.Amount)
            .GreaterThan(0).WithMessage("Payment amount must be a positive whole-Taka integer.");
    }
}
