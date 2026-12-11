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
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Application.Programs;
using StudentFeeDueLedger.Application.Students;
using StudentFeeDueLedger.Infrastructure.Persistence;

namespace StudentFeeDueLedger.IntegrationTests.Payments;

public sealed class ReversalEndpointAndConcurrencyTests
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
    public async Task ReversalLifecycle_RestoresDuePreservesOriginalPaymentAndRetiresReceiptWithoutGaps()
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
        Guid? programId = null;
        var courseIds = new List<Guid>();
        Guid? studentId = null;

        try
        {
            var branch = await (await client.PostAsJsonAsync("/branches", new CreateBranchRequest($"RevBranch-{Guid.NewGuid():N}")))
                .Content.ReadFromJsonAsync<BranchDto>();
            branchId = branch!.Id;

            var prog = await (await client.PostAsJsonAsync("/programs", new CreateProgramRequest(
                $"RevProg-{Guid.NewGuid():N}",
                [new CreateProgramCourseItem("Audit", 15000)])))
                .Content.ReadFromJsonAsync<ProgramDto>();
            programId = prog!.Id;
            courseIds.AddRange(prog.Courses.Select(c => c.Id));

            var student = await (await client.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchId.Value, "Audit Student", "01755000111", programId.Value, courseIds, 0m)))
                .Content.ReadFromJsonAsync<StudentAdmissionDto>();
            studentId = student!.Id;

            var payment = await (await client.PostAsJsonAsync(
                $"/students/{studentId}/payments",
                new RecordPaymentRequest(branchId.Value, 5000)))
                .Content.ReadFromJsonAsync<PaymentReceiptDto>();

            // 1. Missing payment -> 404
            var missingRes = await client.PostAsJsonAsync(
                $"/payments/{Guid.NewGuid()}/reversal",
                new ReversePaymentRequest("Not found"));
            missingRes.StatusCode.Should().Be(HttpStatusCode.NotFound);

            // 2. Empty reason -> 400 and no reversal persisted
            var emptyReasonRes = await client.PostAsJsonAsync(
                $"/payments/{payment!.Id}/reversal",
                new ReversePaymentRequest("   "));
            emptyReasonRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

            // 3. Valid reversal -> 201, due restored to 15000, counter remains 1 (no receipt issued for reversal)
            var revRes = await client.PostAsJsonAsync(
                $"/payments/{payment.Id}/reversal",
                new ReversePaymentRequest("Incorrect payment amount"));
            revRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var rev = await revRes.Content.ReadFromJsonAsync<PaymentReversalDto>();
            rev!.ReceiptNumber.Should().Be(payment.ReceiptNumber);
            rev.Amount.Should().Be(5000);
            rev.BranchId.Should().Be(branchId.Value);
            rev.StudentDueAfterReversal.Should().Be(15000);

            // 4. Duplicate reversal -> 409 Conflict
            var dupRevRes = await client.PostAsJsonAsync(
                $"/payments/{payment.Id}/reversal",
                new ReversePaymentRequest("Second attempt"));
            dupRevRes.StatusCode.Should().Be(HttpStatusCode.Conflict);

            // 5. Subsequent payment gets #2 (never reuses retired receipt #1)
            var nextPayment = await (await client.PostAsJsonAsync(
                $"/students/{studentId}/payments",
                new RecordPaymentRequest(branchId.Value, 5000)))
                .Content.ReadFromJsonAsync<PaymentReceiptDto>();
            nextPayment!.ReceiptNumber.Should().Be($"{branch.Code}0000002");

            // 6. Verify original payment record is completely immutable in DB and student ledger shows audit
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var persistedPayment = await db.Payments.AsNoTracking().SingleAsync(p => p.Id == payment.Id);
            persistedPayment.Amount.Should().Be(5000);
            persistedPayment.ReceiptNumber.Should().Be(payment.ReceiptNumber);
            persistedPayment.BranchId.Should().Be(branchId.Value);

            var details = await client.GetFromJsonAsync<StudentDetailsDto>($"/students/{studentId}");
            details!.TotalPaid.Should().Be(5000);
            details.Due.Should().Be(10000);
            details.Payments.Single(p => p.Id == payment.Id).IsReversed.Should().BeTrue();
            details.Payments.Single(p => p.Id == payment.Id).Reversal!.Reason.Should().Be("Incorrect payment amount");
        }
        finally
        {
            await CleanupAsync(factory, studentId is null ? [] : [studentId.Value], branchId, programId, courseIds);
        }
    }

    [Fact]
    public async Task ConcurrentSimultaneousReversalsAndMixedPaymentReversal_AcrossTwoInstances_AreSerializedAndSafe()
    {
        var connectionString = GetTestConnectionString();
        await using var instanceA = CreateFactory(connectionString);
        await using var instanceB = CreateFactory(connectionString);

        using (var scope = instanceA.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Database.MigrateAsync();
        }

        using var clientA = instanceA.CreateClient();
        using var clientB = instanceB.CreateClient();

        Guid? branchId = null;
        Guid? programId = null;
        var courseIds = new List<Guid>();
        Guid? studentId = null;

        try
        {
            var branch = await (await clientA.PostAsJsonAsync("/branches", new CreateBranchRequest($"RevConcBranch-{Guid.NewGuid():N}")))
                .Content.ReadFromJsonAsync<BranchDto>();
            branchId = branch!.Id;

            var prog = await (await clientA.PostAsJsonAsync("/programs", new CreateProgramRequest(
                $"RevConcProg-{Guid.NewGuid():N}",
                [new CreateProgramCourseItem("Concurrency", 10000)])))
                .Content.ReadFromJsonAsync<ProgramDto>();
            programId = prog!.Id;
            courseIds.AddRange(prog.Courses.Select(c => c.Id));

            var student = await (await clientA.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchId.Value, "Race Student", "01788000001", programId.Value, courseIds, 0m)))
                .Content.ReadFromJsonAsync<StudentAdmissionDto>();
            studentId = student!.Id;

            // Pay full 10,000 BDT so due == 0
            var initialPay = await (await clientA.PostAsJsonAsync(
                $"/students/{studentId}/payments",
                new RecordPaymentRequest(branchId.Value, 10000)))
                .Content.ReadFromJsonAsync<PaymentReceiptDto>();

            // Fire 10 simultaneous reversals across Instance A and Instance B + 3 concurrent 10,000 payments
            var reversalTasks = Enumerable.Range(0, 10).Select(i =>
            {
                var client = (i % 2 == 0) ? clientA : clientB;
                return client.PostAsJsonAsync(
                    $"/payments/{initialPay!.Id}/reversal",
                    new ReversePaymentRequest($"Concurrent attempt {i}"));
            }).ToList();

            var paymentTasks = Enumerable.Range(0, 3).Select(i =>
            {
                var client = (i % 2 == 0) ? clientB : clientA;
                return client.PostAsJsonAsync(
                    $"/students/{studentId}/payments",
                    new RecordPaymentRequest(branchId.Value, 10000));
            }).ToList();

            await Task.WhenAll(reversalTasks.Cast<Task>().Concat(paymentTasks));

            var revResults = await Task.WhenAll(reversalTasks);
            revResults.Count(r => r.StatusCode == HttpStatusCode.Created).Should().Be(1);
            revResults.Count(r => r.StatusCode == HttpStatusCode.Conflict).Should().Be(9);

            // Regardless of interleaving order, at most 1 of the 10,000-BDT payments can succeed (after reversal restores due) and never overpay
            var payResults = await Task.WhenAll(paymentTasks);
            var succeededPayments = payResults.Count(r => r.StatusCode == HttpStatusCode.Created);
            succeededPayments.Should().BeLessOrEqualTo(1);
            payResults.Count(r => r.StatusCode == HttpStatusCode.UnprocessableEntity).Should().Be(3 - succeededPayments);

            var finalDetails = await clientA.GetFromJsonAsync<StudentDetailsDto>($"/students/{studentId}");
            finalDetails!.Due.Should().Be(10000 - (succeededPayments * 10000L));
            finalDetails.Due.Should().BeGreaterOrEqualTo(0);
        }
        finally
        {
            await CleanupAsync(instanceA, studentId is null ? [] : [studentId.Value], branchId, programId, courseIds);
        }
    }

    private static async Task CleanupAsync(
        WebApplicationFactory<Program> factory,
        IReadOnlyCollection<Guid> studentIds,
        Guid? branchId,
        Guid? programId,
        IReadOnlyCollection<Guid> courseIds)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        if (studentIds.Count > 0)
        {
            var paymentIds = await db.Payments
                .Where(p => studentIds.Contains(p.StudentId))
                .Select(p => p.Id)
                .ToListAsync();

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

        if (branchId.HasValue)
        {
            await db.BranchReceiptCounters.Where(c => c.BranchId == branchId.Value).ExecuteDeleteAsync();
            await db.Branches.Where(b => b.Id == branchId.Value).ExecuteDeleteAsync();
        }
    }
}
