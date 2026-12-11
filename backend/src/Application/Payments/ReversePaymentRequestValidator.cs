using FluentValidation;

namespace StudentFeeDueLedger.Application.Payments;

public sealed class ReversePaymentRequestValidator : AbstractValidator<ReversePaymentRequest>
{
    public ReversePaymentRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Reversal reason is required.")
            .Must(r => !string.IsNullOrWhiteSpace(r)).WithMessage("Reversal reason cannot be blank.")
            .Must(r => r.Trim().Length <= 500).WithMessage("Reversal reason must not exceed 500 characters.");
    }
}
