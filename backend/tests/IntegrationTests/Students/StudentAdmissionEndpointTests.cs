using System.Net;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using StudentFeeDueLedger.API.Configuration;
using StudentFeeDueLedger.Application.Branches;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Application.Programs;
using StudentFeeDueLedger.Application.Students;
using StudentFeeDueLedger.Infrastructure.Persistence;

namespace StudentFeeDueLedger.IntegrationTests.Students;

public sealed class StudentAdmissionEndpointTests
{
    private sealed class NoOpCacheService : ICacheService
    {
        public Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default) =>
            Task.FromResult<T?>(default);

        public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default) =>
            Task.CompletedTask;

        public Task RemoveAsync(string key, CancellationToken cancellationToken = default) =>
            Task.CompletedTask;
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

    private static WebApplicationFactory<Program> CreateFactory(string connectionString)
    {
        return new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Development");
            builder.UseSetting("ConnectionStrings:PostgreSQL", connectionString);
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<ICacheService>();
                services.AddSingleton<ICacheService>(new NoOpCacheService());
            });
        });
    }

    [Fact]
    public async Task PostStudents_CoversNormalMultiCourseZeroPayableValidationRollbackAndSnapshotImmutability()
    {
        var connectionString = GetTestConnectionString();
        await using var factory = CreateFactory(connectionString);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Database.MigrateAsync();
        }

        using var client = factory.CreateClient();
        Guid? branchId = null;
        Guid? program1Id = null;
        Guid? program2Id = null;
        var courseIds = new List<Guid>();
        var studentIds = new List<Guid>();

        try
        {
            // Setup branch and two programs via real APIs
            var branchRes = await client.PostAsJsonAsync("/branches", new CreateBranchRequest($"AdmBranch-{Guid.NewGuid():N}"));
            branchRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var branch = await branchRes.Content.ReadFromJsonAsync<BranchDto>();
            branchId = branch!.Id;

            var prog1Res = await client.PostAsJsonAsync("/programs", new CreateProgramRequest(
                $"AdmProg1-{Guid.NewGuid():N}",
                [
                    new CreateProgramCourseItem("CourseA", 1050),
                    new CreateProgramCourseItem("CourseB", 1050),
                    new CreateProgramCourseItem("MidpointCourse", 875)
                ]));
            prog1Res.StatusCode.Should().Be(HttpStatusCode.Created);
            var prog1 = await prog1Res.Content.ReadFromJsonAsync<ProgramDto>();
            program1Id = prog1!.Id;
            courseIds.AddRange(prog1.Courses.Select(c => c.Id));

            var prog2Res = await client.PostAsJsonAsync("/programs", new CreateProgramRequest(
                $"AdmProg2-{Guid.NewGuid():N}",
                [new CreateProgramCourseItem("ForeignCourse", 5000)]));
            prog2Res.StatusCode.Should().Be(HttpStatusCode.Created);
            var prog2 = await prog2Res.Content.ReadFromJsonAsync<ProgramDto>();
            program2Id = prog2!.Id;
            courseIds.AddRange(prog2.Courses.Select(c => c.Id));

            var courseA = prog1.Courses.Single(c => c.Name == "CourseA");
            var courseB = prog1.Courses.Single(c => c.Name == "CourseB");
            var midpointCourse = prog1.Courses.Single(c => c.Name == "MidpointCourse");
            var foreignCourse = prog2.Courses.Single();

            // 1. Multiple courses with exact Largest Remainder allocation (1050 + 1050 at 15% = 315 -> 158 + 157)
            var multiRes = await client.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchId.Value,
                "Multi Course Student",
                "01700001001",
                program1Id.Value,
                [courseA.Id, courseB.Id],
                15m));
            multiRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var multi = await multiRes.Content.ReadFromJsonAsync<StudentAdmissionDto>();
            studentIds.Add(multi!.Id);
            multi.TotalFee.Should().Be(2100);
            multi.TotalDiscount.Should().Be(315);
            multi.TotalPayable.Should().Be(1785);
            multi.Due.Should().Be(1785);
            multi.Courses.Sum(c => c.Discount).Should().Be(315);
            multi.Courses.Sum(c => c.Payable).Should().Be(1785);

            // 2. Midpoint rounding (875 * 10% = 87.5 -> 88)
            var midRes = await client.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchId.Value,
                "Midpoint Student",
                "01700001002",
                program1Id.Value,
                [midpointCourse.Id],
                10m));
            midRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var mid = await midRes.Content.ReadFromJsonAsync<StudentAdmissionDto>();
            studentIds.Add(mid!.Id);
            mid.TotalDiscount.Should().Be(88);
            mid.TotalPayable.Should().Be(787);

            // 3. 100% discount -> zero payable
            var freeRes = await client.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchId.Value,
                "Scholarship Student",
                "01700001003",
                program1Id.Value,
                [courseA.Id],
                100m));
            freeRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var free = await freeRes.Content.ReadFromJsonAsync<StudentAdmissionDto>();
            studentIds.Add(free!.Id);
            free.TotalPayable.Should().Be(0);
            free.Due.Should().Be(0);

            // 4. Invalid course/program combination -> 400 and NO partial student persisted (rollback)
            var badComboRes = await client.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchId.Value,
                "Rollback Guard",
                "01700001004",
                program1Id.Value,
                [courseA.Id, foreignCourse.Id],
                10m));
            badComboRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var leaked = await db.Students.AnyAsync(s => s.Name == "Rollback Guard");
                leaked.Should().BeFalse();
            }

            // 5. Update course fee after admission -> existing student snapshots remain unchanged
            var patchRes = await client.PatchAsJsonAsync($"/courses/{courseA.Id}", new UpdateCourseFeeRequest(9999));
            patchRes.StatusCode.Should().Be(HttpStatusCode.OK);

            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var reloaded = await db.Students
                    .AsNoTracking()
                    .Include(s => s.Courses)
                    .SingleAsync(s => s.Id == multi.Id);

                reloaded.TotalFee.Should().Be(2100);
                reloaded.TotalPayable.Should().Be(1785);
                reloaded.Courses.Should().OnlyContain(c => c.FeeSnapshot == 1050);
            }
        }
        finally
        {
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            if (studentIds.Count > 0)
            {
                await db.StudentCourses.Where(sc => studentIds.Contains(sc.StudentId)).ExecuteDeleteAsync();
                await db.Students.Where(s => studentIds.Contains(s.Id)).ExecuteDeleteAsync();
            }

            var pIds = new[] { program1Id, program2Id }.Where(id => id.HasValue).Select(id => id!.Value).ToList();
            if (pIds.Count > 0)
            {
                await db.ProgramCourses.Where(pc => pIds.Contains(pc.ProgramId)).ExecuteDeleteAsync();
                await db.Programs.Where(p => pIds.Contains(p.Id)).ExecuteDeleteAsync();
            }

            if (courseIds.Count > 0)
            {
                await db.Courses.Where(c => courseIds.Contains(c.Id)).ExecuteDeleteAsync();
            }

            if (branchId.HasValue)
            {
                await db.BranchReceiptCounters.Where(c => c.BranchId == branchId.Value).ExecuteDeleteAsync();
                await db.Branches.Where(b => b.Id == branchId.Value).ExecuteDeleteAsync();
            }
        }
    }
}
