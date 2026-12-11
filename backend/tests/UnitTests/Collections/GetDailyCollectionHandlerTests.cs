using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using StudentFeeDueLedger.Application.Collections;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.UnitTests.Collections;

public sealed class GetDailyCollectionHandlerTests
{
    private sealed class FakeClock : IDateTimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = new(2026, 12, 11, 2, 0, 0, TimeSpan.Zero); // 2026-12-11 08:00 +06:00
        public DateOnly TodayDhakaDate => new(2026, 12, 11);
    }

    private sealed class FakeCacheService : ICacheService
    {
        public Dictionary<string, object?> Store { get; } = new();

        public Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default) =>
            Task.FromResult(Store.TryGetValue(key, out var val) ? (T?)val : default);

        public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default)
        {
            Store[key] = value;
            return Task.CompletedTask;
        }

        public Task RemoveAsync(string key, CancellationToken cancellationToken = default)
        {
            Store.Remove(key);
            return Task.CompletedTask;
        }
    }

    private sealed class FakeCollectionRepository : ICollectionRepository
    {
        public Guid KnownBranchId { get; set; } = Guid.NewGuid();
        public int QueryCalls { get; private set; }

        public Task<DailyCollectionReportDto?> GetDailyCollectionAsync(
            Guid branchId,
            DateOnly dhakaDate,
            CancellationToken cancellationToken = default)
        {
            QueryCalls++;
            if (branchId != KnownBranchId)
            {
                return Task.FromResult<DailyCollectionReportDto?>(null);
            }

            return Task.FromResult<DailyCollectionReportDto?>(new DailyCollectionReportDto(
                branchId,
                "Dhaka",
                "001",
                dhakaDate.ToString("yyyy-MM-dd"),
                "Asia/Dhaka",
                10000,
                2000,
                8000,
                1,
                1,
                [],
                []));
        }
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("2026/12/11")]
    [InlineData("11-12-2026")]
    [InlineData("2026-02-30")]
    public async Task HandleAsync_InvalidDate_ThrowsValidationDomainException(string? date)
    {
        var repo = new FakeCollectionRepository();
        var handler = new GetDailyCollectionHandler(
            repo,
            new FakeCacheService(),
            new FakeClock(),
            NullLogger<GetDailyCollectionHandler>.Instance);

        var act = () => handler.HandleAsync(repo.KnownBranchId, date);

        await act.Should().ThrowAsync<ValidationDomainException>()
            .Where(e => e.HttpStatusCode == 400 && e.ErrorCode == "INVALID_COLLECTION_DATE");
    }

    [Fact]
    public async Task HandleAsync_ClosedHistoricalDayIsCached_WhileTodayAlwaysQueriesLive()
    {
        var repo = new FakeCollectionRepository();
        var cache = new FakeCacheService();
        var handler = new GetDailyCollectionHandler(
            repo,
            cache,
            new FakeClock(),
            NullLogger<GetDailyCollectionHandler>.Instance);

        // Past closed day (2026-12-10 < 2026-12-11) caches after first hit
        await handler.HandleAsync(repo.KnownBranchId, "2026-12-10");
        await handler.HandleAsync(repo.KnownBranchId, "2026-12-10");
        repo.QueryCalls.Should().Be(1);
        cache.Store.Should().ContainKey(CollectionCacheKeys.DailyCollection(repo.KnownBranchId, new DateOnly(2026, 12, 10)));

        // Current day (2026-12-11) NEVER reads/writes Redis cache
        await handler.HandleAsync(repo.KnownBranchId, "2026-12-11");
        await handler.HandleAsync(repo.KnownBranchId, "2026-12-11");
        repo.QueryCalls.Should().Be(3);
        cache.Store.Should().NotContainKey(CollectionCacheKeys.DailyCollection(repo.KnownBranchId, new DateOnly(2026, 12, 11)));
    }

    [Fact]
    public async Task HandleAsync_UnknownBranch_ThrowsEntityNotFoundException()
    {
        var repo = new FakeCollectionRepository();
        var handler = new GetDailyCollectionHandler(
            repo,
            new FakeCacheService(),
            new FakeClock(),
            NullLogger<GetDailyCollectionHandler>.Instance);

        var act = () => handler.HandleAsync(Guid.NewGuid(), "2026-12-11");

        await act.Should().ThrowAsync<EntityNotFoundException>()
            .Where(e => e.HttpStatusCode == 404);
    }
}
