using System.Net;
using System.Net.Http.Json;
using System.Text;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using StudentFeeDueLedger.API.Configuration;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Application.Programs;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Services;
using StudentFeeDueLedger.Infrastructure.Persistence;

namespace StudentFeeDueLedger.IntegrationTests.Programs;

public sealed class ProgramsAndCoursesEndpointTests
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
    public async Task ProgramsAndCoursesEndpoints_HandleValidationConflictsFeeUpdatesAndPreserveStudentSnapshots()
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
        Guid? createdProgramId = null;
        var createdCourseIds = new List<Guid>();
        Guid? testBranchId = null;
        Guid? testStudentId = null;

        try
        {
            // Invalid program fee (0) -> 400
            var badFeeResponse = await client.PostAsJsonAsync("/programs", new CreateProgramRequest(
                $"Bad-{Guid.NewGuid():N}",
                [new CreateProgramCourseItem("Frontend", 0)]));
            badFeeResponse.StatusCode.Should().Be(HttpStatusCode.BadRequest);

            // Decimal course fee in JSON -> 400
            var decimalPayload = new StringContent(
                "{\"name\":\"DecimalTest\",\"courses\":[{\"name\":\"Course1\",\"fee\":1200.5}]}",
                Encoding.UTF8,
                "application/json");
            var decimalResponse = await client.PostAsync("/programs", decimalPayload);
            decimalResponse.StatusCode.Should().Be(HttpStatusCode.BadRequest);

            // Valid program with multiple courses -> 201
            var programBaseName = $"WebDev-{Guid.NewGuid():N}";
            var createResponse = await client.PostAsJsonAsync("/programs", new CreateProgramRequest(
                programBaseName,
                [
                    new CreateProgramCourseItem("Frontend", 12000),
                    new CreateProgramCourseItem("Backend", 15000)
                ],
                "Spring 2027"));
            createResponse.StatusCode.Should().Be(HttpStatusCode.Created);

            var created = await createResponse.Content.ReadFromJsonAsync<ProgramDto>();
            created.Should().NotBeNull();
            createdProgramId = created!.Id;
            createdCourseIds.AddRange(created.Courses.Select(c => c.Id));
            created.Name.Should().Be($"{programBaseName} - Spring 2027");
            created.Courses.Should().HaveCount(2);
            spyCache.RemovedKeys.Should().Contain(ProgramCacheKeys.AllPrograms);

            // Duplicate program name -> 409
            var dupResponse = await client.PostAsJsonAsync("/programs", new CreateProgramRequest(
                created.Name.ToUpperInvariant(),
                [new CreateProgramCourseItem("Database", 9000)]));
            dupResponse.StatusCode.Should().Be(HttpStatusCode.Conflict);

            // GET /programs returns created program & courses
            var listResponse = await client.GetAsync("/programs");
            listResponse.StatusCode.Should().Be(HttpStatusCode.OK);
            var list = await listResponse.Content.ReadFromJsonAsync<List<ProgramDto>>();
            list.Should().NotBeNull();
            list!.Should().Contain(p => p.Id == created.Id && p.Courses.Count == 2);

            // Create a branch & admitted student snapshot directly in DB to verify snapshot invariance
            var targetCourse = created.Courses.First(c => c.Name == "Frontend");
            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var now = DateTimeOffset.UtcNow;
                var branch = Branch.Create(Random.Shared.Next(100, 999).ToString(), $"SnapBranch-{Guid.NewGuid():N}", now);
                var counter = BranchReceiptCounter.Initialize(branch.Id, now);
                var student = Student.Admit(
                    branch.Id,
                    created.Id,
                    "Snapshot Guard",
                    "01700009999",
                    [new CourseFeeInput(targetCourse.Id, targetCourse.Name, targetCourse.Fee)],
                    15m,
                    now);

                db.Branches.Add(branch);
                db.BranchReceiptCounters.Add(counter);
                db.Students.Add(student);
                await db.SaveChangesAsync();

                testBranchId = branch.Id;
                testStudentId = student.Id;
            }

            // PATCH /courses/{courseId} with unknown ID -> 404
            var notFoundResponse = await client.PatchAsJsonAsync(
                $"/courses/{Guid.NewGuid()}",
                new UpdateCourseFeeRequest(18000));
            notFoundResponse.StatusCode.Should().Be(HttpStatusCode.NotFound);

            // PATCH /courses/{courseId} valid update -> 200 & cache invalidation
            spyCache.RemovedKeys.Clear();
            var patchResponse = await client.PatchAsJsonAsync(
                $"/courses/{targetCourse.Id}",
                new UpdateCourseFeeRequest(18000));
            patchResponse.StatusCode.Should().Be(HttpStatusCode.OK);
            var patched = await patchResponse.Content.ReadFromJsonAsync<CourseDto>();
            patched!.Fee.Should().Be(18000);
            spyCache.RemovedKeys.Should().Contain(ProgramCacheKeys.AllPrograms);

            // Verify existing student snapshot in PostgreSQL is untouched
            using (var verifyScope = factory.Services.CreateScope())
            {
                var db = verifyScope.ServiceProvider.GetRequiredService<AppDbContext>();
                var studentSnapshot = await db.Students
                    .AsNoTracking()
                    .Include(s => s.Courses)
                    .SingleAsync(s => s.Id == testStudentId!.Value);

                studentSnapshot.TotalFee.Should().Be(12000);
                studentSnapshot.TotalDiscount.Should().Be(1800);
                studentSnapshot.TotalPayable.Should().Be(10200);
                studentSnapshot.Courses.Should().ContainSingle(c => c.FeeSnapshot == 12000 && c.PayableAmount == 10200);
            }
        }
        finally
        {
            using var cleanupScope = factory.Services.CreateScope();
            var db = cleanupScope.ServiceProvider.GetRequiredService<AppDbContext>();
            if (testStudentId.HasValue)
            {
                await db.StudentCourses.Where(sc => sc.StudentId == testStudentId.Value).ExecuteDeleteAsync();
                await db.Students.Where(s => s.Id == testStudentId.Value).ExecuteDeleteAsync();
            }

            if (testBranchId.HasValue)
            {
                await db.BranchReceiptCounters.Where(c => c.BranchId == testBranchId.Value).ExecuteDeleteAsync();
                await db.Branches.Where(b => b.Id == testBranchId.Value).ExecuteDeleteAsync();
            }

            if (createdProgramId.HasValue)
            {
                await db.ProgramCourses.Where(pc => pc.ProgramId == createdProgramId.Value).ExecuteDeleteAsync();
                await db.Programs.Where(p => p.Id == createdProgramId.Value).ExecuteDeleteAsync();
            }

            if (createdCourseIds.Count > 0)
            {
                await db.Courses.Where(c => createdCourseIds.Contains(c.Id)).ExecuteDeleteAsync();
            }
        }
    }
}
