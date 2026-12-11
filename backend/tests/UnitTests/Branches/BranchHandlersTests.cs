using FluentAssertions;
using FluentValidation;
using Microsoft.Extensions.Logging.Abstractions;
using StudentFeeDueLedger.Application.Branches;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.UnitTests.Branches;

public sealed class BranchHandlersTests
{
    private sealed class FakeClock : IDateTimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = new(2026, 12, 11, 2, 0, 0, TimeSpan.Zero);
        public DateOnly TodayDhakaDate => new(2026, 12, 11);
    }

    private sealed class FakeCacheService : ICacheService
    {
        public Dictionary<string, object?> Store { get; } = new();
        public List<string> RemovedKeys { get; } = [];
        public bool ThrowOnAccess { get; set; }

        public Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default)
        {
            if (ThrowOnAccess) throw new InvalidOperationException("Redis down");
            return Task.FromResult(Store.TryGetValue(key, out var val) ? (T?)val : default);
        }

        public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default)
        {
            if (ThrowOnAccess) throw new InvalidOperationException("Redis down");
            Store[key] = value;
            return Task.CompletedTask;
        }

        public Task RemoveAsync(string key, CancellationToken cancellationToken = default)
        {
            RemovedKeys.Add(key);
            Store.Remove(key);
            return Task.CompletedTask;
        }
    }

    private sealed class InMemoryBranchRepository : IBranchRepository
    {
        public List<Branch> Branches { get; } = [];
        public int GetAllCalls { get; private set; }

        public Task<IReadOnlyList<BranchDto>> GetAllOrderedAsync(CancellationToken cancellationToken = default)
        {
            GetAllCalls++;
            IReadOnlyList<BranchDto> result = Branches
                .OrderBy(b => b.Code, StringComparer.Ordinal)
                .Select(b => new BranchDto(b.Id, b.Code, b.Name, b.CreatedAt))
                .ToList();
            return Task.FromResult(result);
        }

        public Task<Branch> CreateWithCounterAsync(
            string name,
            string? requestedCode,
            DateTimeOffset createdAt,
            CancellationToken cancellationToken = default)
        {
            if (Branches.Any(b => b.Name.Equals(name, StringComparison.OrdinalIgnoreCase)))
            {
                throw new ConflictException($"Branch '{name}' already exists.", "DUPLICATE_BRANCH_NAME");
            }

            var code = requestedCode ?? (Branches.Count + 1).ToString("D3");
            if (Branches.Any(b => b.Code == code))
            {
                throw new ConflictException($"Branch code '{code}' already exists.", "DUPLICATE_BRANCH_CODE");
            }

            var branch = Branch.Create(code, name, createdAt);
            Branches.Add(branch);
            return Task.FromResult(branch);
        }
    }

    [Fact]
    public async Task CreateBranchHandler_ValidRequest_CreatesBranchAndInvalidatesCache()
    {
        var repo = new InMemoryBranchRepository();
        var cache = new FakeCacheService();
        cache.Store[BranchCacheKeys.AllBranches] = new List<BranchDto>();
        var handler = new CreateBranchHandler(
            repo,
            new CreateBranchRequestValidator(),
            cache,
            new FakeClock(),
            NullLogger<CreateBranchHandler>.Instance);

        var created = await handler.HandleAsync(new CreateBranchRequest("Dhaka Main"));

        created.Code.Should().Be("001");
        created.Name.Should().Be("Dhaka Main");
        cache.RemovedKeys.Should().Contain(BranchCacheKeys.AllBranches);
        cache.Store.Should().NotContainKey(BranchCacheKeys.AllBranches);
    }

    [Theory]
    [InlineData("", null)]
    [InlineData("   ", null)]
    [InlineData("Dhaka", "000")]
    [InlineData("Dhaka", "01")]
    [InlineData("Dhaka", "XXX")]
    public async Task CreateBranchHandler_InvalidInput_ThrowsValidationException(string name, string? code)
    {
        var repo = new InMemoryBranchRepository();
        var handler = new CreateBranchHandler(
            repo,
            new CreateBranchRequestValidator(),
            new FakeCacheService(),
            new FakeClock(),
            NullLogger<CreateBranchHandler>.Instance);

        var act = () => handler.HandleAsync(new CreateBranchRequest(name, code));

        await act.Should().ThrowAsync<ValidationException>();
        repo.Branches.Should().BeEmpty();
    }

    [Fact]
    public async Task CreateBranchHandler_DuplicateNameOrCode_ThrowsConflictException()
    {
        var repo = new InMemoryBranchRepository();
        var handler = new CreateBranchHandler(
            repo,
            new CreateBranchRequestValidator(),
            new FakeCacheService(),
            new FakeClock(),
            NullLogger<CreateBranchHandler>.Instance);

        await handler.HandleAsync(new CreateBranchRequest("Chattogram", "005"));

        var dupNameAct = () => handler.HandleAsync(new CreateBranchRequest("chattogram"));
        await dupNameAct.Should().ThrowAsync<ConflictException>();

        var dupCodeAct = () => handler.HandleAsync(new CreateBranchRequest("Sylhet", "005"));
        await dupCodeAct.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task GetBranchesHandler_UsesCacheAndHandlesCacheMiss()
    {
        var repo = new InMemoryBranchRepository();
        var cache = new FakeCacheService();
        repo.Branches.Add(Branch.Create("001", "Dhaka Main", DateTimeOffset.UtcNow));

        var handler = new GetBranchesHandler(repo, cache, NullLogger<GetBranchesHandler>.Instance);

        // First call: cache miss -> hits DB and populates cache
        var first = await handler.HandleAsync();
        first.Should().ContainSingle(b => b.Code == "001");
        repo.GetAllCalls.Should().Be(1);
        cache.Store.Should().ContainKey(BranchCacheKeys.AllBranches);

        // Second call: cache hit -> does not query DB
        var second = await handler.HandleAsync();
        second.Should().ContainSingle(b => b.Code == "001");
        repo.GetAllCalls.Should().Be(1);
    }
}
