using System.Data;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;
using StudentFeeDueLedger.Domain.Time;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Repositories;

public sealed class PaymentRepository : IPaymentRepository
{
    private readonly AppDbContext _dbContext;

    public PaymentRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<PaymentReceiptDto> RecordPaymentAsync(
        Guid studentId,
        RecordPaymentRequest request,
        string? idempotencyKey,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken = default)
    {
        var effectiveReceivedAt = (request.ReceivedAt ?? utcNow).ToUniversalTime();
        var requestHash = ComputeRequestHash(studentId, request.BranchId, request.Amount);

        await using var transaction = await _dbContext.Database.BeginTransactionAsync(
            IsolationLevel.ReadCommitted,
            cancellationToken);

        var npgsqlConnection = (NpgsqlConnection)_dbContext.Database.GetDbConnection();
        var npgsqlTransaction = (NpgsqlTransaction)transaction.GetDbTransaction();

        if (!string.IsNullOrEmpty(idempotencyKey))
        {
            var existingIdempotency = await _dbContext.PaymentIdempotencyRecords
                .AsNoTracking()
                .SingleOrDefaultAsync(x => x.IdempotencyKey == idempotencyKey, cancellationToken);

            if (existingIdempotency is not null)
            {
                if (existingIdempotency.RequestHash != requestHash)
                {
                    throw new ConflictException(
                        "The supplied Idempotency-Key was already used with a different payment request.",
                        "IDEMPOTENCY_KEY_CONFLICT");
                }

                return await LoadPaymentReceiptAsync(existingIdempotency.PaymentId, cancellationToken);
            }
        }

        // Level 1 lock: acquire exclusive row lock on Student across all API instances.
        var lockedStudent = await LockStudentRowAsync(npgsqlConnection, npgsqlTransaction, studentId, cancellationToken)
            ?? throw new EntityNotFoundException("Student", studentId);

        if (!string.IsNullOrEmpty(idempotencyKey))
        {
            var existingIdempotencyAfterLock = await _dbContext.PaymentIdempotencyRecords
                .AsNoTracking()
                .SingleOrDefaultAsync(x => x.IdempotencyKey == idempotencyKey, cancellationToken);

            if (existingIdempotencyAfterLock is not null)
            {
                if (existingIdempotencyAfterLock.RequestHash != requestHash)
                {
                    throw new ConflictException(
                        "The supplied Idempotency-Key was already used with a different payment request.",
                        "IDEMPOTENCY_KEY_CONFLICT");
                }

                return await LoadPaymentReceiptAsync(existingIdempotencyAfterLock.PaymentId, cancellationToken);
            }
        }

        var branch = await _dbContext.Branches
            .AsNoTracking()
            .Where(b => b.Id == request.BranchId)
            .Select(b => new { b.Id, b.Code, b.Name })
            .SingleOrDefaultAsync(cancellationToken)
            ?? throw new EntityNotFoundException("Branch", request.BranchId);

        // Recompute non-reversed paid amount and remaining due inside the student row lock.
        var totalPaid = await SumNonReversedPaymentsAsync(npgsqlConnection, npgsqlTransaction, studentId, cancellationToken);
        var remainingDue = lockedStudent.TotalPayable - totalPaid;

        if (remainingDue <= 0 || request.Amount > remainingDue)
        {
            throw new OverpaymentException(request.Amount, Math.Max(0L, remainingDue));
        }

        // Level 3 lock (last in canonical order): lock and increment branch receipt counter atomically.
        var nextSequence = await IncrementBranchReceiptCounterAsync(
            npgsqlConnection,
            npgsqlTransaction,
            branch.Id,
            utcNow,
            cancellationToken);

        var receiptNumber = BranchReceiptCounter.FormatReceiptNumber(branch.Code, nextSequence);
        var payment = Payment.Create(
            studentId,
            branch.Id,
            receiptNumber,
            request.Amount,
            effectiveReceivedAt,
            utcNow);

        _dbContext.Payments.Add(payment);

        if (!string.IsNullOrEmpty(idempotencyKey))
        {
            _dbContext.PaymentIdempotencyRecords.Add(
                PaymentIdempotencyRecord.Create(
                    idempotencyKey,
                    studentId,
                    requestHash,
                    payment.Id,
                    utcNow));
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var newTotalPaid = totalPaid + payment.Amount;
        var dueAfterPayment = lockedStudent.TotalPayable - newTotalPaid;

        return new PaymentReceiptDto(
            payment.Id,
            studentId,
            lockedStudent.Name,
            branch.Id,
            branch.Code,
            branch.Name,
            payment.ReceiptNumber,
            payment.Amount,
            payment.ReceivedAt,
            DhakaTime.ToDhakaOffset(payment.ReceivedAt).ToString("dd-MM-yyyy"),
            lockedStudent.TotalPayable,
            newTotalPaid,
            dueAfterPayment);
    }

    private async Task<PaymentReceiptDto> LoadPaymentReceiptAsync(
        Guid paymentId,
        CancellationToken cancellationToken)
    {
        var payment = await _dbContext.Payments
            .AsNoTracking()
            .Where(p => p.Id == paymentId)
            .Select(p => new
            {
                p.Id,
                p.StudentId,
                StudentName = p.Student.Name,
                p.Student.TotalPayable,
                p.BranchId,
                BranchCode = p.Branch.Code,
                BranchName = p.Branch.Name,
                p.ReceiptNumber,
                p.Amount,
                p.ReceivedAt
            })
            .SingleAsync(cancellationToken);

        var totalPaid = await _dbContext.Payments
            .AsNoTracking()
            .Where(p => p.StudentId == payment.StudentId && p.Reversal == null)
            .SumAsync(p => (long?)p.Amount, cancellationToken) ?? 0L;

        return new PaymentReceiptDto(
            payment.Id,
            payment.StudentId,
            payment.StudentName,
            payment.BranchId,
            payment.BranchCode,
            payment.BranchName,
            payment.ReceiptNumber,
            payment.Amount,
            payment.ReceivedAt,
            DhakaTime.ToDhakaOffset(payment.ReceivedAt).ToString("dd-MM-yyyy"),
            payment.TotalPayable,
            totalPaid,
            payment.TotalPayable - totalPaid);
    }

    private static async Task<(Guid Id, string Name, long TotalPayable)?> LockStudentRowAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        Guid studentId,
        CancellationToken cancellationToken)
    {
        await using var cmd = new NpgsqlCommand(
            "SELECT \"Id\", \"Name\", \"TotalPayable\" FROM \"Students\" WHERE \"Id\" = @studentId FOR UPDATE;",
            connection,
            transaction);
        cmd.Parameters.AddWithValue("studentId", studentId);

        await using var reader = await cmd.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return null;
        }

        return (reader.GetGuid(0), reader.GetString(1), reader.GetInt64(2));
    }

    private static async Task<long> SumNonReversedPaymentsAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        Guid studentId,
        CancellationToken cancellationToken)
    {
        await using var cmd = new NpgsqlCommand(
            """
            SELECT COALESCE(SUM(p."Amount"), 0)::bigint
            FROM "Payments" p
            WHERE p."StudentId" = @studentId
              AND NOT EXISTS (
                  SELECT 1 FROM "PaymentReversals" r WHERE r."PaymentId" = p."Id"
              );
            """,
            connection,
            transaction);
        cmd.Parameters.AddWithValue("studentId", studentId);

        var scalar = await cmd.ExecuteScalarAsync(cancellationToken);
        return Convert.ToInt64(scalar);
    }

    private static async Task<long> IncrementBranchReceiptCounterAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        Guid branchId,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken)
    {
        await using var cmd = new NpgsqlCommand(
            """
            UPDATE "BranchReceiptCounters"
            SET "LastSequence" = "LastSequence" + 1,
                "UpdatedAt" = @utcNow
            WHERE "BranchId" = @branchId
            RETURNING "LastSequence";
            """,
            connection,
            transaction);
        cmd.Parameters.AddWithValue("branchId", branchId);
        cmd.Parameters.AddWithValue("utcNow", utcNow);

        var result = await cmd.ExecuteScalarAsync(cancellationToken)
            ?? throw new BusinessRuleException(
                $"Receipt counter for branch '{branchId}' is missing.",
                "RECEIPT_COUNTER_MISSING");

        return Convert.ToInt64(result);
    }

    private static string ComputeRequestHash(Guid studentId, Guid branchId, long amount)
    {
        var input = $"{studentId:D}|{branchId:D}|{amount}";
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes);
    }
}
