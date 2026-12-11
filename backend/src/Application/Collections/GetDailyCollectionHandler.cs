using System.Globalization;
using Microsoft.Extensions.Logging;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Application.Collections;

public interface IGetDailyCollectionHandler
{
    Task<DailyCollectionReportDto> HandleAsync(
        Guid branchId,
        string? date,
        CancellationToken cancellationToken = default);
}

public sealed class GetDailyCollectionHandler : IGetDailyCollectionHandler
{
    private readonly ICollectionRepository _collectionRepository;
    private readonly ICacheService _cacheService;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly ILogger<GetDailyCollectionHandler> _logger;

    public GetDailyCollectionHandler(
        ICollectionRepository collectionRepository,
        ICacheService cacheService,
        IDateTimeProvider dateTimeProvider,
        ILogger<GetDailyCollectionHandler> logger)
    {
        _collectionRepository = collectionRepository;
        _cacheService = cacheService;
        _dateTimeProvider = dateTimeProvider;
        _logger = logger;
    }

    public async Task<DailyCollectionReportDto> HandleAsync(
        Guid branchId,
        string? date,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(date) ||
            !DateOnly.TryParseExact(
                date.Trim(),
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var dhakaDate))
        {
            throw new ValidationDomainException(
                "Query parameter 'date' is required and must be formatted as YYYY-MM-DD (Asia/Dhaka).",
                "INVALID_COLLECTION_DATE");
        }

        var isClosedHistoricalDay = dhakaDate < _dateTimeProvider.TodayDhakaDate;
        var cacheKey = CollectionCacheKeys.DailyCollection(branchId, dhakaDate);

        if (isClosedHistoricalDay)
        {
            var cached = await _cacheService.GetAsync<DailyCollectionReportDto>(cacheKey, cancellationToken);
            if (cached is not null)
            {
                _logger.LogDebug("Cache HIT for historical daily collection {CacheKey}.", cacheKey);
                return cached;
            }
        }

        var report = await _collectionRepository.GetDailyCollectionAsync(branchId, dhakaDate, cancellationToken)
            ?? throw new EntityNotFoundException("Branch", branchId);

        if (isClosedHistoricalDay)
        {
            await _cacheService.SetAsync(
                cacheKey,
                report,
                CollectionCacheKeys.HistoricalReportTtl,
                cancellationToken);
        }

        return report;
    }
}
