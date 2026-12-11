using FluentValidation;

namespace StudentFeeDueLedger.Application.Students;

public sealed class AdmitStudentRequestValidator : AbstractValidator<AdmitStudentRequest>
{
    public AdmitStudentRequestValidator()
    {
        RuleFor(x => x.BranchId)
            .NotEmpty().WithMessage("Admission branch is required.");

        RuleFor(x => x.ProgramId)
            .NotEmpty().WithMessage("Program selection is required.");

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Student name is required.")
            .Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Student name cannot be blank.")
            .Must(n => n.Trim().Length <= 150).WithMessage("Student name must not exceed 150 characters.");

        RuleFor(x => x.Mobile)
            .NotEmpty().WithMessage("Mobile number is required.")
            .Must(m => !string.IsNullOrWhiteSpace(m)).WithMessage("Mobile number cannot be blank.")
            .Must(m => m.Trim().Length <= 30).WithMessage("Mobile number must not exceed 30 characters.");

        RuleFor(x => x.CourseIds)
            .NotNull().WithMessage("At least one course must be selected.")
            .Must(ids => ids is { Count: > 0 }).WithMessage("At least one course must be selected.")
            .Must(ids => ids is null || ids.Distinct().Count() == ids.Count)
            .WithMessage("Duplicate courses cannot be selected.");

        RuleForEach(x => x.CourseIds)
            .NotEmpty().WithMessage("Selected course ID cannot be empty.");

        RuleFor(x => x.DiscountPercent)
            .InclusiveBetween(0m, 100m).WithMessage("Discount percentage must be between 0 and 100.")
            .Must(d => decimal.Round(d, 2) == d)
            .WithMessage("Discount percentage may have at most 2 decimal places.");
    }
}
