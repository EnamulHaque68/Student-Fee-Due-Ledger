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
using StudentFeeDueLedger.Application.Branches;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Application.Programs;
using StudentFeeDueLedger.Application.Students;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Infrastructure.Persistence;

namespace StudentFeeDueLedger.IntegrationTests.Payments;

public sealed class PaymentsEndpointAndConcurrencyTests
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
    public async Task PaymentsLifecycle_CoversNormalExactOverpaymentZeroDueFutureTimestampIdempotencyAndNoReceiptGaps()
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
            var branchRes = await client.PostAsJsonAsync("/branches", new CreateBranchRequest($"PayBranch-{Guid.NewGuid():N}"));
            branchRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var branch = await branchRes.Content.ReadFromJsonAsync<BranchDto>();
            branchId = branch!.Id;

            var progRes = await client.PostAsJsonAsync("/programs", new CreateProgramRequest(
                $"PayProg-{Guid.NewGuid():N}",
                [new CreateProgramCourseItem("Fullstack", 15000)]));
            progRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var prog = await progRes.Content.ReadFromJsonAsync<ProgramDto>();
            programId = prog!.Id;
            courseIds.AddRange(prog.Courses.Select(c => c.Id));

            var admRes = await client.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchId.Value,
                "MD Enamul Haque",
                "01711000222",
                programId.Value,
                courseIds,
                0m));
            admRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var student = await admRes.Content.ReadFromJsonAsync<StudentAdmissionDto>();
            studentId = student!.Id;

            // 1. Invalid amount (0 and decimal) -> 400
            var zeroAmountRes = await client.PostAsJsonAsync(
                $"/students/{studentId}/payments",
                new RecordPaymentRequest(branchId.Value, 0));
            zeroAmountRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

            var decimalAmountRes = await client.PostAsync(
                $"/students/{studentId}/payments",
                new StringContent($"{{\"branchId\":\"{branchId}\",\"amount\":100.5}}", Encoding.UTF8, "application/json"));
            decimalAmountRes.StatusCode.Should().Be(HttpStatusCode.BadRequest);

            // 2. Future receivedAt -> 422
            var futureRes = await client.PostAsJsonAsync(
                $"/students/{studentId}/payments",
                new RecordPaymentRequest(branchId.Value, 1000, DateTimeOffset.UtcNow.AddHours(1)));
            futureRes.StatusCode.Should().Be(HttpStatusCode.UnprocessableEntity);

            // Counter must remain at 0 after failed 400 and 422 attempts
            using (var checkScope1 = factory.Services.CreateScope())
            {
                var db1 = checkScope1.ServiceProvider.GetRequiredService<AppDbContext>();
                var counterAfterFailures = await db1.BranchReceiptCounters.SingleAsync(c => c.BranchId == branchId.Value);
                counterAfterFailures.LastSequence.Should().Be(0);
            }

            // 3. Normal payment with Idempotency-Key -> 201 and 001...0000001 format
            var idempKey = $"key-{Guid.NewGuid():N}";
            using var req1 = new HttpRequestMessage(HttpMethod.Post, $"/students/{studentId}/payments")
            {
                Content = JsonContent.Create(new RecordPaymentRequest(branchId.Value, 10000))
            };
            req1.Headers.Add("Idempotency-Key", idempKey);
            var pay1Res = await client.SendAsync(req1);
            pay1Res.StatusCode.Should().Be(HttpStatusCode.Created);
            var pay1 = await pay1Res.Content.ReadFromJsonAsync<PaymentReceiptDto>();
            pay1!.ReceiptNumber.Should().Be($"{branch.Code}0000001");
            pay1.DueAfterPayment.Should().Be(5000);

            // 4. Duplicate retry with same Idempotency-Key returns same receipt without double charging
            using var reqRetry = new HttpRequestMessage(HttpMethod.Post, $"/students/{studentId}/payments")
            {
                Content = JsonContent.Create(new RecordPaymentRequest(branchId.Value, 10000))
            };
            reqRetry.Headers.Add("Idempotency-Key", idempKey);
            var retryRes = await client.SendAsync(reqRetry);
            retryRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var retryPay = await retryRes.Content.ReadFromJsonAsync<PaymentReceiptDto>();
            retryPay!.Id.Should().Be(pay1.Id);
            retryPay.ReceiptNumber.Should().Be(pay1.ReceiptNumber);

            // 5. Overpayment (6000 > 5000 due) -> 422 and counter NOT incremented
            var overRes = await client.PostAsJsonAsync(
                $"/students/{studentId}/payments",
                new RecordPaymentRequest(branchId.Value, 6000));
            overRes.StatusCode.Should().Be(HttpStatusCode.UnprocessableEntity);

            using (var checkScope2 = factory.Services.CreateScope())
            {
                var db2 = checkScope2.ServiceProvider.GetRequiredService<AppDbContext>();
                var counterAfterOverpay = await db2.BranchReceiptCounters.SingleAsync(c => c.BranchId == branchId.Value);
                counterAfterOverpay.LastSequence.Should().Be(1);
            }

            // 6. Exact remaining due payment with explicit past receivedAt -> 201 and gapless #2
            var pastReceivedAt = DateTimeOffset.UtcNow.AddMinutes(-30);
            var exactRes = await client.PostAsJsonAsync(
                $"/students/{studentId}/payments",
                new RecordPaymentRequest(branchId.Value, 5000, pastReceivedAt));
            exactRes.StatusCode.Should().Be(HttpStatusCode.Created);
            var pay2 = await exactRes.Content.ReadFromJsonAsync<PaymentReceiptDto>();
            pay2!.ReceiptNumber.Should().Be($"{branch.Code}0000002");
            pay2.DueAfterPayment.Should().Be(0);

            // 7. Payment when due == 0 -> 422
            var zeroDueRes = await client.PostAsJsonAsync(
                $"/students/{studentId}/payments",
                new RecordPaymentRequest(branchId.Value, 100));
            zeroDueRes.StatusCode.Should().Be(HttpStatusCode.UnprocessableEntity);

            // 8. Verify GET /students/{studentId} reflects exact ledger & zero gaps
            var detailsRes = await client.GetAsync($"/students/{studentId}");
            detailsRes.StatusCode.Should().Be(HttpStatusCode.OK);
            var details = await detailsRes.Content.ReadFromJsonAsync<StudentDetailsDto>();
            details!.TotalPaid.Should().Be(15000);
            details.Due.Should().Be(0);
            details.Payments.Select(p => p.ReceiptNumber).Should().BeEquivalentTo([$"{branch.Code}0000001", $"{branch.Code}0000002"]);
        }
        finally
        {
            await CleanupAsync(factory, studentId is null ? [] : [studentId.Value], branchId, programId, courseIds);
        }
    }

    [Fact]
    public async Task ConcurrentPaymentsAcrossTwoIndependentInstances_PreventOverpaymentAndProduceGaplessReceipts()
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
        var studentIds = new List<Guid>();

        try
        {
            var branchRes = await clientA.PostAsJsonAsync("/branches", new CreateBranchRequest($"ConcBranch-{Guid.NewGuid():N}"));
            var branch = await branchRes.Content.ReadFromJsonAsync<BranchDto>();
            branchId = branch!.Id;

            var progRes = await clientA.PostAsJsonAsync("/programs", new CreateProgramRequest(
                $"ConcProg-{Guid.NewGuid():N}",
                [new CreateProgramCourseItem("Concurrency", 5000)]));
            var prog = await progRes.Content.ReadFromJsonAsync<ProgramDto>();
            programId = prog!.Id;
            courseIds.AddRange(prog.Courses.Select(c => c.Id));

            // Student 1: 5000 due, 20 concurrent 1000-BDT payments across Instance A and Instance B -> exactly 5 succeed, 15 return 422
            var s1Res = await clientA.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchId.Value, "Hot Student", "01799000001", programId.Value, courseIds, 0m));
            var s1 = await s1Res.Content.ReadFromJsonAsync<StudentAdmissionDto>();
            studentIds.Add(s1!.Id);

            // Student 2: 5000 due, 5 concurrent 1000-BDT payments on same branch to test branch counter contention
            var s2Res = await clientB.PostAsJsonAsync("/students", new AdmitStudentRequest(
                branchId.Value, "Second Student", "01799000002", programId.Value, courseIds, 0m));
            var s2 = await s2Res.Content.ReadFromJsonAsync<StudentAdmissionDto>();
            studentIds.Add(s2!.Id);

            var tasks = new List<Task<HttpResponseMessage>>();
            for (var i = 0; i < 20; i++)
            {
                var client = (i % 2 == 0) ? clientA : clientB;
                tasks.Add(client.PostAsJsonAsync(
                    $"/students/{s1.Id}/payments",
                    new RecordPaymentRequest(branchId.Value, 1000)));
            }

            for (var i = 0; i < 5; i++)
            {
                var client = (i % 2 == 0) ? clientB : clientA;
                tasks.Add(client.PostAsJsonAsync(
                    $"/students/{s2.Id}/payments",
                    new RecordPaymentRequest(branchId.Value, 1000)));
            }

            var responses = await Task.WhenAll(tasks);

            var s1Responses = responses.Take(20).ToList();
            s1Responses.Count(r => r.StatusCode == HttpStatusCode.Created).Should().Be(5);
            s1Responses.Count(r => r.StatusCode == HttpStatusCode.UnprocessableEntity).Should().Be(15);

            var s2Responses = responses.Skip(20).ToList();
            s2Responses.Count(r => r.StatusCode == HttpStatusCode.Created).Should().Be(5);

            // Verify all 10 committed receipts are strictly sequential 0000001..0000010 with zero gaps/duplicates
            var receipts = new List<string>();
            foreach (var r in responses.Where(r => r.StatusCode == HttpStatusCode.Created))
            {
                var dto = await r.Content.ReadFromJsonAsync<PaymentReceiptDto>();
                receipts.Add(dto!.ReceiptNumber);
            }

            receipts.Should().HaveCount(10);
            receipts.Should().OnlyHaveUniqueItems();
            var expectedReceipts = Enumerable.Range(1, 10).Select(n => $"{branch.Code}{n:D7}").ToList();
            receipts.Should().BeEquivalentTo(expectedReceipts);

            // Verify final due in DB is exactly 0 for both students
            var s1Details = await clientA.GetFromJsonAsync<StudentDetailsDto>($"/students/{s1.Id}");
            var s2Details = await clientB.GetFromJsonAsync<StudentDetailsDto>($"/students/{s2.Id}");
            s1Details!.Due.Should().Be(0);
            s1Details.TotalPaid.Should().Be(5000);
            s2Details!.Due.Should().Be(0);
            s2Details.TotalPaid.Should().Be(5000);
        }
        finally
        {
            await CleanupAsync(instanceA, studentIds, branchId, programId, courseIds);
        }
    }

    [Fact]
    public async Task ConcurrentPaymentsAcrossTenDifferentStudents_SerializeBranchCountersWithoutGapsOrDeadlocks()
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
        var studentIds = new List<Guid>();

        try
        {
            var branchRes = await clientA.PostAsJsonAsync("/branches", new CreateBranchRequest($"MultiStu-{Guid.NewGuid():N}"));
            var branch = await branchRes.Content.ReadFromJsonAsync<BranchDto>();
            branchId = branch!.Id;

            var progRes = await clientA.PostAsJsonAsync("/programs", new CreateProgramRequest(
                $"MultiProg-{Guid.NewGuid():N}",
                [new CreateProgramCourseItem("Track", 3000)]));
            var prog = await progRes.Content.ReadFromJsonAsync<ProgramDto>();
            programId = prog!.Id;
            courseIds.AddRange(prog.Courses.Select(c => c.Id));

            for (var i = 0; i < 10; i++)
            {
                var admRes = await clientA.PostAsJsonAsync("/students", new AdmitStudentRequest(
                    branchId.Value, $"Student {i + 1}", $"018550000{i:D2}", programId.Value, courseIds, 0m));
                admRes.StatusCode.Should().Be(HttpStatusCode.Created);
                var admitted = await admRes.Content.ReadFromJsonAsync<StudentAdmissionDto>();
                studentIds.Add(admitted!.Id);
            }

            var payTasks = studentIds.Select((sid, idx) =>
            {
                var client = idx % 2 == 0 ? clientA : clientB;
                return client.PostAsJsonAsync($"/students/{sid}/payments", new RecordPaymentRequest(branchId.Value, 3000));
            }).ToList();

            var responses = await Task.WhenAll(payTasks);
            responses.Should().OnlyContain(r => r.StatusCode == HttpStatusCode.Created);

            var receipts = new List<string>();
            foreach (var r in responses)
            {
                var dto = await r.Content.ReadFromJsonAsync<PaymentReceiptDto>();
                dto!.DueAfterPayment.Should().Be(0);
                receipts.Add(dto.ReceiptNumber);
            }

            receipts.Should().OnlyHaveUniqueItems();
            receipts.Should().BeEquivalentTo(Enumerable.Range(1, 10).Select(n => $"{branch.Code}{n:D7}"));
        }
        finally
        {
            await CleanupAsync(instanceA, studentIds, branchId, programId, courseIds);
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
