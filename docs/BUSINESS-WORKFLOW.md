# Business Workflow — Student Fee & Due Ledger

---

## 1. Actors & Operational Context

| Actor | Role in System | Authentication / Branch Context |
|---|---|---|
| **Admin** | Creates branches, creates programs with courses, and updates course fees. | No login required; operates from Setup Management. |
| **Cashier** | Admits students, collects fee payments (in installments across any branch), reverses erroneous payments, views student ledger, and reconciles daily collections. | No login required; selects active branch from a persistent top-level branch dropdown on the UI so recorded payments are attributed to that branch. |
| **Student** | Enrolls at a branch into one program with one or more courses, receives an optional admission discount, and pays fees in one or more installments at any branch counter. | Tracked via ledger records. |

> Multiple cashiers work concurrently inside a branch, and during peak admission windows payments arrive across multiple application instances. Every operation is exposed through the React UI without requiring Postman or direct database queries.

---

## 2. End-to-End Business Process Flow

```
[1. Branch Setup]
       │
       ▼
[2. Program Setup] ──► [3. Course Setup & Fee Updates]
       │                        │
       └───────────┬────────────┘
                   ▼
        [4. Student Admission] (Select Branch, Program, >=1 Courses, Discount %)
                   │
                   ▼
        [5. Fee Calculation & Immutable Snapshot]
            (Total Fee, MidpointAwayFromZero Discount, Total Payable;
             Future course fee changes do NOT affect existing students)
                   │
                   ▼
        [6. Payment Collection] (At ANY branch via top dropdown;
            optional receivedAt <= now; Due >= Amount check;
            Student row lock prevents concurrent overpayment)
                   │
                   ▼
        [7. Gapless 10-Digit Branch Receipt Generation]
            (Branch-identifiable, sequential, zero gaps/duplicates
             even on rollback/failure or multi-instance load)
                   │
         ┌─────────┴─────────┐
         ▼                   ▼
[8. Payment Reversal]   [9. Daily Collection Report]
 (Reason required;       (Branch + Asia/Dhaka date YYYY-MM-DD;
  once only -> 409;       Payments counted on receivedAt Dhaka date;
  receipt never reused;   Reversals counted on reversal Dhaka date
  never delete/edit)      in ORIGINAL payment's branch)
```

---

## 3. Detailed Step-by-Step Workflow

### Step 1 — Branch Setup
- **Trigger:** Admin opens **Setup (Admin)** screen to onboard a physical training center branch.
- **Action:** Submits branch creation via `POST /branches` (and loads branches via `GET /branches`).
- **Outcome:** Branch becomes selectable in the top-level cashier branch dropdown, eligible as an admission branch, payment collection branch, and collection report target, with its own branch-specific 10-digit receipt series.

### Step 2 — Program Setup
- **Trigger:** Admin creates an academic program/batch (e.g., `"Web Development - Spring 2027 Batch"`).
- **Action:** Creates program together with its constituent courses and initial whole-Taka fees via `POST /programs`.
- **Outcome:** Program and its courses appear in `GET /programs` and become available on the Student Admission screen.

### Step 3 — Course Setup & Fee Updates
- **Trigger:** Admin updates the fee of an existing course (e.g., Frontend, Backend, Database) for future admissions.
- **Action:** Updates course fee via `PATCH /courses/{courseId}` with a whole-Taka amount.
- **Critical Rule:** Updating a course's current fee affects **only future admissions**. Previously admitted students retain their historical fee, discount, payable, and due snapshots unchanged.

### Step 4 — Student Admission
- **Trigger:** A student visits a branch counter to enroll in a program.
- **Action:** Cashier/staff selects the active branch, enters Student Name and Mobile number, selects one Program, selects **one or more Courses** belonging to that program, and enters an optional `discountPercent` (`0` to `100`, max `2` decimal places). Submitted via `POST /students`.
- **Validation:** Required student details, valid branch and program, at least one course belonging to the selected program, valid discount range and precision.
- **Outcome:** System creates the student enrollment and displays course-wise fee, discount, and payable amounts immediately after saving.

### Step 5 — Fee Calculation & Immutable Snapshot
- **Calculation Rules:**
  1. All monetary values are integer whole Taka (no fractional Taka stored or charged).
  2. `totalFee` = sum of current fees of selected courses at the exact moment of admission.
  3. `totalDiscount = round(totalFee × discountPercent / 100)` using **MidpointAwayFromZero** (`.5` rounds up, e.g., `87.5` -> `88`).
  4. `totalPayable = totalFee - totalDiscount`.
  5. Course-wise fee, discount, and payable are captured in an **immutable snapshot** (`StudentCourses` / student ledger fields) so later `PATCH /courses/{courseId}` changes never alter existing students.
  6. Initial `due = totalPayable` (since `totalPaid = 0`).

### Step 6 — Payment Collection
- **Trigger:** Student pays full or partial fee at **any branch counter** (may differ from admission branch).
- **Action:** Cashier verifies their active branch in the top dropdown, navigates to **Student List** (search by name or mobile) -> **Student Details**, fills the `"টাকা নাও"` (Take Payment) form with a whole-Taka `amount` (`> 0`) and optional `receivedAt` timestamp, and clicks submit (`POST /students/{studentId}/payments`).
- **Concurrency & Financial Checks:**
  1. Reject future `receivedAt` (comparing against current time; business date evaluated in `Asia/Dhaka`).
  2. Acquire cross-instance pessimistic lock on the student record so concurrent payments or reversals for the same student serialize cleanly.
  3. Recompute `due = totalPayable - SUM(non-reversed payments)` inside the database transaction.
  4. If `amount > due`, abort transaction and return **HTTP 422** (no payment created, no receipt number consumed).
  5. UI prevents duplicate submission on rapid double-click.

### Step 7 — Gapless 10-Digit Branch-Specific Receipt
- **Trigger:** Payment validation passes inside the payment transaction.
- **Rules:**
  1. Every receipt number is **exactly 10 digits**.
  2. The receipt number encodes the **collecting branch** (selected in top dropdown) so auditors/cashiers can identify the branch from the receipt number alone.
  3. Receipt numbers are strictly sequential per branch with **zero gaps** and **zero duplicates**, even under high concurrency across multiple app instances or when other payment transactions fail/roll back (`422`, validation error, DB error).
  4. Counter increments must participate in the same ACID database transaction (not an ordinary PostgreSQL `SEQUENCE`, which leaks numbers on rollback).
  5. Reversed payment receipt numbers are permanently retired and **never reassigned**.

### Step 8 — Payment Reversal & Audit Trail
- **Trigger:** Cashier discovers an error (wrong student, wrong amount) after payment was recorded.
- **Action:** On **Student Details**, cashier clicks `"Reverse"` next to the payment and enters a mandatory reversal reason (`POST /payments/{paymentId}/reversal`).
- **Rules:**
  1. Payments are immutable—never deleted or edited.
  2. Double-clicking `"Reverse"` must not create more than one reversal; server enforces at most **one reversal per payment**, returning **HTTP 409** on duplicate reversal attempts.
  3. Acquire lock on the student (and payment) inside transaction so concurrent payment/reversal operations on the same student do not race.
  4. Reversal increases the student's remaining `due` automatically because `due = totalPayable - SUM(non-reversed payments)`.
  5. Original payment keeps its 10-digit receipt number permanently for auditability.

### Step 9 — Daily Collection Report & Cash Reconciliation
- **Trigger:** At end of day (or anytime), branch cashier/manager reconciles cash on the **Daily Collection** screen (`GET /branches/{branchId}/collections?date=YYYY-MM-DD`).
- **Business Date & Attribution Rules:**
  1. Every day boundary (`YYYY-MM-DD`) is strictly **Bangladesh Time (`Asia/Dhaka`, UTC+6)**, regardless of server timezone or cashier browser timezone.
  2. **Payments** are counted on the `Asia/Dhaka` date of their `receivedAt`, in the collecting branch.
  3. **Reversals** are counted on the `Asia/Dhaka` date when the reversal occurred (`reversedAt`), in the **original payment's branch** (even if a cashier currently has a different branch selected or reverses on a subsequent day).
  4. **Historical Immutability:** Reversing a payment on Day `D+k` deducts from Day `D+k`'s report, never modifying Day `D`'s historical collection report.

---

## 4. Reporting Extensions & Load Verification

1. **Branch Due Aggregation:** Reports can aggregate outstanding `due` balances per branch and program from the student ledger without altering historical snapshots.
2. **Load Verification:** An automated load script ([`load-test.mjs`](../scripts/load-test.mjs)) simulates concurrent admissions and payments against a running API + PostgreSQL + Redis stack.
