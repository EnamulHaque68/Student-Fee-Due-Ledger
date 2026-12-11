# Architectural & Design Decisions (`DECISIONS.md`)

**Project:** Student Fee & Due Ledger  
**Client:** Onnorokom Projukti Limited

This document records the architectural, database, concurrency, receipt-numbering, caching, and scope decisions made during design and implementation, together with trade-offs and production-scale considerations.

---

## DEC-01: 10-Digit Branch Receipt Structure (`3-digit branch + 7-digit sequence`)

- **Context:** Receipts must be 10 digits, uniquely identify the collecting branch, and remain sequential and gapless per branch.
- **Decision:** Format receipts as **`BBB` (3-digit branch code `001`–`999`) + `SSSSSSS` (7-digit sequence `0000001`–`9999999`)**, e.g., `0010000001`. `POST /branches` auto-assigns the next sequential code if omitted, or validates an explicit 3-digit numeric code (`001`–`999`).
- **Alternatives Considered:** `2-digit branch (01–99) + 8-digit sequence (00000001–99999999)`.
- **Trade-off:** Supports up to 999 branches and 9,999,999 receipts per branch while matching the required `0010000001` receipt format.
- **Production Change:** If a high-volume branch approaches 10 million receipts, expand the schema/format length or roll over per fiscal series with policy approval.

---

## DEC-02: Gapless Receipt Counter via `BranchReceiptCounters` Row Lock (Not PostgreSQL `SEQUENCE`)

- **Context:** Ordinary PostgreSQL `SEQUENCE` (`nextval()`) increments outside transaction rollback boundaries, leaving gaps whenever a payment transaction fails (e.g., `422` overpayment or future `receivedAt`).
- **Decision:** Store per-branch sequence state in `BranchReceiptCounters("BranchId", "LastSequence", "UpdatedAt")` and execute transactional `UPDATE "BranchReceiptCounters" SET "LastSequence" = "LastSequence" + 1 ... RETURNING "LastSequence"` **only after** acquiring the student lock and validating `receivedAt` and `amount <= due`.
- **Alternatives Considered:** PostgreSQL `SEQUENCE`, Redis `INCR`, or `MAX("ReceiptNumber") + 1` table scans.
- **Trade-off:** Serializes final receipt number issuance per branch inside PostgreSQL for the microsecond duration of the trailing `UPDATE` + `INSERT`, while guaranteeing **zero gaps** on transaction rollback and **zero duplicates** across instances (`UX_Payments_ReceiptNumber`).
- **Production Change:** Keep transactions free of external network I/O and monitor lock wait duration on `BranchReceiptCounters`.

---

## DEC-03: Course-Wise Discount Allocation via Largest Remainder Method

- **Context:** Admission displays course-wise fee, discount, and payable while total rounded discount follows `round(totalFee * discountPercent / 100)` (`MidpointRounding.AwayFromZero`). Independent per-course rounding can diverge from total rounded discount by ±1+ Taka.
- **Decision:** Compute authoritative `totalDiscount` on `totalFee` using `MidpointRounding.AwayFromZero`, then allocate integer discounts across selected courses using the **Largest Remainder (Hamilton) Method** ordered deterministically by `(remainder DESC, CourseId ASC)` in `FeeCalculator`.
- **Alternatives Considered:** Rounding each course individually (violates total discount formula) or displaying only lump-sum discount.
- **Trade-off:** Guarantees `SUM(courseDiscounts) == totalDiscount`, `SUM(coursePayables) == totalPayable`, and deterministic server/preview parity.

---

## DEC-04: Cross-Instance Concurrency via PostgreSQL `READ COMMITTED` + Canonical `FOR UPDATE` Lock Ordering

- **Context:** Multiple API instances run behind a load balancer; in-memory `.NET` locks (`lock`, `SemaphoreSlim`) do not coordinate across processes.
- **Decision:** Both `PaymentRepository.RecordPaymentAsync` and `ReversalRepository.ReversePaymentAsync` run inside PostgreSQL `READ COMMITTED` transactions acquiring exclusive row locks in canonical order: **`Students` -> `Payments` -> `BranchReceiptCounters`**. Remaining due (`TotalPayable - SUM(non-reversed payments)`) and reversal existence are re-read inside the lock.
- **Alternatives Considered:** `SERIALIZABLE` isolation (`40001` retry storms), Redis Redlock (distributed clock/lease-expiry split-brain risk), or optimistic concurrency (`RowVersion` causing frequent user-facing `409` retries).
- **Trade-off:** Requests targeting the same student serialize cleanly in PostgreSQL while payments for distinct students execute concurrently across instances, deadlock-free.

---

## DEC-05: Redis Caching Scope & Financial Safety Policy

- **Decision — What Is Cached in Redis:**
  1. `ledger:branches:all` — Branch lookup catalog (10-minute TTL; invalidated on `POST /branches`).
  2. `ledger:programs:all` — Programs and current course fee catalog (10-minute TTL; invalidated on `POST /programs` and `PATCH /courses/{courseId}`).
  3. `ledger:collections:{branchId}:{yyyy-MM-dd}` — Past closed `Asia/Dhaka` collection reports (`date < todayDhaka`, 60-minute TTL). Invalidated in `RecordPaymentHandler` (for the payment's `receivedAt` Dhaka date) and `ReversePaymentHandler` (for the original payment's `receivedAt` Dhaka date, since `IsReversed` on historical payment rows reflects reversal status) to prevent staleness from backdated `receivedAt` entries or subsequent reversals.
- **What Is NEVER Cached in Redis:** Student balances (`due`, `totalPaid`), active student ledger details, current-day (`todayDhaka`) collection reports, receipt counters, or authoritative catalog fees during admission (`StudentAdmissionRepository` always reads PostgreSQL directly).
- **Resilience:** `RedisCacheService` catches Redis exceptions so cache outages degrade safely to PostgreSQL without breaking writes or accuracy.

---

## DEC-06: Requiring Admission Branch (`branchId`) on `POST /students`

- **Decision:** Require `branchId` (`AdmissionBranchId`) on `POST /students`, automatically populated in React from the global topbar cashier branch dropdown.
- **Trade-off:** Preserves full cross-branch payment flexibility (`Payments.BranchId` is independent of `Students.AdmissionBranchId`) while recording admission branch ownership for audit and reporting.

---

## DEC-07: Lightweight CQRS Without MediatR

- **Decision:** Separate command and query handler interfaces/classes directly in `Application` and register them explicitly in `AddApplication()`.
- **Trade-off:** Clear stack traces, zero reflection/dispatch overhead, and simple unit testing.

---

## DEC-08: Normalized `Courses` + `ProgramCourses` Schema

- **Decision:** Keep `Courses(Id, Name, CurrentFee, CreatedAt, UpdatedAt)`, join table `ProgramCourses(ProgramId, CourseId)`, and enforce composite FK `(ProgramId, CourseId) -> ProgramCourses(ProgramId, CourseId)` on `StudentCourses`.
- **Rationale:** Satisfies 3NF normalization, enforces at the PostgreSQL level that admitted students can only select courses belonging to their program, and supports direct `PATCH /courses/{courseId}` updates without touching historical `StudentCourses` snapshots.

---

## DEC-09: Whole-Taka `bigint` Storage & Derived `Due`

- **Decision:** Store all monetary quantities as PostgreSQL `bigint` (`Int64`) integers and compute `due` dynamically inside transactions/queries from `TotalPayable - SUM(non-reversed payments)` instead of maintaining a mutable `Students.Due` column.
- **Rationale:** Eliminates denormalization drift between `Students`, `Payments`, and `PaymentReversals`.
- **Production Change:** Indexed aggregates (`IX_Payments_StudentId_ReceivedAt`, `UX_PaymentReversals_PaymentId`) keep queries fast; at multi-million-row scale, partition historical tables or maintain a transactionally updated summary if needed.

---

## DEC-10: Error Semantics, Future `receivedAt` Handling, and Idempotency

- **Decision:**
  - Invalid request schemas, zero/negative whole-Taka amounts, or invalid discount precision (`> 2` decimals or outside `0`–`100`) return **`400 Bad Request`** (RFC 7807 `ProblemDetails`).
  - Overpayment (`amount > due` or `due <= 0`) and future `receivedAt > UtcNow` return **`422 Unprocessable Entity`**.
  - Duplicate reversal, duplicate branch name/code, duplicate program name, or `Idempotency-Key` payload mismatch return **`409 Conflict`**.
  - `PaymentIdempotencyRecords` persists optional `Idempotency-Key` headers paired with a SHA-256 request hash so network retries return the original receipt without double-charging or consuming another receipt serial.

---

## DEC-11: Bonus Scope Disposition

- **Decision:** Delivered mandatory core scope (5 UI screens, 11 APIs, PostgreSQL row-locking concurrency, gapless 10-digit receipts, reversals, `Asia/Dhaka` reporting) plus the reproducible concurrency/load benchmark script ([scripts/load-test.mjs](scripts/load-test.mjs)) for Bonus 2.
- **Deferred:** Bonus 1 (Branch program-wise due summary report endpoint/UI) was intentionally deferred out of mandatory scope. Execution of `scripts/load-test.mjs` and PostgreSQL integration tests requires configuring `.env` with live PostgreSQL and Redis credentials.

---

## DEC-12: Advisory Lock for Cross-Instance Branch Code Allocation (`POST /branches`)

- **Decision:** Acquire transaction-scoped PostgreSQL advisory lock `SELECT pg_advisory_xact_lock(1001);` inside `BranchRepository.CreateWithCounterAsync` before querying existing branch codes and inserting `Branch` + `BranchReceiptCounter`.
- **Trade-off:** Serializes rare admin branch setup across instances to prevent auto-assigned code races while keeping payment processing unaffected.

---

## DEC-13: Program Name & Batch Composition (`POST /programs`)

- **Decision:** `CreateProgramRequest` accepts required `name` plus optional `batch` (e.g., `"Web Development"` + `"Spring 2027 Batch"`), composed cleanly as `"{name} - {batch}"` in `Programs.Name` (`<= 150` chars, unique case-insensitively).
- **Trade-off:** Preserves schema stability while providing structured batch input on the Setup screen and clean API ergonomics.
