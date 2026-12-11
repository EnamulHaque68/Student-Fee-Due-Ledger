# Architectural & Design Decisions (`DECISIONS.md`)

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 1–4)  
**Phase:** Phase 02 — System Architecture & Database Design

> Per `docs/assignment-brief.pdf` (p.1 §1.1, p.1 §1.2, p.4 §1.7), where the specification leaves room for interpretation, every decision, its rationale, trade-offs, and production-scale considerations are documented here. Consequential decisions flagged with **[CONFIRM]** are presented for explicit user sign-off before Phase 03 implementation.

---

## DEC-01: 10-Digit Branch Receipt Structure (`2-digit branch + 8-digit sequence`) **[CONFIRM]**
- **Brief Ambiguity:** PDF p.3 requires 10-digit, branch-identifiable, sequential, gapless receipts, without specifying how many digits encode the branch vs sequence.
- **Decision:** Use **`BB` (2 digits, `01`–`99`) + `SSSSSSSS` (8 digits, `00000001`–`99999999`)**, e.g. `0100000001`. `POST /branches` auto-assigns the next sequential code if omitted, or validates an optional explicit 2-digit code (`01`–`99`).
- **Alternatives Considered:** `3-digit branch (001–999) + 7-digit sequence (0000001–9999999)`.
- **Trade-off:** `2+8` supports 99 branches and ~100M receipts per branch (virtually inexhaustible per branch), whereas `3+7` supports 999 branches and ~10M receipts/branch. Since an IT training institute in Bangladesh operates tens of branches with high transaction volume, `2+8` gives generous per-branch headroom.
- **Production Change:** If expansion exceeds 99 branches, migrate new branches to a 3-digit prefix or alphanumeric/12-digit receipt format if policy permits.

---

## DEC-02: Gapless Receipt Counter via `BranchReceiptCounters` Row Lock (Not PostgreSQL `SEQUENCE`)
- **Brief Requirement:** Zero skipped receipt numbers even under concurrency or failed transactions.
- **Decision:** Store per-branch sequence state in `BranchReceiptCounters(BranchId, LastSequence, UpdatedAt)` and increment via transactional `UPDATE ... RETURNING "LastSequence"` **after** validating student lock, `receivedAt`, and `amount <= due`.
- **Alternatives Considered:** PostgreSQL `SEQUENCE` (`nextval()`), Redis `INCR`, or `MAX(ReceiptNumber) + 1`.
- **Trade-off:** A `BranchReceiptCounters` row lock serializes final receipt issuance within a single branch, slightly limiting per-branch receipt commit concurrency compared to lock-free `SEQUENCE`. However, because the counter lock is acquired at the very end of the transaction and held only for microseconds, a single branch easily sustains hundreds of payments/minute while guaranteeing **zero gaps** on rollback.
- **Production Change:** Monitor `BranchReceiptCounters` lock wait metrics; keep transactions strictly free of external I/O.

---

## DEC-03: Course-Wise Discount Allocation via Largest Remainder Method **[CONFIRM]**
- **Brief Ambiguity:** PDF p.2 requires displaying *course-wise fee, discount, and payable* upon admission save, while PDF p.3 defines `totalDiscount = round(totalFee * discountPercent / 100)` (`MidpointAwayFromZero`, whole Taka). Independent per-course rounding can differ from `totalDiscount` by ±1+ Taka.
- **Decision:** Compute authoritative `totalDiscount` from `totalFee` using `MidpointRounding.AwayFromZero`, then allocate whole-Taka discounts across selected courses using the **Largest Remainder (Hamilton) Method** (`(remainder DESC, CourseId ASC)`), ensuring `SUM(courseDiscounts) == totalDiscount` and `SUM(coursePayables) == totalPayable`.
- **Alternatives Considered:** Independent per-course rounding (violates PDF p.3 total discount rule) or displaying only total discount (violates PDF p.2 course-wise discount UI).
- **Trade-off:** Two identically priced courses with `.5` remainder receive e.g. `158` and `157` instead of both `158`, which is mathematically required so the invoice lines sum exactly to the total.

---

## DEC-04: Cross-Instance Concurrency via PostgreSQL `READ COMMITTED` + `FOR UPDATE` Lock Ordering
- **Brief Requirement:** Multiple backend instances run concurrently; prevent concurrent overpayment and concurrent payment/reversal races on the same student.
- **Decision:** Acquire `SELECT ... FOR UPDATE` on `Students` first inside PostgreSQL `READ COMMITTED` transactions for **both** `RecordPayment` and `ReversePayment`, recompute `due = TotalPayable - SUM(non-reversed payments)` inside the lock, and enforce canonical lock order `Students -> Payments -> BranchReceiptCounters`.
- **Alternatives Considered:** `SERIALIZABLE` isolation (causes `40001` retry storms under load), Redis distributed locks (Redlock adds failure modes if lease expires mid-DB-commit), or optimistic concurrency `RowVersion` (causes frequent HTTP 409 retries for cashiers instead of clean queueing).
- **Trade-off:** Concurrent requests for the *same* student serialize at the DB row level (a single student rarely has >2 simultaneous cashiers), while requests for *different* students run fully in parallel.

---

## DEC-05: What Is Stored in Redis (Catalogs & Closed Past-Day Reports Only) **[CONFIRM]**
- **Brief Requirement:** *"Redis-এ কী রাখবেন, সেটা আপনার সিদ্ধান্ত। কারণ DECISIONS.md-এ লিখুন।"*
- **Decision:** Cache ONLY:
  1. `ledger:branches:all` (TTL 10m, invalidated on `POST /branches`)
  2. `ledger:programs:all` (TTL 10m, invalidated on `POST /programs` & `PATCH /courses/{courseId}`)
  3. `ledger:collections:{branchId}:{yyyy-MM-dd}` **strictly for past closed `Asia/Dhaka` dates** (`date < todayDhaka`, TTL 60m; never changes once the day ends per PDF p.3).
- **What Is NEVER Cached in Redis:** Student `due`, `totalPaid`, student ledgers, current-day collection reports, or receipt counters.
- **Rationale & Trade-off:** Caching mutable balances introduces stale-read overpayment hazards across instances. Caching read-heavy catalog data and immutable historical reports accelerates UI navigation & reporting with zero financial risk, and degrades gracefully to PostgreSQL if Redis drops.
- **Production Change:** In multi-region/high-read scale, add Redis Sentinel/Cluster and optional pub/sub key-invalidation notifications; keep PostgreSQL as financial source of truth.

---

## DEC-06: Requiring `branchId` on `POST /students` (Admission Branch) **[CONFIRM]**
- **Brief Ambiguity:** Students can pay at any branch, and Bonus 1 asks for *"একটা branch-এ ভর্তি হওয়া সব student-এর মোট due"* (total due of students admitted in a branch).
- **Decision:** Include `branchId` (`AdmissionBranchId`) in `POST /students`, automatically populated in the React UI from the cashier's active branch dropdown.
- **Trade-off:** Enables both Bonus Branch Due Report and admission-branch auditing while preserving cross-branch payment capability (`Payments.BranchId` is independent of `Students.AdmissionBranchId`).

---

## DEC-07: Lightweight CQRS Without MediatR
- **Decision:** Separate `Commands/` and `Queries/` handlers in `Application` without third-party mediator libraries.
- **Trade-off:** Slightly more explicit DI registrations in `AddApplication()`, in exchange for transparent stack traces, zero reflection overhead, and strict compile-time dependency clarity.

---

## DEC-08: `Courses` + `ProgramCourses` Normalization Alongside `PATCH /courses/{courseId}`
- **Decision:** `Courses` stores `Id`, `Name`, `CurrentFee`; `ProgramCourses` joins `Programs` and `Courses` (`PK(ProgramId, CourseId)`), and `StudentCourses` has a composite FK `(ProgramId, CourseId) -> ProgramCourses(ProgramId, CourseId)`.
- **Rationale:** Satisfies normalized 3NF schema design, enforces at the PostgreSQL level that students can only enroll in courses belonging to their program, and keeps `PATCH /courses/{courseId}` clean and direct.

---

## DEC-09: Whole-Taka `bigint` Storage & Computed `Due`
- **Decision:** Store all Taka amounts as PostgreSQL `bigint` (`Int64`), compute `due` dynamically inside transactions/queries from `TotalPayable - SUM(non-reversed payments)` rather than storing a mutable `Due` column on `Students`.
- **Rationale:** Prevents denormalization drift between `Students`, `Payments`, and `PaymentReversals`.
- **Production Change:** At multi-million-row scale, add an indexed materialized summary or `Payments(StudentId)` covering index; for tens/hundreds of thousands of records, indexed aggregation is sub-millisecond.

---

## DEC-10: Error Handling, Future `receivedAt`, and Idempotency
- **Decision:**
  - `receivedAt > utcNow` returns **`422 Unprocessable Entity`** (domain rule violation alongside `amount > due`), while malformed payloads/discount scale > 2 return **`400 Bad Request`** (RFC 7807 `ProblemDetails`).
  - Frontend prevents rapid double-clicks with synchronous `useRef` + `isSubmitting` button locks.
  - Extra `IdempotencyRecords` table is omitted from core Phase 2 schema to avoid unnecessary bloat unless requested; optional `Idempotency-Key` support can be added cleanly later if network-retry idempotency is prioritized.

---

## DEC-11: Optional Bonus Scope **[CONFIRM]**
- **Decision Designed:** Phase 2 includes contracts and schema support for **Bonus 1** (`GET /branches/{branchId}/due-report`) and **Bonus 2** (load test script + README results). Please confirm whether to build both bonus features alongside the mandatory core in Phases 07/11/12.

---

## DEC-12: Advisory Lock for Cross-Instance Branch Code Allocation (`POST /branches`)
- **Problem:** When multiple backend instances concurrently execute `POST /branches` without an explicit `code`, reading existing codes and picking the next `01`–`99` slot without serialization would cause race-condition `UX_Branches_Code` failures.
- **Decision (Phase 05):** Acquire PostgreSQL `SELECT pg_advisory_xact_lock(1001)` inside the `CreateWithCounterAsync` transaction before querying used codes and inserting `Branch` + `BranchReceiptCounter`.
- **Trade-off:** Branch creation is infrequent admin setup, so serializing branch creation via a transaction-scoped advisory lock has zero runtime impact on payment throughput while guaranteeing conflict-free auto-assigned branch codes across all instances.

---

## DEC-13: Program Name + Optional Batch Composition (`POST /programs`)
- **Context:** Phase 06 asks for Program Name + Batch Information while keeping the approved `Programs` table (`Id`, `Name`, `CreatedAt`) and PDF p.1 example `"Web Development - Spring 2027 Batch"`.
- **Decision (Phase 06):** Accept optional `batch` alongside `name` on `CreateProgramRequest` (and separate inputs on the Setup UI). When `batch` is provided, compose `"{name} - {batch}"` cleanly into `Programs.Name` (validated <= 150 chars and unique case-insensitively).
- **Trade-off:** Avoids unnecessary schema migration while preserving both structured batch entry in the UI and clean API compatibility when callers pass full `name` directly.
