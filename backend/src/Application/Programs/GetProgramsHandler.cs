using Microsoft.Extensions.Logging;
using StudentFeeDueLedger.Application.Common.Interfaces;

namespace StudentFeeDueLedger.Application.Programs;

public interface IGetProgramsHandler
{
    Task<IReadOnlyList<ProgramDto>> HandleAsync(CancellationToken cancellationToken = default);
}

public sealed class GetProgramsHandler : IGetProgramsHandler
{
    private readonly IProgramRepository _programRepository;
    private readonly ICacheService _cacheService;
    private readonly ILogger<GetProgramsHandler> _logger;

    public GetProgramsHandler(
        IProgramRepository programRepository,
        ICacheService cacheService,
        ILogger<GetProgramsHandler> logger)
    {
        _programRepository = programRepository;
        _cacheService = cacheService;
        _logger = logger;
    }

    public async Task<IReadOnlyList<ProgramDto>> HandleAsync(CancellationToken cancellationToken = default)
    {
        var cached = await _cacheService.GetAsync<List<ProgramDto>>(ProgramCacheKeys.AllPrograms, cancellationToken);
        if (cached is not null)
        {
            _logger.LogDebug("Cache HIT for {CacheKey} ({Count} programs).", ProgramCacheKeys.AllPrograms, cached.Count);
            return cached;
        }

        var programs = await _programRepository.GetAllWithCoursesAsync(cancellationToken);
        await _cacheService.SetAsync(
            ProgramCacheKeys.AllPrograms,
            programs.ToList(),
            ProgramCacheKeys.AllProgramsTtl,
            cancellationToken);

        return programs;
    }
}
