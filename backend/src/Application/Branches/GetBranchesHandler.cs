using Microsoft.Extensions.Logging;
using StudentFeeDueLedger.Application.Common.Interfaces;

namespace StudentFeeDueLedger.Application.Branches;

public interface IGetBranchesHandler
{
    Task<IReadOnlyList<BranchDto>> HandleAsync(CancellationToken cancellationToken = default);
}

public sealed class GetBranchesHandler : IGetBranchesHandler
{
    private readonly IBranchRepository _branchRepository;
    private readonly ICacheService _cacheService;
    private readonly ILogger<GetBranchesHandler> _logger;

    public GetBranchesHandler(
        IBranchRepository branchRepository,
        ICacheService cacheService,
        ILogger<GetBranchesHandler> logger)
    {
        _branchRepository = branchRepository;
        _cacheService = cacheService;
        _logger = logger;
    }

    public async Task<IReadOnlyList<BranchDto>> HandleAsync(CancellationToken cancellationToken = default)
    {
        var cached = await _cacheService.GetAsync<List<BranchDto>>(BranchCacheKeys.AllBranches, cancellationToken);
        if (cached is not null)
        {
            _logger.LogDebug("Cache HIT for {CacheKey} ({Count} branches).", BranchCacheKeys.AllBranches, cached.Count);
            return cached;
        }

        var branches = await _branchRepository.GetAllOrderedAsync(cancellationToken);
        await _cacheService.SetAsync(
            BranchCacheKeys.AllBranches,
            branches.ToList(),
            BranchCacheKeys.AllBranchesTtl,
            cancellationToken);

        return branches;
    }
}
