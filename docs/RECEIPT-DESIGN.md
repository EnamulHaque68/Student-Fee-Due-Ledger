# Gapless 10-Digit Branch Receipt Design — Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Page 3 §1.5), `docs/REQUIREMENTS.md`  
**Phase:** Phase 02 — System Architecture & Database Design

---

## 1. Mandatory Requirements (PDF Page 3 §1.5)

1. **Exact Length:** Every receipt number is **exactly 10 digits**.
2. **Branch Identifiable:** Reading the receipt number reveals which branch issued it.
3. **Sequential & Gapless:** Strictly sequential per branch (`+1` per committed payment). Zero skipped numbers, zero duplicates—even under high concurrency across multiple instances or when other transactions fail/roll back.
4. **Never Reused on Reversal:** If a payment is reversed, its receipt number remains permanently on the payment record and is never given to another payment.
5. **No Ordinary PostgreSQL `SEQUENCE`:** Ordinary `SEQUENCE` (`nextval()`) objects do NOT participate in transaction rollbacks and permanently leak gaps whenever a payment fails (`422` overpayment, constraint violation, network drop).

---

## 2. Receipt Format & Capacity Analysis

### Approved Format: `BBB` + `SSSSSSS` (3-Digit Branch Code + 7-Digit Sequence)
```
Receipt Number (10 digits):  [ B B B ] [ S S S S S S S ]
Example (Branch 001, #1):      0 0 1     0 0 0 0 0 0 1   -> "0010000001"
Example (Branch 012, #459):    0 1 2     0 0 0 0 4 5 9   -> "0120000459"
```

- **Branch Prefix (`BBB`):** 3 zero-padded digits, `001` through `999` (supports up to **999 branches**).
- **Per-Branch Sequence (`SSSSSSS`):** 7 zero-padded digits, `0000001` through `9999999` (supports **9,999,999 receipts per branch**).
- **Formatting Rule:** `$"{branchCode}{nextSeq:D7}"` stored as `char(10)` in `Payments.ReceiptNumber`.

---

## 3. Branch Code Allocation

- When `POST /branches` creates a new branch inside a transaction:
  - Auto-assign next sequential 3-digit code (`001`, `002`, ...) if `code` is omitted, or validate an explicit 3-digit code (`001`–`999`), protected by `pg_advisory_xact_lock(1001)` and `UX_Branches_Code`.
  - Initialize the branch's `BranchReceiptCounters` row (`BranchId`, `LastSequence = 0`, `UpdatedAt = UtcNow`) inside the **same** `POST /branches` transaction so every branch is guaranteed to have a counter row before any payment arrives.
- If `Code > 999` (capacity exceeded), fail cleanly with `422` descriptive error rather than silently truncating digits.

---

## 4. Transactional Counter Row Locking & Gapless Mechanics

### Why Ordinary PostgreSQL `SEQUENCE` Fails
PostgreSQL `nextval()` is intentionally non-transactional for lock-free throughput. If Transaction A calls `nextval()` (`101`), Transaction B calls `nextval()` (`102`) and commits, and Transaction A rolls back (e.g., `amount > due` or serialization abort), `101` is permanently lost -> **audit gap**.

### Gapless Transactional Counter Protocol
Inside the single PostgreSQL `READ COMMITTED` transaction of `POST /students/{studentId}/payments`:

1. **Step 1 — Validate & Lock Student:**
   `SELECT * FROM "Students" WHERE "Id" = @studentId FOR UPDATE;`
2. **Step 2 — Check Overpayment & `receivedAt` BEFORE Touching Counter:**
   Recompute `due = TotalPayable - SUM(non-reversed payments)`. If `amount > due`, immediately rollback and return `HTTP 422` (the branch counter row is never even touched!).
3. **Step 3 — Lock & Increment Counter Atomically:**
   Execute atomic row-locking update on `BranchReceiptCounters`:
   ```sql
   UPDATE "BranchReceiptCounters"
   SET "LastSequence" = "LastSequence" + 1,
       "UpdatedAt" = @utcNow
   WHERE "BranchId" = @branchId
   RETURNING "LastSequence";
   ```
   - In PostgreSQL, an `UPDATE` statement acquires an exclusive row-level lock (`FOR UPDATE` semantics) on the matching `BranchReceiptCounters` row until the transaction **commits or rolls back**.
   - Any concurrent transaction on another instance targeting the same `@branchId` blocks on that row until Transaction 1 commits or rolls back.
   - Lock hold time is minimal (microseconds) because Step 3 happens **only after** all validation and due checks pass!
4. **Step 4 — Check Capacity & Format 10-Digit Receipt:**
   Verify `1 <= nextSequence <= 9_999_999`, format `receiptNumber = $"{branchCode}{nextSequence:D7}"`.
5. **Step 5 — Insert Payment & Commit:**
   `INSERT INTO "Payments" (...) VALUES (...)` and `COMMIT`.

### Rollback & Failure Guarantees

| Failure Scenario | What Happens to Counter & Receipt | Result |
|---|---|---|
| Validation fails (`400`) or `receivedAt` in future | Fails before transaction/counter increment | **Zero gap** |
| Concurrent or single overpayment (`422`) | Fails at Step 2 before Step 3 | **Zero gap** |
| DB crash / connection drop / constraint error at Step 5 | PostgreSQL `ROLLBACK` reverts `BranchReceiptCounters.LastSequence` back to its prior value | **Zero gap** |
| Concurrent payments on **Branch 01** and **Branch 02** | Lock is per `BranchId` row — zero cross-branch blocking | **High throughput, zero gaps** |
| Payment later reversed via `POST /payments/{id}/reversal` | Reversal inserts into `PaymentReversals` only; `Payments.ReceiptNumber` stays intact forever | **Zero gap, retired receipt never reused** |

---

## 5. Database Constraints Protecting Receipts

1. `Branches`: `UNIQUE ("Code")`, `CHECK ("Code" ~ '^[0-9]{3}$' AND "Code" <> '000')`.
2. `BranchReceiptCounters`: `PK ("BranchId")`, `CHECK ("LastSequence" >= 0 AND "LastSequence" <= 9999999)`.
3. `Payments`: `UNIQUE ("ReceiptNumber")`, `CHECK ("ReceiptNumber" ~ '^[0-9]{10}$')`.
4. `Payments`: No `DELETE` or `UPDATE` endpoints exist; `PaymentReversals` references `Payments.Id` with `ON DELETE RESTRICT`.
