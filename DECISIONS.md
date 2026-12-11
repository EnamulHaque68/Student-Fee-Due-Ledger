# Architectural & Design Decisions

This document captures the technical choices, trade-offs, and production scaling considerations for **Student Fee & Due Ledger**.

---

## 1. 10-Digit Branch Receipt Format (`3-digit branch + 7-digit sequence`)

- **Context:** Receipt numbers must be 10 digits, identify the issuing branch, and remain sequential and gapless per branch.
- **Decision:** Format receipts as **`BBB` (3-digit branch code `001`–`999`) + `SSSSSSS` (7-digit sequence `0000001`–`9999999`)**, e.g. `0010000001`. `POST /branches` auto-assigns the next available code if omitted, or validates an explicit 3-digit code (`001`–`999`).
- **Alternatives Considered:** `2-digit branch (01–99) + 8-digit sequence (00000001–99999999)`.
- **Trade-off:** Supports up to 999 branches and 9,999,999 receipts per branch while matching the `0010000001` receipt format.
- **At Larger Scale:** If a single branch approaches 10M receipts, introduce a fiscal-year series prefix or expand to 12 digits if policy allows.

---

## 2. Gapless Receipt Counter via `BranchReceiptCounters` Row Lock

- **Context:** Standard PostgreSQL `SEQUENCE` (`nextval()`) does not roll back when a transaction fails, creating skipped receipt numbers on `422` overpayment rejections or invalid timestamps.
- **Decision:** Maintain per-branch counters in `BranchReceiptCounters("BranchId", "LastSequence", "UpdatedAt")` and increment via transactional `UPDATE "BranchReceiptCounters" SET "LastSequence" = "LastSequence" + 1 ... RETURNING "LastSequence"` **only after** acquiring the student lock and verifying `receivedAt` and `amount <= due`.
- **Alternatives Considered:** PostgreSQL `SEQUENCE`, Redis `INCR`, or `MAX("ReceiptNumber") + 1` scans.
- **Trade-off:** Serializes final sequence allocation per branch for the brief duration of the trailing `UPDATE` + `INSERT`, while guaranteeing zero gaps on rollback and zero duplicates across instances (`UX_Payments_ReceiptNumber`).

---

## 3. Course-Wise Discount Allocation (Hamilton / Largest Remainder Method)

- **Context:** Student admission displays per-course fee, discount, and payable while total rounded discount is defined as `round(totalFee * discountPercent / 100)` (`MidpointRounding.AwayFromZero`). Rounding each course line independently can deviate from the rounded total by ±1 Taka.
- **Decision:** Compute authoritative `totalDiscount` on `totalFee` using `MidpointRounding.AwayFromZero`, then distribute integer Taka discounts across selected courses in `FeeCalculator` using the Largest Remainder Method ordered deterministically by `(remainder DESC, CourseId ASC)`.
- **Trade-off:** Ensures `SUM(courseDiscounts) == totalDiscount`, `SUM(coursePayables) == totalPayable`, and identical numbers between the UI preview and server snapshot.

---

## 4. Multi-Instance Concurrency via PostgreSQL `READ COMMITTED` + Canonical `FOR UPDATE` Locking

- **Context:** Stateless API instances run concurrently behind a load balancer, so in-process .NET locks (`lock`, `SemaphoreSlim`) cannot coordinate across instances.
- **Decision:** Both `PaymentRepository.RecordPaymentAsync` and `ReversalRepository.ReversePaymentAsync` execute inside PostgreSQL `READ COMMITTED` transactions acquiring row-level `FOR UPDATE` locks in canonical order: **`Students` -> `Payments` -> `BranchReceiptCounters`**. Valid paid totals and reversal status are recomputed inside the lock.
- **Alternatives Considered:** `SERIALIZABLE` isolation (`40001` retry overhead), Redis distributed locks (lease-expiry split-brain hazards), or optimistic `RowVersion` retries (pushing `409` retries onto cashiers).
- **Trade-off:** Concurrent requests for the *same* student serialize cleanly in PostgreSQL while payments for *different* students execute in parallel, deadlock-free.

---

## 5. Redis Caching Strategy & Financial Safety

- **Cached in Redis:**
  1. `ledger:branches:all` — Branch lookup list (10m TTL; invalidated on `POST /branches`).
  2. `ledger:programs:all` — Programs and current course catalog (10m TTL; invalidated on `POST /programs` and `PATCH /courses/{courseId}`).
  3. `ledger:collections:{branchId}:{yyyy-MM-dd}` — Past closed `Asia/Dhaka` collection reports (`date < todayDhaka`, 60m TTL), explicitly evicted by `RecordPaymentHandler` and `ReversePaymentHandler` for the payment's `receivedAt` business date so backdated entries or later reversals updating `IsReversed` never leave stale entries.
- **Never Cached in Redis:** Student `due`, `totalPaid`, student ledgers, current-day (`todayDhaka`) collection reports, receipt counters, or course fees read during admission (`StudentAdmissionRepository` queries PostgreSQL directly).
- **Resilience:** `RedisCacheService` catches Redis exceptions so cache outages fall back transparently to PostgreSQL.

---

## 6. Explicit Admission Branch (`branchId`) on `POST /students`

- **Decision:** Require `branchId` (`AdmissionBranchId`) on `POST /students`, auto-selected in React from the topbar active branch selector.
- **Trade-off:** Keeps cross-branch installment payments unrestricted (`Payments.BranchId` is independent of `Students.AdmissionBranchId`) while recording admission branch ownership cleanly.

---

## 7. Direct Command/Query Handlers Without MediatR

- **Decision:** Separate command and query handler interfaces/classes explicitly in `Application` and wire them in `AddApplication()`.
- **Trade-off:** Transparent stack traces, zero reflection overhead, and straightforward unit testing.

---

## 8. Normalized `Courses` + `ProgramCourses` Schema

- **Decision:** Store `Courses(Id, Name, CurrentFee, CreatedAt, UpdatedAt)`, join `Programs` and `Courses` via `ProgramCourses(ProgramId, CourseId)`, and enforce a composite FK `(ProgramId, CourseId) -> ProgramCourses(ProgramId, CourseId)` on `StudentCourses`.
- **Rationale:** Guarantees at the PostgreSQL level that admitted students can only select courses belonging to their chosen program, while allowing `PATCH /courses/{courseId}` fee updates without mutating historical `StudentCourses` snapshots.

---

## 9. Whole-Taka `bigint` Storage & Derived `Due`

- **Decision:** Store all Taka amounts as PostgreSQL `bigint` (`Int64`) integers and compute `due` dynamically from `TotalPayable - SUM(non-reversed payments)` instead of maintaining a denormalized mutable `Students.Due` column.
- **At Larger Scale:** Existing indexes (`IX_Payments_StudentId_ReceivedAt`, `UX_PaymentReversals_PaymentId`) keep queries fast; at multi-million-row scale, partitioning historical payments or maintaining transactionally updated rollups can be added cleanly.

---

## 10. Error Semantics, Future `receivedAt` Validation & Idempotency

- **Decision:**
  - Malformed input, non-positive Taka values, or invalid discount precision (`> 2` decimals / outside `0`–`100`) return **`400 Bad Request`** (RFC 7807 `ProblemDetails`).
  - Overpayment (`amount > due` or `due <= 0`) and future `receivedAt > UtcNow` return **`422 Unprocessable Entity`**.
  - Duplicate reversal, duplicate branch name/code, duplicate program name, or `Idempotency-Key` payload mismatch return **`409 Conflict`**.
  - `PaymentIdempotencyRecords` stores optional `Idempotency-Key` headers paired with a SHA-256 request hash so network retries return the original receipt without double-charging or allocating another receipt serial.

---

## 11. Advisory Lock for Branch Code Allocation (`POST /branches`)

- **Decision:** Acquire transaction-scoped advisory lock `SELECT pg_advisory_xact_lock(1001);` inside `BranchRepository.CreateWithCounterAsync` before reading existing branch codes and inserting `Branch` + `BranchReceiptCounter`, preventing race collisions on auto-assigned codes across instances.

---

## 12. Program Name & Batch Composition (`POST /programs`)

- **Decision:** `CreateProgramRequest` accepts required `name` plus optional `batch` (e.g., `"Web Development"` + `"Spring 2027 Batch"`), formatted cleanly as `"{name} - {batch}"` inside `Programs.Name` (`<= 150` chars, case-insensitively unique).

---

## 13. Deferred Optional Reporting Scope

- **Decision:** Implemented all mandatory core workflows (5 required screens + Dashboard overview, all 11 APIs, PostgreSQL row-level locking, gapless 10-digit receipts, reversals, `Asia/Dhaka` daily collection, and `scripts/load-test.mjs` benchmark script). Program-wise branch due breakdown reporting (`GET /branches/{branchId}/due-report`) was deferred as optional scope.
