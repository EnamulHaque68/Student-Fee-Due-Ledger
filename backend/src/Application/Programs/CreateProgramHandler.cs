using FluentValidation;
using Microsoft.Extensions.Logging;
using StudentFeeDueLedger.Application.Common.Interfaces;

namespace StudentFeeDueLedger.Application.Programs;

public interface ICreateProgramHandler
{
    Task<ProgramDto> HandleAsync(CreateProgramRequest request, CancellationToken cancellationToken = default);
}

public sealed class CreateProgramHandler : ICreateProgramHandler
{
    private readonly IProgramRepository _programRepository;
    private readonly IValidator<CreateProgramRequest> _validator;
    private readonly ICacheService _cacheService;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly ILogger<CreateProgramHandler> _logger;

    public CreateProgramHandler(
        IProgramRepository programRepository,
        IValidator<CreateProgramRequest> validator,
        ICacheService cacheService,
        IDateTimeProvider dateTimeProvider,
        ILogger<CreateProgramHandler> logger)
    {
        _programRepository = programRepository;
        _validator = validator;
        _cacheService = cacheService;
        _dateTimeProvider = dateTimeProvider;
        _logger = logger;
    }

    public async Task<ProgramDto> HandleAsync(CreateProgramRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var validationResult = await _validator.ValidateAsync(request, cancellationToken);
        if (!validationResult.IsValid)
        {
            throw new ValidationException(validationResult.Errors);
        }

        var fullProgramName = CreateProgramRequestValidator.FormatProgramName(request.Name, request.Batch);
        var normalizedCourses = request.Courses
            .Select(c => new CreateProgramCourseItem(c.Name.Trim(), c.Fee))
            .ToList();

        var created = await _programRepository.CreateProgramWithCoursesAsync(
            fullProgramName,
            normalizedCourses,
            _dateTimeProvider.UtcNow,
            cancellationToken);

        _logger.LogInformation(
            "Created program {ProgramId} ({ProgramName}) with {CourseCount} courses.",
            created.Id, created.Name, created.Courses.Count);

        await _cacheService.RemoveAsync(ProgramCacheKeys.AllPrograms, cancellationToken);

        return created;
    }
}
