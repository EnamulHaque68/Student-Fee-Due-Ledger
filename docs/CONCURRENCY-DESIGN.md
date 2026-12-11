# Concurrency & Reversal Design — Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 1 & 3 §1.5), `docs/REQUIREMENTS.md`  
**Phase:** Phase 02 — System Architecture & Database Design

---

## 1. Multi-Instance Concurrency Model (Task 5)

In production, multiple stateless `.NET 8+` API instances run simultaneously behind a load balancer. In-memory synchronization primitives (`lock`, `SemaphoreSlim`) only synchronize threads within one process and **fail across instances**. Therefore, **PostgreSQL row-level pessimistic locking** inside ACID transactions is the single concurrency authority.

### Transaction Isolation Level: `READ COMMITTED` + Explicit `FOR UPDATE`
- **Choice:** PostgreSQL default `READ COMMITTED` combined with explicit `SELECT ... FOR UPDATE` row locks.
- **Why not `SERIALIZABLE`?** `SERIALIZABLE` detects conflicts optimistically and throws `40001` (`serialization_failure`) aborts under heavy contention, forcing complex retry loops and hurting tail latency on popular branches. With `READ COMMITTED` + `FOR UPDATE`, concurrent requests for the same student queue cleanly in PostgreSQL and observe the committed post-lock state immediately without spurious `40001` aborts.

---

## 2. Consistent Global Lock Ordering (Deadlock Prevention)

Every write transaction that touches ledger tables MUST acquire row locks strictly in the following canonical order:

```
Level 1: Students (WHERE "Id" = @studentId FOR UPDATE)
   │
   ▼  (only if reversing a payment)
Level 2: Payments (WHERE "Id" = @paymentId FOR UPDATE)
   │
   ▼  (only if recording a payment, after all validations & due check pass)
Level 3: BranchReceiptCounters (UPDATE ... WHERE "BranchId" = @branchId RETURNING "LastSequence")
```

**Why Deadlocks Are Impossible:**
- No transaction ever acquires `BranchReceiptCounters` before `Students`.
- No transaction ever acquires `Payments` before `Students`.
- All student-scoped mutations (`Payment` and `Reversal`) lock exactly one `Students` row first.

---

## 3. Payment Transaction Flow (`POST /students/{studentId}/payments`)

```
Instance A (Cashier 1)                       Instance B (Cashier 2)
──────────────────────                       ──────────────────────
BEGIN TX (READ COMMITTED)                    BEGIN TX (READ COMMITTED)
Validate amount > 0, receivedAt <= utcNow    Validate amount > 0, receivedAt <= utcNow
SELECT * FROM Students                       SELECT * FROM Students
 WHERE Id = S1 FOR UPDATE  ──[ACQUIRED]──►    WHERE Id = S1 FOR UPDATE  ──[BLOCKED]──
Recompute due inside TX:                     (waiting on S1 row lock...)
 due = 5000 - 0 = 5000
Check amount (4000) <= 5000 -> OK
UPDATE BranchReceiptCounters (+1)
INSERT INTO Payments (4000, receipt)
COMMIT  ───────────────────────────────────► [LOCK RELEASED -> ACQUIRES S1]
Return 201 Created                           Recompute due inside TX (reads committed):
                                              due = 5000 - 4000 = 1000
                                             Check amount (4000) <= 1000 -> FAIL!
                                             ROLLBACK (Counter NOT touched!)
                                             Return 422 Unprocessable Entity
```

### Exact SQL Sequence Inside Payment Transaction
1. Verify `BranchId` exists (and fetch `Branch.Code`).
2. `BEGIN TRANSACTION` (`IsolationLevel.ReadCommitted`).
3. Lock student row:
   ```sql
   SELECT "Id", "TotalPayable"
   FROM "Students"
   WHERE "Id" = @studentId
   FOR UPDATE;
   ```
   If not found -> `ROLLBACK`, return `404 Not Found`.
4. Recalculate non-reversed paid sum inside the transaction:
   ```sql
   SELECT COALESCE(SUM(p."Amount"), 0)
   FROM "Payments" p
   WHERE p."StudentId" = @studentId
     AND NOT EXISTS (
         SELECT 1 FROM "PaymentReversals" r WHERE r."PaymentId" = p."Id"
     );
   ```
5. Compute `due = totalPayable - totalPaid`.
   - If `amount > due` -> `ROLLBACK`, return **`422 Unprocessable Entity`** (`OVERPAYMENT_NOT_ALLOWED`).
6. Lock & increment branch receipt counter (`BranchReceiptCounters`), format 10-digit receipt number.
7. Insert into `Payments` (`Id`, `StudentId`, `BranchId`, `ReceiptNumber`, `Amount`, `ReceivedAt`, `CreatedAt`).
8. `COMMIT`.

> **Retry Idempotency (`PaymentIdempotencyRecords`):** When `Idempotency-Key` is provided on `POST /students/{studentId}/payments`, `PaymentRepository` checks `PaymentIdempotencyRecords` (both pre-lock and inside the `Students` row lock) using a SHA-256 request hash (`studentId|branchId|amount`). Matching retries return the original `PaymentReceiptDto` without re-charging or incrementing `BranchReceiptCounters`; mismatched payloads return `409 Conflict` (`IDEMPOTENCY_KEY_CONFLICT`).

---

## 4. Payment Reversal Flow & Immutability (Task 6)

### Immutability Guarantees
- `Payments` rows are **insert-only**: no API endpoint, repository method, or service updates or deletes a `Payments` row.
- `PaymentReversals` rows are **insert-only**: reversing inserts an audit row into `PaymentReversals` linking `PaymentId`, `Reason`, and `ReversedAt`.
- `Payments.ReceiptNumber` remains untouched and permanently retired—never reassigned to future payments.

### Reversal Transaction Flow (`POST /payments/{paymentId}/reversal`)
1. Look up `Payment.StudentId` (non-locked read) -> if payment doesn't exist, return `404 Not Found`.
2. `BEGIN TRANSACTION` (`IsolationLevel.ReadCommitted`).
3. **Lock Student Row First** (consistent Level 1 lock, serializing against simultaneous payments/reversals on the same student):
   ```sql
   SELECT "Id", "TotalPayable"
   FROM "Students"
   WHERE "Id" = @studentId
   FOR UPDATE;
   ```
4. **Lock Payment Row Second** (Level 2 lock):
   ```sql
   SELECT "Id", "BranchId", "ReceiptNumber", "Amount", "ReceivedAt"
   FROM "Payments"
   WHERE "Id" = @paymentId
   FOR UPDATE;
   ```
5. Check whether a reversal already exists:
   ```sql
   SELECT 1 FROM "PaymentReversals" WHERE "PaymentId" = @paymentId LIMIT 1;
   ```
   - If found -> `ROLLBACK`, return **`409 Conflict`** (`PAYMENT_ALREADY_REVERSED`).
6. Insert reversal row (`Id`, `PaymentId`, `Reason`, `ReversedAt = utcNow`).
   - **Database Backstop:** `UX_PaymentReversals_PaymentId` (`UNIQUE ("PaymentId")`) guarantees that even in any unforeseen race, a duplicate insert throws PostgreSQL `23505` (`unique_violation`), which Infrastructure maps to `DuplicateReversalException` -> **`409 Conflict`**.
7. Recompute student's updated `due` (optional convenience for response DTO) and `COMMIT`.

### Simultaneous Payment + Reversal Serialization
Because **both** `RecordPayment` and `ReversePayment` lock `Students` (`FOR UPDATE`) at Level 1:
- If Cashier A is reversing a `5,000` payment while Cashier B is recording a `5,000` payment on the same student, PostgreSQL strictly orders the two operations.
- Neither can compute `due` against a half-committed reversal or half-committed payment.

---

## 5. Peak Load & Connection Pool Considerations

- Lock scope for `BranchReceiptCounters` is strictly at the very end of the payment transaction (Step 6–8), holding the branch counter lock for `< 1–2 ms` in typical LAN/container PostgreSQL deployments, easily sustaining hundreds of payments per minute.
- Keep **zero external calls** (no Redis I/O, no external HTTP calls) inside the PostgreSQL `BEGIN ... COMMIT` block.
- Configure Npgsql connection pooling cleanly (e.g., `Maximum Pool Size=100`, `Timeout=15`, `CommandTimeout=15`) and PostgreSQL `lock_timeout` (e.g., `5s`) so abnormal stalls fail gracefully with a clear `503`/`500` error instead of exhausting threads.
