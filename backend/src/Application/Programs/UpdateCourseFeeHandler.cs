using FluentValidation;
using Microsoft.Extensions.Logging;
using StudentFeeDueLedger.Application.Common.Interfaces;

namespace StudentFeeDueLedger.Application.Programs;

public interface IUpdateCourseFeeHandler
{
    Task<CourseDto> HandleAsync(Guid courseId, UpdateCourseFeeRequest request, CancellationToken cancellationToken = default);
}

public sealed class UpdateCourseFeeHandler : IUpdateCourseFeeHandler
{
    private readonly IProgramRepository _programRepository;
    private readonly IValidator<UpdateCourseFeeRequest> _validator;
    private readonly ICacheService _cacheService;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly ILogger<UpdateCourseFeeHandler> _logger;

    public UpdateCourseFeeHandler(
        IProgramRepository programRepository,
        IValidator<UpdateCourseFeeRequest> validator,
        ICacheService cacheService,
        IDateTimeProvider dateTimeProvider,
        ILogger<UpdateCourseFeeHandler> logger)
    {
        _programRepository = programRepository;
        _validator = validator;
        _cacheService = cacheService;
        _dateTimeProvider = dateTimeProvider;
        _logger = logger;
    }

    public async Task<CourseDto> HandleAsync(
        Guid courseId,
        UpdateCourseFeeRequest request,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var validationResult = await _validator.ValidateAsync(request, cancellationToken);
        if (!validationResult.IsValid)
        {
            throw new ValidationException(validationResult.Errors);
        }

        var updated = await _programRepository.UpdateCourseFeeAsync(
            courseId,
            request.Fee,
            _dateTimeProvider.UtcNow,
            cancellationToken);

        _logger.LogInformation(
            "Updated current fee of course {CourseId} ({CourseName}) to {NewFee} BDT (historical student snapshots unaffected).",
            updated.Id, updated.Name, updated.Fee);

        await _cacheService.RemoveAsync(ProgramCacheKeys.AllPrograms, cancellationToken);

        return updated;
    }
}
