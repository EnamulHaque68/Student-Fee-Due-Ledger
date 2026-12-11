using System.Net;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using StudentFeeDueLedger.API.Configuration;
using StudentFeeDueLedger.Application.Branches;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Infrastructure.Persistence;

namespace StudentFeeDueLedger.IntegrationTests.Branches;

public sealed class BranchesEndpointTests
{
    private sealed class SpyCacheService : ICacheService
    {
        public Dictionary<string, object?> Store { get; } = new();
        public List<string> RemovedKeys { get; } = [];

        public Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default) =>
            Task.FromResult(Store.TryGetValue(key, out var val) ? (T?)val : default);

        public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default)
        {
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

    private static string GetTestConnectionString()
    {
        DotEnvLoader.LoadIfPresent(Directory.GetCurrentDirectory());
        var connectionString =
            Environment.GetEnvironmentVariable("TEST_POSTGRES_CONNECTION_STRING")
            ?? Environment.GetEnvironmentVariable("ConnectionStrings__PostgreSQL");

        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException(
                "PostgreSQL integration tests require TEST_POSTGRES_CONNECTION_STRING or ConnectionStrings__PostgreSQL (or .env).");
        }

        return connectionString;
    }

    private static WebApplicationFactory<Program> CreateFactory(string connectionString, SpyCacheService spyCache)
    {
        return new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Development");
            builder.UseSetting("ConnectionStrings:PostgreSQL", connectionString);
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<ICacheService>();
                services.AddSingleton<ICacheService>(spyCache);
            });
        });
    }

    [Fact]
    public async Task PostAndGetBranches_ValidDuplicateAndInvalidRequests_WorkEndToEndWithPostgreSqlAndCacheInvalidation()
    {
        var connectionString = GetTestConnectionString();
        var spyCache = new SpyCacheService();
        await using var factory = CreateFactory(connectionString, spyCache);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Database.MigrateAsync();
        }

        using var client = factory.CreateClient();
        var createdIds = new List<Guid>();

        try
        {
            // Invalid input -> 400
            var invalidResponse = await client.PostAsJsonAsync("/branches", new CreateBranchRequest("   ", "000"));
            invalidResponse.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            var invalidProblem = await invalidResponse.Content.ReadFromJsonAsync<ProblemDetails>();
            invalidProblem.Should().NotBeNull();

            // Valid creation -> 201 + DB persistence + cache invalidation
            var uniqueName = $"Branch-{Guid.NewGuid():N}";
            var createResponse = await client.PostAsJsonAsync("/branches", new CreateBranchRequest(uniqueName));
            createResponse.StatusCode.Should().Be(HttpStatusCode.Created);

            var created = await createResponse.Content.ReadFromJsonAsync<BranchDto>();
            created.Should().NotBeNull();
            created!.Name.Should().Be(uniqueName);
            created.Code.Should().MatchRegex("^[0-9]{3}$");
            createdIds.Add(created.Id);
            spyCache.RemovedKeys.Should().Contain(BranchCacheKeys.AllBranches);

            // Duplicate branch name (case-insensitive) -> 409
            var dupNameResponse = await client.PostAsJsonAsync("/branches", new CreateBranchRequest(uniqueName.ToUpperInvariant()));
            dupNameResponse.StatusCode.Should().Be(HttpStatusCode.Conflict);

            // Duplicate branch code -> 409
            var dupCodeResponse = await client.PostAsJsonAsync("/branches", new CreateBranchRequest($"Other-{Guid.NewGuid():N}", created.Code));
            dupCodeResponse.StatusCode.Should().Be(HttpStatusCode.Conflict);

            // GET /branches -> 200 and includes created branch
            var listResponse = await client.GetAsync("/branches");
            listResponse.StatusCode.Should().Be(HttpStatusCode.OK);
            var list = await listResponse.Content.ReadFromJsonAsync<List<BranchDto>>();
            list.Should().NotBeNull();
            list!.Should().Contain(b => b.Id == created.Id && b.Code == created.Code);

            // Verify BranchReceiptCounter row was initialized in PostgreSQL
            using var verifyScope = factory.Services.CreateScope();
            var verifyDb = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
            var counter = await verifyDb.BranchReceiptCounters
                .AsNoTracking()
                .SingleOrDefaultAsync(c => c.BranchId == created.Id);
            counter.Should().NotBeNull();
            counter!.LastSequence.Should().Be(0);
        }
        finally
        {
            if (createdIds.Count > 0)
            {
                using var cleanupScope = factory.Services.CreateScope();
                var cleanupDb = cleanupScope.ServiceProvider.GetRequiredService<AppDbContext>();
                await cleanupDb.BranchReceiptCounters
                    .Where(c => createdIds.Contains(c.BranchId))
                    .ExecuteDeleteAsync();
                await cleanupDb.Branches
                    .Where(b => createdIds.Contains(b.Id))
                    .ExecuteDeleteAsync();
            }
        }
    }
}
