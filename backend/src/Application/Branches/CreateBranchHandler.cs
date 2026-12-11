using FluentValidation;
using Microsoft.Extensions.Logging;
using StudentFeeDueLedger.Application.Common.Interfaces;

namespace StudentFeeDueLedger.Application.Branches;

public interface ICreateBranchHandler
{
    Task<BranchDto> HandleAsync(CreateBranchRequest request, CancellationToken cancellationToken = default);
}

public sealed class CreateBranchHandler : ICreateBranchHandler
{
    private readonly IBranchRepository _branchRepository;
    private readonly IValidator<CreateBranchRequest> _validator;
    private readonly ICacheService _cacheService;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly ILogger<CreateBranchHandler> _logger;

    public CreateBranchHandler(
        IBranchRepository branchRepository,
        IValidator<CreateBranchRequest> validator,
        ICacheService cacheService,
        IDateTimeProvider dateTimeProvider,
        ILogger<CreateBranchHandler> logger)
    {
        _branchRepository = branchRepository;
        _validator = validator;
        _cacheService = cacheService;
        _dateTimeProvider = dateTimeProvider;
        _logger = logger;
    }

    public async Task<BranchDto> HandleAsync(CreateBranchRequest request, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var validationResult = await _validator.ValidateAsync(request, cancellationToken);
        if (!validationResult.IsValid)
        {
            throw new ValidationException(validationResult.Errors);
        }

        var branch = await _branchRepository.CreateWithCounterAsync(
            request.Name.Trim(),
            string.IsNullOrWhiteSpace(request.Code) ? null : request.Code.Trim(),
            _dateTimeProvider.UtcNow,
            cancellationToken);

        _logger.LogInformation(
            "Created branch {BranchId} ({BranchCode} - {BranchName}) with initialized receipt counter.",
            branch.Id, branch.Code, branch.Name);

        await _cacheService.RemoveAsync(BranchCacheKeys.AllBranches, cancellationToken);

        return new BranchDto(branch.Id, branch.Code, branch.Name, branch.CreatedAt);
    }
}
