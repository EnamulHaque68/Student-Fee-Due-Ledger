using FluentValidation;

namespace StudentFeeDueLedger.Application.Branches;

public sealed class CreateBranchRequestValidator : AbstractValidator<CreateBranchRequest>
{
    public CreateBranchRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Branch name is required.")
            .Must(name => !string.IsNullOrWhiteSpace(name)).WithMessage("Branch name cannot be blank.")
            .Must(name => name.Trim().Length <= 120).WithMessage("Branch name must not exceed 120 characters.");

        RuleFor(x => x.Code)
            .Must(code =>
            {
                if (string.IsNullOrWhiteSpace(code))
                {
                    return true;
                }

                var trimmed = code.Trim();
                return trimmed.Length == 3 && trimmed.All(char.IsAsciiDigit) && trimmed != "000";
            })
            .WithMessage("Branch code must be a three-digit number between 001 and 999.");
    }
}
