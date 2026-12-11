# Risk Analysis & Mitigation Strategy — Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 1–4)  
**Phase:** Phase 01 — Requirement Analysis & Project Understanding

---

## 1. Risk Matrix Summary

| Risk ID | Risk Area | Severity | Likelihood | Primary Mitigation |
|---|---|---|---|---|
| **RSK-01** | Receipt number gaps or duplicates | Critical | High (if naive `SEQUENCE`) | Transactional `BranchReceiptCounters` row lock (`FOR UPDATE`), never PostgreSQL `SEQUENCE` |
| **RSK-02** | Concurrent overpayment across instances | Critical | High | PostgreSQL `SELECT ... FOR UPDATE` on `Students` row + in-TX due recomputation |
| **RSK-03** | Deadlocks under mixed lock ordering | High | Medium | Enforce strict global lock acquisition order (`Students` -> `Payments` -> `BranchReceiptCounters`) |
| **RSK-04** | UI double-click / retry duplicate payments or reversals | High | High | In-flight UI button disable + DB uniqueness (`PaymentReversals`) + optional idempotency key |
| **RSK-05** | Reversal race conditions (double reverse / concurrent payment+reverse) | Critical | Medium | Student row lock + unique constraint on `PaymentReversals(PaymentId)` returning HTTP `409` |
| **RSK-06** | `Asia/Dhaka` timezone boundary errors | High | High | Store UTC `timestamptz`, compute day boundaries explicitly in `Asia/Dhaka` (UTC+6), format in UI with `Asia/Dhaka` |
| **RSK-07** | Discount rounding & course-wise allocation drift | High | Medium | Integer `decimal` arithmetic, `MidpointRounding.AwayFromZero`, largest-remainder allocation |
| **RSK-08** | Cross-branch reversal misattribution | High | Medium | Attribute reversal to `Payment.BranchId` (original payment branch), never UI's currently active branch |
| **RSK-09** | Stale Redis cache corrupting due or reports | Critical | Medium | Never cache authoritative student due or receipt counters in Redis; cache catalogs/immutable past days only |
| **RSK-10** | Course fee updates mutating past students | Critical | Medium | Immutable fee/discount/payable snapshot copied into `Students` and `StudentCourses` at admission |
| **RSK-11** | Confidential PDF leaked to public repo | High | Medium | Never commit `docs/assignment-brief.pdf` or raw brief files to the public GitHub repository |

---

## 2. Detailed Risk Analysis

### RSK-01: Receipt Number Gaps & Duplicates
- **Cause:**
  1. Using a PostgreSQL `SEQUENCE` or `IDENTITY`: PostgreSQL sequences do not roll back when a transaction aborts (e.g., HTTP `422` overpayment or validation failure), permanently leaving a skipped number—flagged as embezzlement in financial audits (PDF p.3).
  2. Reading `MAX(receipt_number) + 1` without row locking across multiple app instances produces duplicate receipt numbers under concurrent load.
  3. Incrementing counter before all validations (`amount <= due`, valid `receivedAt`) could waste numbers if not rolled back inside the same ACID transaction.
- **Impact:** Audit failure, receipt collisions, or HTTP 500 crashes under peak admission traffic.
- **Planned Mitigation (Phase 2 & Phase 6):**
  - Maintain a dedicated `BranchReceiptCounters` row per branch inside PostgreSQL.
  - Acquire `SELECT ... FOR UPDATE` on the branch's counter row **only after** validating student lock, `receivedAt`, and `amount <= due`, inside the same database transaction as the `INSERT INTO Payments`.
  - Add a `UNIQUE` index on `Payments(ReceiptNumber)` as a hard database safety net.
  - If anything fails, the entire transaction rolls back, reverting the counter increment with zero gaps.
  - Lock `BranchReceiptCounters` **after** `Students` to minimize hold time on the branch-wide counter row and prevent deadlocks.

### RSK-02: Concurrent Overpayment Across Multiple Application Instances
- **Cause:** Two cashiers at different counters (hit across different backend instances) read `due = 5000` simultaneously and both submit `amount = 4000`, resulting in `totalPaid = 8000` (`due = -3000`). In-memory `.NET` locks (`SemaphoreSlim`) fail completely across multiple instances.
- **Impact:** Negative student due, violation of mandatory `422` overpayment rule.
- **Planned Mitigation (Phase 2 & Phase 6):**
  - Begin a PostgreSQL `READ COMMITTED` transaction and execute `SELECT ... FROM "Students" WHERE "Id" = @id FOR UPDATE` first.
  - Inside that lock, query `SUM("Amount")` of non-reversed payments and recompute `due = TotalPayable - TotalPaid`.
  - Reject with HTTP `422` if `amount > due`.

### RSK-03: Lock Contention & Deadlock Risk
- **Cause:** If Payment acquires `Students` lock then `BranchReceiptCounters` lock, while another flow locks `BranchReceiptCounters` then `Students` (or `Payments`), PostgreSQL will throw `40P01` deadlock errors. Also, holding `BranchReceiptCounters` lock across slow operations bottlenecks the whole branch.
- **Impact:** Failed requests or unnecessary retries during peak admission season ("hundreds of payments per minute").
- **Planned Mitigation (Phase 2 & Phase 6):**
  - Enforce a strict total lock ordering across all transactions:
    1. `Students` (`FOR UPDATE`)
    2. `Payments` (when reversing, `FOR UPDATE`)
    3. `BranchReceiptCounters` (`FOR UPDATE`, acquired last so held only for the final `UPDATE` + `INSERT`).
  - Keep transactions strictly DB-only (no external HTTP/Redis calls inside the DB lock!).

### RSK-04: Duplicate Submissions (Double-Click & Network Retries)
- **Cause:** A cashier rapidly clicks `"টাকা নাও"` or `"Reverse"` twice, or a flaky counter Wi-Fi triggers an HTTP retry after the server already committed.
- **Impact:** Duplicate payments (or second reversal triggering unexpected error) for the same physical cash handover.
- **Planned Mitigation:**
  - **UI (Phase 11):** Disable submit buttons immediately on first click (`isSubmitting` state / ref lock) until the request settles; show loading indicator.
  - **Backend Reversal:** Enforce 1-to-1 `PaymentReversals` unique constraint returning `409` on repeat.
  - **Backend Payment (Proposed for Phase 2):** Consider optional `Idempotency-Key` support if desired, while ensuring genuine sequential partial payments by a cashier remain effortless.

### RSK-05: Reversal Race Conditions
- **Cause:**
  1. Two cashiers click Reverse on the same payment simultaneously -> both check `not reversed`, both try to insert reversal.
  2. Cashier A collects a payment of `5000` (which consumes remaining due) at the exact millisecond Cashier B reverses a prior `5000` payment on the same student.
- **Impact:** Duplicate reversal rows (`500` instead of `409`), or stale `due` calculation.
- **Planned Mitigation:**
  - Always acquire the `Students` row lock (`FOR UPDATE`) in **both** Payment and Reversal endpoints so operations on the same student execute serially across all instances.
  - Enforce `UNIQUE (PaymentId)` on `PaymentReversals`; return HTTP `409 Conflict` if already reversed.

### RSK-06: Timezone & Business Date Drift (`Asia/Dhaka`)
- **Cause:**
  1. Server runs in UTC (typical Linux/Docker container) and uses `DateTime.Today` or PostgreSQL `DATE(received_at)` without timezone conversion, shifting `00:00–05:59 +06:00` payments into the previous UTC day.
  2. Frontend uses browser local timezone (`Date.toLocaleString()` without `timeZone: 'Asia/Dhaka'`), displaying wrong dates/times when cashier/evaluator is outside Bangladesh.
  3. Future `receivedAt` check fails or wrongly rejects valid Dhaka timestamps due to missing offset awareness.
- **Impact:** Daily cash reconciliation mismatch; failed `Asia/Dhaka` requirement (PDF p.3 §1.5).
- **Planned Mitigation:**
  - Store all timestamps in PostgreSQL as `timestamp with time zone` (UTC).
  - Backend converts `YYYY-MM-DD` in `GET /branches/{branchId}/collections?date=YYYY-MM-DD` into `[startUtc, endUtc)` using `TimeZoneInfo.FindSystemTimeZoneById("Asia/Dhaka")` (with cross-platform fallback `"Bangladesh Standard Time"` on Windows).
  - Validate `receivedAtUtc <= DateTimeOffset.UtcNow`.
  - Frontend uses `Intl.DateTimeFormat(..., { timeZone: 'Asia/Dhaka' })` exclusively for all date/time formatting and date picker defaults.

### RSK-07: Discount Rounding & Course-wise Allocation Discrepancies
- **Cause:**
  1. Using IEEE-754 `double`/`float` for `totalFee * discountPercent / 100` can turn exact `.5` into `87.49999999999999`, rounding down instead of up (`88`).
  2. Rounding each course's discount separately can sum to ±1 Taka different from `round(totalFee * discountPercent / 100)`.
- **Impact:** Course-wise payables fail to sum to `totalPayable`, violating accounting invariance.
- **Planned Mitigation:**
  - Perform all percentage multiplication in C# `decimal` (`Math.Round(value, 0, MidpointRounding.AwayFromZero)`).
  - Compute authoritative `totalDiscount` on `totalFee`, then allocate integer discounts across selected courses (e.g., Largest Remainder Method) so `SUM(courseDiscount) == totalDiscount` and `SUM(coursePayable) == totalPayable`. (Confirmed in Phase 2 `DECISIONS.md`.)

### RSK-08: Cross-Branch Payment vs Reversal Branch Attribution
- **Cause:** Student admits at Branch A, pays at Branch B, and later a cashier whose top dropdown is set to Branch C (or Branch A) reverses that payment. If the reversal is attributed to the UI's currently selected branch instead of `payment.BranchId`, Branch B's cash ledger never balances.
- **Impact:** Broken branch cash reconciliation (violates PDF p.3: *"Reversal গোনা হবে যেদিন reverse করা হয়েছে সেদিনে, মূল payment-এর branch-এ"*).
- **Planned Mitigation:** `PaymentReversals` and collection queries strictly join/filter by `Payments.BranchId` (the original payment's branch), ignoring any branch header/dropdown on reversal requests.

### RSK-09: Stale Redis Cache Corrupting Financial State
- **Cause:** Caching `student.Due` or receipt counters in Redis leads to race conditions where cache invalidation lags behind DB commits across instances.
- **Impact:** Overpayment or stale ledger display.
- **Planned Mitigation:** Never cache student balances, `due`, or receipt counters in Redis. Restrict Redis to non-authoritative read-through catalog data (`branches`, `programs`) and/or immutable historical collection reports, with explicit invalidation and graceful fallback if Redis is temporarily unavailable.

### RSK-10: Historical Fee Mutation After Course Price Update
- **Cause:** Computing student `totalFee` dynamically via JOIN to `Courses.Fee` instead of snapshotting at admission.
- **Impact:** Updating a course fee alters past students' payable and due amounts (explicit violation of PDF p.3 §1.5).
- **Planned Mitigation:** Persist `Fee`, `AllocatedDiscount`, and `Payable` per `StudentCourse` and `TotalFee`, `TotalDiscount`, `TotalPayable` on `Students` at admission time. Never join `Courses.Fee` when computing student due.

### RSK-11: Public Exposure of Confidential Assignment PDF
- **Cause:** Committing `docs/assignment-brief.pdf` into the public GitHub repository.
- **Impact:** Violates PDF p.4 §2 (*"Assignment-এর এই PDF public করবেন না, কারো সাথে share-ও করবেন না"*).
- **Planned Mitigation:** Keep `assignment-brief.pdf` out of the repository (and add `docs/assignment-brief.pdf` / `*.pdf` to `.gitignore` once git is initialized in Phase 3).
