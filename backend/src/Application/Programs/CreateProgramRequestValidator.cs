using FluentValidation;

namespace StudentFeeDueLedger.Application.Programs;

public sealed class CreateProgramRequestValidator : AbstractValidator<CreateProgramRequest>
{
    public CreateProgramRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Program name is required.")
            .Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Program name cannot be blank.");

        RuleFor(x => x)
            .Must(req =>
            {
                var fullName = FormatProgramName(req.Name, req.Batch);
                return fullName.Length <= 150;
            })
            .WithMessage("Program name (with batch) must not exceed 150 characters.");

        RuleFor(x => x.Courses)
            .NotNull().WithMessage("At least one course is required.")
            .Must(c => c is { Count: > 0 }).WithMessage("At least one course must be added to the program.");

        RuleForEach(x => x.Courses).ChildRules(course =>
        {
            course.RuleFor(c => c.Name)
                .NotEmpty().WithMessage("Course name is required.")
                .Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Course name cannot be blank.")
                .Must(n => n.Trim().Length <= 150).WithMessage("Course name must not exceed 150 characters.");

            course.RuleFor(c => c.Fee)
                .GreaterThan(0).WithMessage("Course fee must be a positive whole-Taka integer.");
        });

        RuleFor(x => x.Courses)
            .Must(courses =>
            {
                if (courses is null)
                {
                    return true;
                }

                var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var c in courses)
                {
                    var normalized = (c.Name ?? string.Empty).Trim();
                    if (!seen.Add(normalized))
                    {
                        return false;
                    }
                }

                return true;
            })
            .WithMessage("Course names within the same program must be unique.");
    }

    public static string FormatProgramName(string? name, string? batch)
    {
        var trimmedName = name?.Trim() ?? string.Empty;
        var trimmedBatch = batch?.Trim() ?? string.Empty;
        if (string.IsNullOrEmpty(trimmedBatch))
        {
            return trimmedName;
        }

        return $"{trimmedName} - {trimmedBatch}";
    }
}

public sealed class UpdateCourseFeeRequestValidator : AbstractValidator<UpdateCourseFeeRequest>
{
    public UpdateCourseFeeRequestValidator()
    {
        RuleFor(x => x.Fee)
            .GreaterThan(0).WithMessage("Course fee must be a positive whole-Taka integer.");
    }
}
