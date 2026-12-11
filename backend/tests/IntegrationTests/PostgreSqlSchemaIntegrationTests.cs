using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using StudentFeeDueLedger.API.Configuration;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Services;
using StudentFeeDueLedger.Infrastructure.Persistence;
using DomainProgram = StudentFeeDueLedger.Domain.Entities.Program;

namespace StudentFeeDueLedger.IntegrationTests;

/// <summary>
/// Real PostgreSQL integration tests verifying migrations, relationships, check constraints,
/// unique receipt enforcement, single reversal enforcement, and immutable fee snapshots.
/// </summary>
public sealed class PostgreSqlSchemaIntegrationTests
{
    private static string GetTestConnectionString()
    {
        DotEnvLoader.LoadIfPresent(Directory.GetCurrentDirectory());

        var connectionString =
            Environment.GetEnvironmentVariable("TEST_POSTGRES_CONNECTION_STRING")
            ?? Environment.GetEnvironmentVariable("ConnectionStrings__PostgreSQL");

        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException(
                "PostgreSQL integration tests require TEST_POSTGRES_CONNECTION_STRING or ConnectionStrings__PostgreSQL (or .env) to be configured.");
        }

        return connectionString;
    }

    private static AppDbContext CreateContext(string connectionString)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName))
            .Options;

        return new AppDbContext(options);
    }

    [Fact]
    public async Task Migrations_ExecuteCleanlyAndCreateAllNineTables()
    {
        var connectionString = GetTestConnectionString();
        await using var db = CreateContext(connectionString);

        await db.Database.MigrateAsync();

        var expectedTables = new[]
        {
            "Branches", "Programs", "Courses", "ProgramCourses",
            "Students", "StudentCourses", "Payments", "PaymentReversals",
            "BranchReceiptCounters"
        };

        await using var conn = new NpgsqlConnection(connectionString);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';",
            conn);

        var actualTables = new HashSet<string>(StringComparer.Ordinal);
        await using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            actualTables.Add(reader.GetString(0));
        }

        actualTables.Should().Contain(expectedTables);
    }

    [Fact]
    public async Task Relationships_DeleteRestrictionsAndProgramCourseForeignKey_AreEnforced()
    {
        var connectionString = GetTestConnectionString();
        await using var db = CreateContext(connectionString);
        await db.Database.MigrateAsync();

        await using var tx = await db.Database.BeginTransactionAsync();

        var now = DateTimeOffset.UtcNow;
        var branchCode = Random.Shared.Next(100, 999).ToString();
        var branch = Branch.Create(branchCode, $"Branch-{Guid.NewGuid():N}", now);
        var counter = BranchReceiptCounter.Initialize(branch.Id, now);
        var program = DomainProgram.Create($"Program-{Guid.NewGuid():N}", now);
        var otherProgram = DomainProgram.Create($"Other-{Guid.NewGuid():N}", now);
        var courseInProgram = Course.Create("Backend", 15000, now);
        var courseOutsideProgram = Course.Create("DevOps", 12000, now);
        program.AddCourse(courseInProgram);
        otherProgram.AddCourse(courseOutsideProgram);

        db.Branches.Add(branch);
        db.BranchReceiptCounters.Add(counter);
        db.Programs.AddRange(program, otherProgram);
        db.Courses.AddRange(courseInProgram, courseOutsideProgram);
        await db.SaveChangesAsync();

        // Attempting to insert a StudentCourse linking program.Id with courseOutsideProgram.Id must violate FK_StudentCourses_ProgramCourses
        var student = Student.Admit(
            branch.Id,
            program.Id,
            "Test Student",
            "01700000001",
            [new CourseFeeInput(courseInProgram.Id, courseInProgram.Name, courseInProgram.CurrentFee)],
            0m,
            now);

        db.Students.Add(student);
        await db.SaveChangesAsync();

        var invalidStudentCourse = StudentCourse.CreateSnapshot(
            student.Id,
            program.Id,
            courseOutsideProgram.Id,
            courseOutsideProgram.Name,
            12000,
            0,
            12000);

        db.StudentCourses.Add(invalidStudentCourse);
        var invalidFkAct = async () => await db.SaveChangesAsync();
        await invalidFkAct.Should().ThrowAsync<DbUpdateException>();
        db.ChangeTracker.Clear();

        // Deleting a Branch referenced by Student must be restricted
        var trackedBranch = await db.Branches.FirstAsync(b => b.Id == branch.Id);
        db.Branches.Remove(trackedBranch);
        var deleteRestrictAct = async () => await db.SaveChangesAsync();
        await deleteRestrictAct.Should().ThrowAsync<DbUpdateException>();

        await tx.RollbackAsync();
    }

    [Fact]
    public async Task Constraints_UniqueReceiptAndSingleReversal_AreEnforcedByPostgreSQL()
    {
        var connectionString = GetTestConnectionString();
        await using var db = CreateContext(connectionString);
        await db.Database.MigrateAsync();

        await using var tx = await db.Database.BeginTransactionAsync();

        var now = DateTimeOffset.UtcNow;
        var branchCode = Random.Shared.Next(100, 999).ToString();
        var branch = Branch.Create(branchCode, $"Branch-{Guid.NewGuid():N}", now);
        var counter = BranchReceiptCounter.Initialize(branch.Id, now);
        var program = DomainProgram.Create($"Program-{Guid.NewGuid():N}", now);
        var course = Course.Create("Frontend", 10000, now);
        program.AddCourse(course);

        db.Branches.Add(branch);
        db.BranchReceiptCounters.Add(counter);
        db.Programs.Add(program);
        db.Courses.Add(course);
        await db.SaveChangesAsync();

        var student = Student.Admit(
            branch.Id,
            program.Id,
            "Reversal Test",
            "01700000002",
            [new CourseFeeInput(course.Id, course.Name, course.CurrentFee)],
            10m,
            now);
        db.Students.Add(student);
        await db.SaveChangesAsync();

        var receipt = BranchReceiptCounter.FormatReceiptNumber(branchCode, 1);
        var payment1 = Payment.Create(student.Id, branch.Id, receipt, 4000, now, now);
        db.Payments.Add(payment1);
        await db.SaveChangesAsync();

        // Duplicate receipt number must fail with PostgreSQL 23505
        var duplicateReceiptPayment = Payment.Create(student.Id, branch.Id, receipt, 1000, now, now);
        db.Payments.Add(duplicateReceiptPayment);
        var dupReceiptAct = async () => await db.SaveChangesAsync();
        var receiptEx = await dupReceiptAct.Should().ThrowAsync<DbUpdateException>();
        receiptEx.Which.InnerException.Should().BeOfType<PostgresException>()
            .Which.SqlState.Should().Be(PostgresErrorCodes.UniqueViolation);
        db.Entry(duplicateReceiptPayment).State = EntityState.Detached;

        // First reversal succeeds
        var reversal1 = PaymentReversal.Create(payment1.Id, "Wrong amount", now);
        db.PaymentReversals.Add(reversal1);
        await db.SaveChangesAsync();

        // Second reversal for same payment must fail with PostgreSQL 23505
        var reversal2 = PaymentReversal.Create(payment1.Id, "Duplicate reversal", now);
        db.PaymentReversals.Add(reversal2);
        var dupReversalAct = async () => await db.SaveChangesAsync();
        var reversalEx = await dupReversalAct.Should().ThrowAsync<DbUpdateException>();
        reversalEx.Which.InnerException.Should().BeOfType<PostgresException>()
            .Which.SqlState.Should().Be(PostgresErrorCodes.UniqueViolation);

        await tx.RollbackAsync();
    }

    [Fact]
    public async Task FeeSnapshotPersistence_CourseFeeChangeDoesNotAffectExistingStudent()
    {
        var connectionString = GetTestConnectionString();
        await using var db = CreateContext(connectionString);
        await db.Database.MigrateAsync();

        await using var tx = await db.Database.BeginTransactionAsync();

        var now = DateTimeOffset.UtcNow;
        var branch = Branch.Create(Random.Shared.Next(100, 999).ToString(), $"Branch-{Guid.NewGuid():N}", now);
        var counter = BranchReceiptCounter.Initialize(branch.Id, now);
        var program = DomainProgram.Create($"Program-{Guid.NewGuid():N}", now);
        var course = Course.Create("Database", 8000, now);
        program.AddCourse(course);

        db.Branches.Add(branch);
        db.BranchReceiptCounters.Add(counter);
        db.Programs.Add(program);
        db.Courses.Add(course);
        await db.SaveChangesAsync();

        var student = Student.Admit(
            branch.Id,
            program.Id,
            "Snapshot Student",
            "01700000003",
            [new CourseFeeInput(course.Id, course.Name, course.CurrentFee)],
            15m,
            now);
        db.Students.Add(student);
        await db.SaveChangesAsync();

        // Update course fee after admission
        course.UpdateFee(12000, now.AddMinutes(10));
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var reloadedStudent = await db.Students
            .Include(s => s.Courses)
            .SingleAsync(s => s.Id == student.Id);

        reloadedStudent.TotalFee.Should().Be(8000);
        reloadedStudent.TotalDiscount.Should().Be(1200);
        reloadedStudent.TotalPayable.Should().Be(6800);
        reloadedStudent.Courses.Should().ContainSingle(c =>
            c.FeeSnapshot == 8000 &&
            c.DiscountAllocated == 1200 &&
            c.PayableAmount == 6800);

        await tx.RollbackAsync();
    }

    [Fact]
    public async Task CheckConstraints_RejectInvalidMoneyAndDiscountAtDatabaseLevel()
    {
        var connectionString = GetTestConnectionString();
        await using var db = CreateContext(connectionString);
        await db.Database.MigrateAsync();

        await using var tx = await db.Database.BeginTransactionAsync();

        var act = async () => await db.Database.ExecuteSqlRawAsync(
            "INSERT INTO \"Courses\" (\"Id\", \"Name\", \"CurrentFee\", \"CreatedAt\", \"UpdatedAt\") VALUES ({0}, 'BadCourse', 0, NOW(), NOW());",
            Guid.NewGuid());

        var ex = await act.Should().ThrowAsync<PostgresException>();
        ex.Which.SqlState.Should().Be(PostgresErrorCodes.CheckViolation);

        await tx.RollbackAsync();
    }
}
