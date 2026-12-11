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
using StudentFeeDueLedger.Application.Collections;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Application.Programs;
using StudentFeeDueLedger.Application.Students;
using StudentFeeDueLedger.Infrastructure.Persistence;

namespace StudentFeeDueLedger.IntegrationTests.Collections;

public sealed class StudentListAndCollectionEndpointTests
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

    private sealed class ControllableClock : IDateTimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = new(2026, 12, 11, 6, 0, 0, TimeSpan.Zero);
        public DateOnly TodayDhakaDate => DateOnly.FromDateTime(UtcNow.ToOffset(TimeSpan.FromHours(6)).DateTime);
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

    private static WebApplicationFactory<Program> CreateFactory(string connectionString, ControllableClock clock)
    {
        return new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Development");
            builder.UseSetting("ConnectionStrings:PostgreSQL", connectionString);
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<ICacheService>();
                services.AddSingleton<ICacheService>(new NoOpCacheService());
                services.RemoveAll<IDateTimeProvider>();
                services.AddSingleton<IDateTimeProvider>(clock);
            });
        });
    }

    [Fact]
    public async Task StudentListAndDailyCollection_VerifySearchDhakaBoundariesAndCrossBranchHistoricalReversals()
    {
        var connectionString = GetTestConnectionString();
        var clock = new ControllableClock
        {
            // Day 1 in Dhaka: 2026-12-09 (17:59:59Z is 2026-12-09 23:59:59 +06:00)
            UtcNow = new DateTimeOffset(2026, 12, 9, 17, 59, 59, TimeSpan.Zero)
        };

        await using var factory = CreateFactory(connectionString, clock);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Database.MigrateAsync();
        }

        using var client = factory.CreateClient();
        var branchIds = new List<Guid>();
        Guid? programId = null;
        var courseIds = new List<Guid>();
        var studentIds = new List<Guid>();

        try
        {
            var branchA = await (await client.PostAsJsonAsync("/branches", new CreateBranchRequest($"DhakaCol-{Guid.NewGuid():N}")))
                .Content.ReadFromJsonAsync<BranchDto>();
            var branchB = await (await client.PostAsJsonAsync("/branches", new CreateBranchRequest($"ChattogramCol-{Guid.NewGuid():N}")))
                .Content.ReadFromJsonAsync<BranchDto>();
            branchIds.Add(branchA!.Id);
            branchIds.Add(branchB!.Id);

            var prog = await (await client.PostAsJsonAsync("/programs", new CreateProgramRequest(
                $"FullProg-{Guid.NewGuid():N}",
                [new CreateProgramCourseItem("Core", 20000)])))
                .Content.ReadFromJsonAsync<ProgramDto>();
            programId = prog!.Id;
            courseIds.AddRange(prog.Courses.Select(c => c.Id));

            var s1 = await (await client.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchA.Id, "Ayesha Siddika", "01711220001", programId.Value, courseIds, 10m)))
                .Content.ReadFromJsonAsync<StudentAdmissionDto>();
            var s2 = await (await client.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchB.Id, "Kamal Hossain", "01811220002", programId.Value, courseIds, 0m)))
                .Content.ReadFromJsonAsync<StudentAdmissionDto>();
            studentIds.Add(s1!.Id);
            studentIds.Add(s2!.Id);

            // Payment 1 at Branch A just before Dhaka midnight of 2026-12-09 (17:59:59Z = 23:59:59 +06:00 on 2026-12-09)
            var p1 = await (await client.PostAsJsonAsync(
                $"/students/{s1.Id}/payments",
                new RecordPaymentRequest(branchA.Id, 8000, clock.UtcNow)))
                .Content.ReadFromJsonAsync<PaymentReceiptDto>();

            // Advance 1 second -> 18:00:00Z = 2026-12-10 00:00:00 +06:00 (next Dhaka business day!)
            clock.UtcNow = new DateTimeOffset(2026, 12, 9, 18, 0, 0, TimeSpan.Zero);
            var p2 = await (await client.PostAsJsonAsync(
                $"/students/{s1.Id}/payments",
                new RecordPaymentRequest(branchB.Id, 5000, clock.UtcNow)))
                .Content.ReadFromJsonAsync<PaymentReceiptDto>();

            // Reverse Payment 1 on Dhaka day 2026-12-10 -> reversal MUST count on 2026-12-10 in ORIGINAL payment's branch (Branch A)!
            var rev1Res = await client.PostAsJsonAsync(
                $"/payments/{p1!.Id}/reversal",
                new ReversePaymentRequest("Day 2 mistake"));
            rev1Res.StatusCode.Should().Be(HttpStatusCode.Created);

            // Verify GET /students search by name and mobile (reversed p1 excluded from TotalPaid!)
            var searchByName = await client.GetFromJsonAsync<List<StudentListItemDto>>("/students?search=Ayesha");
            searchByName.Should().ContainSingle(x => x.Id == s1.Id && x.TotalPayable == 18000 && x.TotalPaid == 5000 && x.Due == 13000);

            var searchByMobile = await client.GetFromJsonAsync<List<StudentListItemDto>>("/students?search=01811220002");
            searchByMobile.Should().ContainSingle(x => x.Id == s2.Id && x.TotalPaid == 0 && x.Due == 20000);

            // Verify Branch A Day 1 (2026-12-09): still shows Gross 8000, Reversal 0, Net 8000 (later reversal never rewrites Day 1!)
            var branchADay1 = await client.GetFromJsonAsync<DailyCollectionReportDto>(
                $"/branches/{branchA.Id}/collections?date=2026-12-09");
            branchADay1!.GrossCollection.Should().Be(8000);
            branchADay1.TotalReversal.Should().Be(0);
            branchADay1.NetCollection.Should().Be(8000);
            branchADay1.Payments.Should().ContainSingle(p => p.ReceiptNumber == p1.ReceiptNumber && p.IsReversed);

            // Verify Branch A Day 2 (2026-12-10): shows Gross 0, Reversal 8000, Net -8000 (attributed to original branch A!)
            var branchADay2 = await client.GetFromJsonAsync<DailyCollectionReportDto>(
                $"/branches/{branchA.Id}/collections?date=2026-12-10");
            branchADay2!.GrossCollection.Should().Be(0);
            branchADay2.TotalReversal.Should().Be(8000);
            branchADay2.NetCollection.Should().Be(-8000);
            branchADay2.Reversals.Should().ContainSingle(r => r.ReceiptNumber == p1.ReceiptNumber && r.Reason == "Day 2 mistake");

            // Verify Branch B Day 2 (2026-12-10): shows p2 (5000) and zero reversals
            var branchBDay2 = await client.GetFromJsonAsync<DailyCollectionReportDto>(
                $"/branches/{branchB.Id}/collections?date=2026-12-10");
            branchBDay2!.GrossCollection.Should().Be(5000);
            branchBDay2.TotalReversal.Should().Be(0);
            branchBDay2.NetCollection.Should().Be(5000);
            branchBDay2.Payments.Should().ContainSingle(p => p.ReceiptNumber == p2!.ReceiptNumber);

            // Invalid date -> 400, unknown branch -> 404
            (await client.GetAsync($"/branches/{branchA.Id}/collections?date=bad-date")).StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await client.GetAsync($"/branches/{Guid.NewGuid()}/collections?date=2026-12-10")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        }
        finally
        {
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

            if (studentIds.Count > 0)
            {
                var paymentIds = await db.Payments.Where(p => studentIds.Contains(p.StudentId)).Select(p => p.Id).ToListAsync();
                if (paymentIds.Count > 0)
                {
                    await db.PaymentReversals.Where(r => paymentIds.Contains(r.PaymentId)).ExecuteDeleteAsync();
                    await db.PaymentIdempotencyRecords.Where(i => paymentIds.Contains(i.PaymentId)).ExecuteDeleteAsync();
                    await db.Payments.Where(p => paymentIds.Contains(p.Id)).ExecuteDeleteAsync();
                }

                await db.StudentCourses.Where(sc => studentIds.Contains(sc.StudentId)).ExecuteDeleteAsync();
                await db.Students.Where(s => studentIds.Contains(s.Id)).ExecuteDeleteAsync();
            }

            if (programId.HasValue)
            {
                await db.ProgramCourses.Where(pc => pc.ProgramId == programId.Value).ExecuteDeleteAsync();
                await db.Programs.Where(p => p.Id == programId.Value).ExecuteDeleteAsync();
            }

            if (courseIds.Count > 0)
            {
                await db.Courses.Where(c => courseIds.Contains(c.Id)).ExecuteDeleteAsync();
            }

            if (branchIds.Count > 0)
            {
                await db.BranchReceiptCounters.Where(c => branchIds.Contains(c.BranchId)).ExecuteDeleteAsync();
                await db.Branches.Where(b => branchIds.Contains(b.Id)).ExecuteDeleteAsync();
            }
        }
    }
}
