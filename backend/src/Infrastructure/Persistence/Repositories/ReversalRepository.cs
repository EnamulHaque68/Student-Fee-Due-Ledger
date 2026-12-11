using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Repositories;

public sealed class ReversalRepository : IReversalRepository
{
    private readonly AppDbContext _dbContext;

    public ReversalRepository(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<PaymentReversalDto> ReversePaymentAsync(
        Guid paymentId,
        string reason,
        DateTimeOffset reversedAt,
        CancellationToken cancellationToken = default)
    {
        var paymentHeader = await _dbContext.Payments
            .AsNoTracking()
            .Where(p => p.Id == paymentId)
            .Select(p => new { p.Id, p.StudentId })
            .SingleOrDefaultAsync(cancellationToken)
            ?? throw new EntityNotFoundException("Payment", paymentId);

        await using var transaction = await _dbContext.Database.BeginTransactionAsync(
            IsolationLevel.ReadCommitted,
            cancellationToken);

        var connection = (NpgsqlConnection)_dbContext.Database.GetDbConnection();
        var npgsqlTx = (NpgsqlTransaction)transaction.GetDbTransaction();

        // Level 1 lock: acquire Student row lock first (matches PaymentRepository canonical lock order).
        var lockedStudentTotalPayable = await LockStudentTotalPayableAsync(
            connection,
            npgsqlTx,
            paymentHeader.StudentId,
            cancellationToken)
            ?? throw new EntityNotFoundException("Student", paymentHeader.StudentId);

        // Level 2 lock: acquire Payment row lock second.
        var lockedPayment = await LockPaymentRowAsync(connection, npgsqlTx, paymentId, cancellationToken)
            ?? throw new EntityNotFoundException("Payment", paymentId);

        // Re-read reversal status inside both locks.
        var alreadyReversed = await ReversalExistsAsync(connection, npgsqlTx, paymentId, cancellationToken);
        if (alreadyReversed)
        {
            throw new DuplicateReversalException(paymentId);
        }

        var reversal = PaymentReversal.Create(paymentId, reason, reversedAt);
        _dbContext.PaymentReversals.Add(reversal);

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException pgEx &&
                                           pgEx.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            throw new DuplicateReversalException(paymentId);
        }

        var totalPaidAfterReversal = await SumNonReversedPaymentsAsync(
            connection,
            npgsqlTx,
            lockedPayment.StudentId,
            cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        return new PaymentReversalDto(
            reversal.Id,
            lockedPayment.PaymentId,
            lockedPayment.StudentId,
            lockedPayment.BranchId,
            lockedPayment.BranchCode,
            lockedPayment.BranchName,
            lockedPayment.ReceiptNumber,
            lockedPayment.Amount,
            reversal.Reason,
            reversal.ReversedAt,
            lockedStudentTotalPayable - totalPaidAfterReversal,
            lockedPayment.ReceivedAt);
    }

    private static async Task<long?> LockStudentTotalPayableAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        Guid studentId,
        CancellationToken cancellationToken)
    {
        await using var cmd = new NpgsqlCommand(
            "SELECT \"TotalPayable\" FROM \"Students\" WHERE \"Id\" = @studentId FOR UPDATE;",
            connection,
            transaction);
        cmd.Parameters.AddWithValue("studentId", studentId);

        var scalar = await cmd.ExecuteScalarAsync(cancellationToken);
        return scalar is null || scalar is DBNull ? null : Convert.ToInt64(scalar);
    }

    private static async Task<(
        Guid PaymentId,
        Guid StudentId,
        Guid BranchId,
        string BranchCode,
        string BranchName,
        string ReceiptNumber,
        long Amount,
        DateTimeOffset ReceivedAt)?> LockPaymentRowAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        Guid paymentId,
        CancellationToken cancellationToken)
    {
        await using var cmd = new NpgsqlCommand(
            """
            SELECT p."Id", p."StudentId", p."BranchId", b."Code", b."Name", p."ReceiptNumber", p."Amount", p."ReceivedAt"
            FROM "Payments" p
            INNER JOIN "Branches" b ON b."Id" = p."BranchId"
            WHERE p."Id" = @paymentId
            FOR UPDATE OF p;
            """,
            connection,
            transaction);
        cmd.Parameters.AddWithValue("paymentId", paymentId);

        await using var reader = await cmd.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return null;
        }

        return (
            reader.GetGuid(0),
            reader.GetGuid(1),
            reader.GetGuid(2),
            reader.GetString(3),
            reader.GetString(4),
            reader.GetString(5),
            reader.GetInt64(6),
            reader.GetFieldValue<DateTimeOffset>(7));
    }

    private static async Task<bool> ReversalExistsAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        Guid paymentId,
        CancellationToken cancellationToken)
    {
        await using var cmd = new NpgsqlCommand(
            "SELECT 1 FROM \"PaymentReversals\" WHERE \"PaymentId\" = @paymentId LIMIT 1;",
            connection,
            transaction);
        cmd.Parameters.AddWithValue("paymentId", paymentId);

        var scalar = await cmd.ExecuteScalarAsync(cancellationToken);
        return scalar is not null && scalar is not DBNull;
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
}
