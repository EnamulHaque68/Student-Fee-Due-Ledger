# System Requirements Specification — Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 1–4)  
**Phase:** Phase 01 — Requirement Analysis & Project Understanding

> **Notation Convention:**  
> - **[PDF]** indicates a requirement explicitly mandated by `docs/assignment-brief.pdf`.  
> - **[STACK]** indicates a stack/architecture constraint specified in the project directive (`.NET 8+`, Clean Architecture, EF Core, PostgreSQL, Redis, React 18+ / TypeScript / Vite).  
> - **[PROPOSED]** indicates schema fields, HTTP status codes, or design details proposed where the PDF is intentionally silent; these are NOT PDF mandates and require Phase 2 confirmation.

---

## 1. Functional Requirements — UI Screens (Task 3)

### 1.0 Global UI & Navigation Requirements ([PDF] p.2 §1.3, p.3 §1.5)
- **No Authentication:** Login is not required (`Login লাগবে না`).
- **Top Branch Selector Dropdown:** Persistent dropdown at the top of the page where the cashier selects their active branch. Every payment recorded uses this selected branch as the collecting branch.
- **Full UI Completeness:** Every operation (setup, admission, listing/search, payments, reversals, daily collection report) must be executable via the React UI without Postman or direct DB access.
- **Bangladesh Timezone Display:** All dates and timestamps in the UI must render in Bangladesh Standard Time (`Asia/Dhaka`, UTC+6), regardless of the cashier's local machine/browser timezone.
- **Double-Click / Duplicate Submission Guard:** Rapidly double-clicking `"টাকা নাও"` (Take Payment) or `"Reverse"` must never trigger more than one payment or reversal.
- **User-Understandable Error Handling:** Any error (overpayment exceeding due, invalid input, duplicate reversal, server unreachable/offline) must be rendered as a clear human-readable message in the UI. Blank pages or console-only errors are prohibited.
- **Usability Priority:** Visual polish is secondary to correctness, reliability, and ease of use.

---

### 1.1 Screen 1: Setup (Admin) ([PDF] p.2 §1.3)
- **Purpose:** Manage branches, create programs with courses, and update existing course fees.
- **Sections / Fields:**
  1. **Create Branch:**
     - Branch Name (text, required).
     - *[PROPOSED]* Branch Code / Numeric Identifier (if admin-supplied vs system-assigned; see §5 Ambiguity A2).
  2. **Create Program with Courses:**
     - Program Name (text, required, e.g., `"Web Development - Spring 2027 Batch"`).
     - Dynamic Course Rows (at least 1 course required):
       - Course Name (text, required, e.g., Frontend, Backend, Database).
       - Course Fee (whole-Taka integer, required, `> 0` or `>= 0`; see §5).
  3. **Update Course Fee:**
     - List of existing programs and their courses with current fee.
     - Editable Fee input per course + Save/Update action.
- **Actions:** Submit Create Branch (`POST /branches`), Submit Create Program (`POST /programs`), Update Course Fee (`PATCH /courses/{courseId}`).
- **Validations:**
  - Non-empty names; whole-Taka integer course fees (no decimals); non-empty course list on program creation.
- **Error States:**
  - Validation errors inline/banner; server/network failures displayed clearly without clearing user input or crashing page.
- **Expected Outcomes:**
  - Newly created branch immediately appears in the top-level Branch Dropdown and branch list.
  - Newly created program & courses immediately appear in Program list and Student Admission screen.
  - Updating a course fee updates future admissions only; displays confirmation without altering historical student ledgers.

---

### 1.2 Screen 2: Student Admission / ভর্তি ([PDF] p.2 §1.3)
- **Purpose:** Admit a student into one program with one or more courses and optional percentage discount, then immediately show the calculated fee breakdown.
- **Fields:**
  - Active Branch context (from top dropdown or explicit Admission Branch selector; see §5 Ambiguity A3).
  - Student Name (text, required).
  - Mobile Number (text, required).
  - Program (dropdown/select, required).
  - Courses (multi-select checkboxes/list filtered to selected Program; at least 1 course required).
  - Discount `%` (numeric, optional defaulting to `0`; `0` to `100`, max `2` decimal places).
- **Actions:**
  - Select Program -> loads/filters courses and their current fees.
  - Live preview *(optional helper)* + Save / Admit button (`POST /students`).
- **Validations:**
  - Name and mobile required; program selected; `>= 1` course selected; `0 <= discountPercent <= 100` with at most 2 decimal places.
- **Error States:**
  - Inline field validation messages; API `400`/`422` errors or server offline messages displayed clearly; duplicate-submit guard while request is in flight.
- **Expected Outcomes:**
  - Upon save, displays the persisted **course-wise fee, discount, and payable**, along with total fee, total discount, and total payable, plus a link/navigation to Student Details or Student List.

---

### 1.3 Screen 3: Student List / Student তালিকা ([PDF] p.2 §1.3)
- **Purpose:** View all admitted students with their financial summary and search by name or mobile.
- **Fields / Controls:**
  - Search input (searches by Student Name or Mobile number).
  - Table/List columns: Student Name, Mobile *(recommended)*, Program, Total Payable (BDT), Total Paid / জমা (BDT), Due (BDT), and action link to open Student Details.
- **Actions:**
  - Load students (`GET /students`, optionally with search query parameter or client/server filtering).
  - Click a student row / `"Details"` action to navigate to Screen 4 (Student Details).
- **Validations:** Safe handling of empty search results and whitespace trimming.
- **Error States:** API/network failure shows clear retryable error banner (never blank screen).
- **Expected Outcomes:** Accurate summary figures matching `due = totalPayable - sum(non-reversed payments)` in whole Taka.

---

### 1.4 Screen 4: Student Details ([PDF] p.2 §1.3, p.3 §1.5)
- **Purpose:** Inspect complete student ledger (course breakdown, totals, payments, reversals), collect new payments, and reverse mistaken payments.
- **Displayed Information:**
  - Student header (Name, Mobile, Program, Admission Branch).
  - **Course-wise breakdown:** Course Name, Fee (snapshot), Discount, Payable.
  - **Totals:** Total Fee, Total Discount, Total Payable, Total Paid (জমা), Due.
  - **Payment & Reversal History:** Receipt Number (10 digits), Collecting Branch, Amount, `receivedAt` (in `Asia/Dhaka`), Status (`Active` / `Reversed`), and Reversal details (`reversedAt` in `Asia/Dhaka`, Reason) if reversed.
- **"টাকা নাও" (Take Payment) Form:**
  - `Amount` (whole-Taka positive integer, required).
  - `Payment Time / receivedAt` (optional datetime input; interpreted/shown in `Asia/Dhaka`, defaults to current server time if omitted).
  - Submit button (`"টাকা নাও"`), disabled while in-flight to prevent rapid double-click creating duplicate payments.
- **Payment Reversal Action:**
  - `"Reverse"` button next to each non-reversed payment.
  - Mandatory Reversal Reason input (modal or inline confirmation).
  - Confirm Reverse button disabled while in-flight to prevent double-submission.
- **Validations:**
  - Payment amount must be whole Taka `> 0`; `receivedAt` cannot be in the future; reversal reason cannot be empty.
- **Error States:**
  - Overpayment (`HTTP 422`): user-friendly message explaining amount exceeds current due (especially if another cashier collected concurrently) and refreshing ledger.
  - Duplicate reversal (`HTTP 409`): user-friendly message stating payment was already reversed and refreshing ledger.
  - Future `receivedAt` / validation errors / server unreachable: clear message shown in UI.
- **Expected Outcomes:**
  - Successful payment generates a 10-digit branch-specific receipt, updates total paid & due, and displays the new payment row.
  - Successful reversal marks payment reversed, preserves its receipt number, records reversal reason & timestamp, and restores due.

---

### 1.5 Screen 5: Daily Collection / দৈনিক Collection ([PDF] p.2 §1.3, p.3 §1.5)
- **Purpose:** Show daily cash collection and reversal summary for a selected branch and `Asia/Dhaka` business date (`YYYY-MM-DD`).
- **Fields / Controls:**
  - Branch selector (defaults to active top-bar branch or selectable branch).
  - Date picker (`YYYY-MM-DD`, defaults to today in `Asia/Dhaka`, UTC+6).
- **Actions:**
  - Fetch collection report (`GET /branches/{branchId}/collections?date=YYYY-MM-DD`).
- **Displayed Information:**
  - Gross Payments Collected on that `Asia/Dhaka` date at that branch.
  - Reversals processed on that `Asia/Dhaka` date belonging to payments originally made at that branch.
  - Net Collection (`Gross - Reversed`).
  - Itemized list of payments (`receivedAt` in `Asia/Dhaka`) and reversals (`reversedAt` in `Asia/Dhaka`) with receipt numbers and reasons.
- **Validations:** Valid branch selected; valid `YYYY-MM-DD` date.
- **Error States:** Invalid date/branch or server offline renders clear error message.
- **Expected Outcomes:** Historical dates never change when a payment is reversed on a later day; cashiers can reconcile end-of-day cash accurately.

---

### 1.6 Optional Bonus UI ([PDF] p.3 §1.6)
- **Branch Due Report View (Optional):** Display total due of all students admitted in a selected branch, broken down by program.

---

## 2. API Requirements — Eleven Specified Endpoints (Task 4)

> **Important:** `docs/assignment-brief.pdf` (pp. 2–3, §1.4) specifies the exact **HTTP Method**, **Path**, and **Purpose** for all 11 APIs, plus mandatory HTTP `422` (overpayment) and `409` (duplicate reversal) status codes. Exact JSON field names, query parameters beyond `date=YYYY-MM-DD`, and non-422/409 status codes are **[PROPOSED]** and finalized in Phase 2 (`API-CONTRACTS.md`).

### Summary Table of Specified APIs ([PDF] pp. 2–3 §1.4)

| # | Method & Path [PDF] | Purpose [PDF] | Key Mandatory Rules [PDF] |
|---|---|---|---|
| 1 | `POST /branches` | Create branch | Unique branch identity for 10-digit receipt prefix |
| 2 | `GET /branches` | List all branches | Used by top branch dropdown & setup |
| 3 | `POST /programs` | Create program with courses | Must include courses and whole-Taka fees |
| 4 | `GET /programs` | List all programs with courses and current fees | Returns current course fees |
| 5 | `PATCH /courses/{courseId}` | Change course fee | Whole-Taka fee; must NOT alter existing students |
| 6 | `POST /students` | Admit student | Multi-course, discount `0–100` (<=2 decimals), snapshot fees |
| 7 | `GET /students` | List all students with due | Searchable by name/mobile in UI |
| 8 | `GET /students/{studentId}` | Full student ledger | Course breakdown, payments, reversals, due |
| 9 | `POST /students/{studentId}/payments` | Record payment | Lock student, check `amount <= due` (`422`), 10-digit gapless receipt, reject future `receivedAt` |
| 10 | `POST /payments/{paymentId}/reversal` | Reverse payment | Reason required, once only (`409` on repeat), preserve receipt, lock student |
| 11 | `GET /branches/{branchId}/collections?date=YYYY-MM-DD` | Daily collection report | `Asia/Dhaka` day; payments on `receivedAt` date; reversals on `reversedAt` date in original payment branch |

---

### Detailed API Specifications

#### API 1: `POST /branches`
- **Method & Path:** `POST /branches` **[PDF]**
- **Purpose:** Create a new training center branch. **[PDF]**
- **Request Fields:** **[PROPOSED]** `{ "name": "string" }` (optionally `"code": "string"` if explicit, or auto-assigned branch code — see Ambiguity A2).
- **Validation:** **[PROPOSED]** `name` required, non-blank, trimmed, max length (e.g., 100), unique case-insensitively.
- **Response Structure:** **[PROPOSED]** `{ "id": "uuid|int", "code": "01", "name": "Dhaka Main", "createdAt": "..." }`
- **HTTP Status Codes:** **[PROPOSED]** `201 Created`, `400 Bad Request` (validation error), `409 Conflict` (duplicate branch name/code).
- **Business Rules:** Branch must receive a deterministic numeric identifier/prefix usable in 10-digit receipt numbers.

#### API 2: `GET /branches`
- **Method & Path:** `GET /branches` **[PDF]**
- **Purpose:** Retrieve all branches. **[PDF]**
- **Request Fields:** None.
- **Validation:** None.
- **Response Structure:** **[PROPOSED]** Array of `{ "id": "...", "code": "...", "name": "..." }`.
- **HTTP Status Codes:** **[PROPOSED]** `200 OK`.
- **Business Rules:** Ordered consistently (e.g., by code or name) for the top UI dropdown and report selectors.

#### API 3: `POST /programs`
- **Method & Path:** `POST /programs` **[PDF]**
- **Purpose:** Create a program together with its courses and initial fees. **[PDF]**
- **Request Fields:** **[PROPOSED]** `{ "name": "string", "courses": [ { "name": "string", "fee": 15000 } ] }`
- **Validation:** **[PROPOSED]** Program `name` required; `courses` non-empty array (`>= 1` course); each course `name` required and unique within program; `fee` integer whole Taka (`>= 0` or `> 0` — see Ambiguity A9).
- **Response Structure:** **[PROPOSED]** `{ "id": "...", "name": "...", "courses": [ { "id": "...", "name": "...", "fee": 15000 } ] }`
- **HTTP Status Codes:** **[PROPOSED]** `201 Created`, `400 Bad Request`, `409 Conflict` (duplicate program name).
- **Business Rules:** Program creation is atomic—either program and all courses persist or none do.

#### API 4: `GET /programs`
- **Method & Path:** `GET /programs` **[PDF]**
- **Purpose:** Retrieve all programs, their courses, and each course's current fee. **[PDF]**
- **Request Fields:** None.
- **Validation:** None.
- **Response Structure:** **[PROPOSED]** Array of `{ "id": "...", "name": "...", "courses": [ { "id": "...", "name": "...", "fee": 15000 } ] }`.
- **HTTP Status Codes:** **[PROPOSED]** `200 OK`.
- **Business Rules:** Reflects current course fees for new admissions; historical student snapshots remain separate.

#### API 5: `PATCH /courses/{courseId}`
- **Method & Path:** `PATCH /courses/{courseId}` **[PDF]**
- **Purpose:** Change a course's current fee. **[PDF]**
- **Request Fields:** **[PROPOSED]** `{ "fee": 18000 }`
- **Validation:** **[PROPOSED]** `fee` required, whole-Taka integer (reject decimals/negatives).
- **Response Structure:** **[PROPOSED]** `{ "id": "...", "programId": "...", "name": "...", "fee": 18000, "updatedAt": "..." }`
- **HTTP Status Codes:** **[PROPOSED]** `200 OK`, `400 Bad Request`, `404 Not Found` (unknown `courseId`).
- **Business Rules:** **[PDF]** Changing a course fee MUST NOT change fee, discount, payable, or due of any previously admitted student.

#### API 6: `POST /students`
- **Method & Path:** `POST /students` **[PDF]**
- **Purpose:** Admit a student into a program with selected courses and optional discount %. **[PDF]**
- **Request Fields:** **[PROPOSED]** `{ "branchId": "...", "name": "string", "mobile": "string", "programId": "...", "courseIds": ["..."], "discountPercent": 15.00 }`
- **Validation:**
  - **[PDF]** `discountPercent` between `0` and `100` inclusive, maximum `2` decimal places.
  - **[PROPOSED]** `branchId`, `name`, `mobile`, `programId` required; `courseIds` non-empty, unique, and all belong to `programId`.
- **Response Structure:** **[PROPOSED]** Complete admission snapshot including `id`, `branchId`, `name`, `mobile`, `programId`, `programName`, `discountPercent`, `totalFee`, `totalDiscount`, `totalPayable`, `totalPaid` (`0`), `due` (`totalPayable`), and `courses: [{ courseId, courseName, fee, discount, payable }]`.
- **HTTP Status Codes:** **[PROPOSED]** `201 Created`, `400 Bad Request` / `422 Unprocessable Entity`, `404 Not Found` (branch/program/course not found).
- **Business Rules:**
  - **[PDF]** `totalDiscount = round(totalFee * discountPercent / 100)` using MidpointAwayFromZero.
  - **[PDF]** Immutable fee snapshot saved at admission time; UI immediately displays course-wise fee, discount, and payable.

#### API 7: `GET /students`
- **Method & Path:** `GET /students` **[PDF]**
- **Purpose:** List all students with program, total payable, total paid, and due. **[PDF]**
- **Request Fields:** **[PROPOSED]** Optional query parameter `?search=<nameOrMobile>` (plus optional `?branchId=...`).
- **Validation:** **[PROPOSED]** Trim search string.
- **Response Structure:** **[PROPOSED]** Array of `{ "id": "...", "name": "...", "mobile": "...", "branchId": "...", "branchName": "...", "programId": "...", "programName": "...", "totalPayable": 0, "totalPaid": 0, "due": 0, "admittedAt": "..." }`.
- **HTTP Status Codes:** **[PROPOSED]** `200 OK`.
- **Business Rules:** **[PDF]** `due = totalPayable - sum(non-reversed payments)`. Searchable by student name or mobile.

#### API 8: `GET /students/{studentId}`
- **Method & Path:** `GET /students/{studentId}` **[PDF]**
- **Purpose:** Retrieve the complete financial account/ledger of a student. **[PDF]**
- **Request Fields:** Route parameter `studentId`.
- **Validation:** Valid `studentId` format.
- **Response Structure:** **[PROPOSED]** `{ "id": "...", "name": "...", "mobile": "...", "branchId": "...", "branchName": "...", "programId": "...", "programName": "...", "discountPercent": 15, "totalFee": 0, "totalDiscount": 0, "totalPayable": 0, "totalPaid": 0, "due": 0, "admittedAt": "...", "courses": [...], "payments": [{ "id": "...", "receiptNumber": "0100000001", "branchId": "...", "branchName": "...", "amount": 5000, "receivedAt": "...", "isReversed": false, "reversal": { "id": "...", "reason": "...", "reversedAt": "..." } | null }] }`.
- **HTTP Status Codes:** **[PROPOSED]** `200 OK`, `404 Not Found`.
- **Business Rules:** Returns immutable course snapshots, all active and reversed payments with receipt numbers and reversal records, and real-time due.

#### API 9: `POST /students/{studentId}/payments`
- **Method & Path:** `POST /students/{studentId}/payments` **[PDF]**
- **Purpose:** Collect a fee payment for a student at the active branch counter. **[PDF]**
- **Request Fields:** **[PROPOSED]** `{ "branchId": "...", "amount": 5000, "receivedAt": "2026-12-11T14:30:00+06:00" /* optional */ }`
- **Validation:**
  - **[PDF]** `amount` must be whole Taka (`> 0`); reject if `amount > due` (**HTTP 422**).
  - **[PDF]** `receivedAt` (if provided) cannot be in the future.
  - **[PROPOSED]** `branchId` required and must exist; `studentId` must exist.
- **Response Structure:** **[PROPOSED]** `{ "id": "...", "studentId": "...", "branchId": "...", "branchName": "...", "receiptNumber": "0100000001", "amount": 5000, "receivedAt": "...", "dueAfterPayment": 10000 }`.
- **HTTP Status Codes:**
  - **[PDF]** `422 Unprocessable Entity` when `amount > due` (and/or future `receivedAt` / invalid domain state — see Ambiguity A5).
  - **[PROPOSED]** `201 Created`, `400 Bad Request`, `404 Not Found`.
- **Business Rules:**
  - **[PDF]** Cross-instance concurrency protection via DB transaction + student row lock; recompute `due` inside lock.
  - **[PDF]** Generate gapless, duplicate-free, branch-identifiable 10-digit receipt number inside the same transaction.
  - **[PDF]** Payment cannot be deleted or edited later.

#### API 10: `POST /payments/{paymentId}/reversal`
- **Method & Path:** `POST /payments/{paymentId}/reversal` **[PDF]**
- **Purpose:** Reverse an existing payment with an audit reason. **[PDF]**
- **Request Fields:** **[PROPOSED]** `{ "reason": "Wrong amount entered" }`
- **Validation:** **[PDF/PROPOSED]** `reason` required, non-empty string.
- **Response Structure:** **[PROPOSED]** `{ "id": "...", "paymentId": "...", "receiptNumber": "0100000001", "branchId": "...", "amount": 5000, "reason": "...", "reversedAt": "...", "studentDueAfterReversal": 15000 }`.
- **HTTP Status Codes:**
  - **[PDF]** `409 Conflict` when attempting to reverse a payment that has already been reversed.
  - **[PROPOSED]** `200 OK` or `201 Created`, `400 Bad Request` (missing reason), `404 Not Found`.
- **Business Rules:**
  - **[PDF]** Acquire student lock (and payment lock) inside transaction to block concurrent payment/reversal on the same student.
  - **[PDF]** Original payment remains intact; receipt number is never reused; reversal counted on reversal's `Asia/Dhaka` date in the **original payment's branch**.

#### API 11: `GET /branches/{branchId}/collections?date=YYYY-MM-DD`
- **Method & Path:** `GET /branches/{branchId}/collections?date=YYYY-MM-DD` **[PDF]**
- **Purpose:** Retrieve daily cash collection and reversal report for a branch on a given Bangladesh date. **[PDF]**
- **Request Parameters:** Route `branchId`, query `date` formatted `YYYY-MM-DD`.
- **Validation:** Valid `branchId` (exists -> else `404`), valid `YYYY-MM-DD` date (`400` if missing/malformed).
- **Response Structure:** **[PROPOSED]**
  ```json
  {
    "branchId": "...",
    "branchName": "...",
    "date": "2026-12-11",
    "timezone": "Asia/Dhaka",
    "grossCollection": 50000,
    "totalReversal": 5000,
    "netCollection": 45000,
    "paymentCount": 4,
    "reversalCount": 1,
    "payments": [...],
    "reversals": [...]
  }
  ```
- **HTTP Status Codes:** **[PROPOSED]** `200 OK`, `400 Bad Request` (invalid date), `404 Not Found` (unknown branch).
- **Business Rules:**
  - **[PDF]** Day window is `[YYYY-MM-DD 00:00:00 +06:00, YYYY-MM-DD 23:59:59.999999 +06:00)`.
  - **[PDF]** Payments counted by `receivedAt` Dhaka date in collecting branch.
  - **[PDF]** Reversals counted by `reversedAt` Dhaka date in **original payment's branch**; historical day reports never change.

#### Optional Bonus API ([PDF] p.3 §1.6)
- **[PROPOSED]** `GET /branches/{branchId}/due-report` — Returns total `due` of all students admitted to `branchId`, grouped by program.

---

## 3. Mandatory Financial Rules (Task 5)

| Rule ID | Rule Name | Exact Specification ([PDF] p.3 §1.5) |
|---|---|---|
| **FIN-01** | Whole-Taka Amounts | All monetary values (course fees, total fee, total discount, course-wise discount/payable, payment amount, total paid, due, collection totals) MUST be whole Taka (integers). |
| **FIN-02** | Discount Range & Precision | `discountPercent` must be `0 <= discountPercent <= 100`, with at most `2` decimal places. |
| **FIN-03** | Midpoint Rounding | `totalDiscount = round(totalFee * discountPercent / 100)` to whole Taka. Exactly `.5` rounds up (`MidpointAwayFromZero`), e.g., `87.5` -> `88`. |
| **FIN-04** | Immutable Fee Snapshots | Changing a course fee via `PATCH /courses/{courseId}` after a student is admitted MUST NOT change that student's fee, discount, payable, or due. |
| **FIN-05** | Due Formula | `due = totalPayable - SUM(amount of non-reversed payments)`. |
| **FIN-06** | Overpayment Protection | Payment exceeding `due` MUST be rejected with **HTTP 422**, including under concurrent requests by multiple cashiers on the same student. |
| **FIN-07** | Payment Immutability & Single Reversal | Payments cannot be deleted or modified. Errors require reversal. Each payment can be reversed at most once; subsequent attempts MUST return **HTTP 409**. |
| **FIN-08** | Retired Receipt Numbers | A reversed payment's receipt number is permanently retained on the payment record and MUST NEVER be reassigned to another payment. |
| **FIN-09** | Gapless 10-Digit Branch Receipts | Receipt numbers are 10 digits, identify the collecting branch, and are strictly sequential per branch with **zero gaps and zero duplicates**—even under concurrent traffic or failed/rolled-back transactions. Ordinary PostgreSQL `SEQUENCE`s are unsuitable because rolled-back transactions leave gaps. |
| **FIN-10** | Collection Attribution & Dhaka Business Date | "Day" means `Asia/Dhaka` (`UTC+6`) regardless of server/client timezone. Payments count on `receivedAt` date; reversals count on `reversedAt` date in the **original payment's branch**, preserving historical daily reports. `receivedAt` cannot be in the future. |

---

## 4. Non-Functional Requirements (Task 6)

1. **Architecture ([STACK] + [PDF]):**
   - Backend: C# / .NET 8+ following **Clean Architecture** (`Domain`, `Application`, `Infrastructure`, `API` layers) with Entity Framework Core.
   - Frontend: React 18+ with TypeScript and Vite.
2. **Multi-Instance Production Readiness ([PDF] p.3 §1.5):**
   - Multiple backend instances run concurrently behind a load balancer. All concurrency guarantees (student locking, gapless receipt counters, reversal uniqueness) MUST hold across processes—in-memory `lock`/`SemaphoreSlim` alone is invalid.
3. **PostgreSQL Data Integrity ([PDF] p.1, p.3):**
   - ACID transactions, pessimistic row-level locks (`SELECT ... FOR UPDATE`), unique constraints (e.g., unique receipt number, unique reversal per payment), foreign keys with delete restrictions, and check constraints.
4. **Redis Usage ([PDF] p.1 §1.2):**
   - Redis must be integrated and configurable via environment variables; exact cached data and rationale will be justified in `DECISIONS.md`. Authoritative student balances/receipt counters must remain PostgreSQL-backed (never trust stale cache for due or receipts).
5. **Configuration & Environment Variables ([PDF] p.1 §1.2):**
   - Backend listens on `http://localhost:8080`.
   - PostgreSQL connection string and Redis connection string MUST be configurable via environment variables.
   - Frontend backend API base URL MUST be configurable via environment variable (e.g., `VITE_API_BASE_URL`).
6. **Timezone Determinism ([PDF] p.3 §1.5):**
   - Backend business-date calculations (`Asia/Dhaka`, UTC+6) and future-timestamp checks must not depend on OS local timezone. Frontend formatting must explicitly use `Asia/Dhaka` regardless of client OS timezone.
7. **Error Handling & Resilience ([PDF] p.3 §1.5):**
   - Global exception handling returning structured JSON errors (e.g., ProblemDetails or consistent error DTO) with clear messages; frontend catches network/HTTP errors gracefully without blank screens.
8. **Testing & Verification:**
   - Automated unit tests (financial rounding, discount validation, domain rules), integration tests (PostgreSQL + Redis + APIs), multi-threaded/cross-instance concurrency tests (overpayment & gapless receipts), and UI/E2E verification; optional load test script with results in `README.md`.
9. **Repository & Deliverables ([PDF] p.4 §1.7, §2):**
   - Public GitHub repository with incremental commit history, containing `backend/` and `frontend/` folders, `README.md`, `DECISIONS.md`, and `AI_USAGE.md`.
   - **Confidentiality Rule:** Do NOT commit or publicly share `docs/assignment-brief.pdf` in the public GitHub repository.

---

## 5. Identified Ambiguities & Open Decisions (Task 9)

These items are not explicitly specified in `docs/assignment-brief.pdf` and will be resolved cleanly in Phase 2 (`DECISIONS.md`) with user confirmation rather than silently guessed:

| ID | Ambiguity | Options | Recommendation |
|---|---|---|---|
| **A1** | **Course-wise discount rounding vs Total discount rounding:** PDF p.2 says admission save displays *course-wise fee, discount, and payable*, while PDF p.3 says *`totalDiscount = round(totalFee * discountPercent / 100)`*. When a student selects multiple courses, the sum of individually rounded course discounts can differ from `totalDiscount` by ±1+ Taka (e.g., two 1,050 Tk courses at 15%: total = 2,100 -> 15% = 315, whereas per-course 157.5 rounds to 158 each -> sum = 316). | **Option 1:** Compute authoritative `totalDiscount` from `totalFee`, compute raw per-course discounts, and allocate rounding remainder (±1 Taka) deterministically across courses (e.g., Largest Remainder Method) so `SUM(courseDiscounts) == totalDiscount`.<br>**Option 2:** Round each course independently and sum them (violates PDF p.3 `totalDiscount` formula!). | **Option 1** — preserves exact PDF p.3 `totalDiscount` formula AND guarantees `SUM(coursePayables) == totalPayable`. |
| **A2** | **10-Digit Branch Receipt Format & Capacity:** PDF requires 10 digits, branch-identifiable, sequential, gapless. | **Option 1:** `2-digit branch code (01–99)` + `8-digit sequence (00000001–99999999)` = 99 branches, 99,999,999 receipts/branch.<br>**Option 2:** `3-digit branch code (001–999)` + `7-digit sequence (0000001–9999999)` = 999 branches, 9,999,999 receipts/branch. | **Option 1** (`BB` + `SSSSSSSS`, or **Option 2** `BBB` + `SSSSSSS` if >99 branches expected). Recommend `3-digit` (`001`–`999`) or `2-digit` (`01`–`99`); confirm expected max branch count vs receipts/branch. |
| **A3** | **Admission Branch Field on `POST /students`:** Needed for Bonus Branch Due Report ("students admitted in a branch") and clear auditing. | **Option 1:** Require `branchId` in `POST /students` (populated from UI's selected branch dropdown).<br>**Option 2:** Optional `branchId` defaulting to first/default branch. | **Option 1** — UI already has the active branch dropdown at the top of the page. |
| **A4** | **Daily Collection Report Payload & Same-Day Reversal Display:** | **Option 1:** Return `grossCollection`, `totalReversal`, `netCollection = gross - reversal`, plus separate `payments` and `reversals` arrays.<br>**Option 2:** Return only net scalar. | **Option 1** — cashiers reconciling cash need itemized payments, reversals, gross, and net. |
| **A5** | **HTTP Status for Future `receivedAt` & Validation Errors:** PDF explicitly specifies `422` for overpayment and `409` for duplicate reversal, leaving validation codes open. | **Option 1:** `400 Bad Request` for schema/input validation (including future `receivedAt`, bad discount) and `422` for business-rule violations (overpayment, and optionally future `receivedAt`).<br>**Option 2:** `422` for all semantic domain rules. | **Option 1** (with ProblemDetails `errors` dictionary) — clean REST semantics while strictly matching PDF `422`/`409`. |
| **A6** | **Network Retry Idempotency (`POST` payment & reversal):** UI blocks rapid double-click, but what about dropped HTTP responses / client retries? | **Option 1:** UI disables button + optional `Idempotency-Key` header support backed by DB/Redis.<br>**Option 2:** UI button lock only. | **Option 1** — strengthens production resilience without breaking simple API clients that omit the header. |
| **A7** | **What to Store in Redis:** PDF p.1 leaves Redis content to candidate's decision. | **Option 1:** Cache read-heavy reference catalogs (`GET /branches`, `GET /programs`) with explicit invalidation on write + optional historical collection reports (past Dhaka dates, which are immutable per PDF p.3!). Never cache student due/receipt counters.<br>**Option 2:** Redis distributed lock + cache. | **Option 1** — high hit ratio, zero risk to financial accuracy; PostgreSQL row locks remain sole concurrency authority for student balances and receipts. |
| **A8** | **Student Mobile Uniqueness & `GET /students` Pagination:** Can two students share a mobile (e.g., siblings)? Should `GET /students` return all or paginate? | **Option 1:** Allow non-unique mobile (with index for fast search); return full/filtered list (or optional pagination params keeping default array/envelope clean).<br>**Option 2:** Enforce unique mobile. | **Option 1** — avoids blocking real-world family/returning-student scenarios (note PDF p.1 mentions previous-batch students re-enrolling!). |
| **A9** | **Course Fee Minimum (`> 0` vs `>= 0`) & Clock Skew Tolerance on `receivedAt`:** | **Option 1:** Course fee `> 0` (or `>= 0` for free orientation modules); `receivedAt` rejected if `> serverUtcNow` (exact or e.g. 0s tolerance). | Recommend `fee > 0` (or `>= 0` if justified) and strict `receivedAt <= UtcNow` (with clear error message). |
| **A10** | **Bonus Scope Confirmation (PDF §1.6):** | **Option 1:** Implement both Bonus 1 (Branch Due Report by Program) and Bonus 2 (Load test script + README results).<br>**Option 2:** Core requirements only. | **Option 1** — adds high engineering value after core requirements are 100% verified. |
