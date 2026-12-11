# API Contracts — Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 2–3 §1.4–1.5), `docs/REQUIREMENTS.md`  
**Phase:** Phase 02 — System Architecture & Database Design  
**Base URL:** `http://localhost:8080`

> **Note:** HTTP Methods, Paths, `422` (overpayment), and `409` (duplicate reversal) are mandated by `docs/assignment-brief.pdf`. Specific JSON property shapes and non-422/409 status codes are proposed contracts designed in Phase 02 (`[PROPOSED]`).

---

## 1. Standard Error Response Schema (RFC 7807 `ProblemDetails`)

All `4xx` / `5xx` responses return `application/problem+json` so the React UI can always display a clear, user-readable message:

```json
{
  "type": "https://httpstatuses.com/422",
  "title": "Overpayment Not Allowed",
  "status": 422,
  "detail": "Payment amount (6000 BDT) exceeds remaining due (5000 BDT).",
  "instance": "/students/8b7a.../payments",
  "code": "OVERPAYMENT_NOT_ALLOWED",
  "traceId": "00-abc123...",
  "errors": {
    "amount": ["Amount exceeds remaining due of 5000 BDT."]
  }
}
```
*(The `errors` dictionary is included on field validation failures; `code` provides deterministic frontend error handling.)*

---

## 2. The Eleven Specified APIs

### API 1: `POST /branches`
Create a new branch and initialize its gapless receipt counter.

- **Request Body (`[PROPOSED]`):**
```json
{
  "name": "Dhaka Main",
  "code": "01"
}
```
  *(Note: `code` is optional; if omitted, server auto-assigns next sequential 2-digit code `"01"`–`"99"`.)*
- **Validation:**
  - `name`: Required, trimmed length `1..120`, unique (case-insensitive).
  - `code` (if provided): Exactly 2 numeric digits (`"01"`–`"99"`), `"00"` forbidden, unique.
- **Success Response — `201 Created` (`[PROPOSED]`):**
```json
{
  "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "code": "01",
  "name": "Dhaka Main",
  "createdAt": "2026-12-11T00:50:00Z"
}
```
- **Error Responses:** `400 Bad Request` (validation), `409 Conflict` (duplicate name/code), `422 Unprocessable Entity` (branch capacity > 99).
- **Implementation Notes (Phase 05):** Uses PostgreSQL `pg_advisory_xact_lock` inside a `READ COMMITTED` transaction so concurrent multi-instance branch creations never generate conflicting 2-digit codes, initializes `BranchReceiptCounters` atomically, and invalidates Redis key `ledger:branches:all` after commit.

---

### API 2: `GET /branches`
Retrieve all branches ordered by `code` ascending.

- **Request:** No body or query params.
- **Caching (Phase 05):** Read-through Redis cache (`ledger:branches:all`, TTL 10 minutes) with automatic fallback to PostgreSQL if Redis is unavailable.
- **Success Response — `200 OK` (`[PROPOSED]`):**
```json
[
  {
    "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    "code": "01",
    "name": "Dhaka Main",
    "createdAt": "2026-12-11T00:50:00Z"
  }
]
```
- **Implementation Notes (Phase 10):** Single-query SQL projection computing `TotalPaid` from non-reversed payments (`p.Reversal == null`) without N+1 queries; supports case-insensitive `ILIKE` filtering on `Name` and `Mobile`.

---

### API 3: `POST /programs`
Create a program together with its constituent courses and initial whole-Taka fees.

- **Request Body (`[PROPOSED]`):**
```json
{
  "name": "Web Development",
  "batch": "Spring 2027 Batch",
  "courses": [
    { "name": "Frontend", "fee": 12000 },
    { "name": "Backend", "fee": 15000 },
    { "name": "Database", "fee": 8000 }
  ]
}
```
  *(Note: `batch` is optional; if provided, server combines into `"{name} - {batch}"` matching the brief's example `"Web Development - Spring 2027 Batch"`.)*
- **Validation:**
  - `name`: Required, trimmed length `1..150`, unique (case-insensitive).
  - `courses`: Required, `Count >= 1`; each course `name` required (`1..150`), no duplicate course names within the request (case-insensitive); each `fee` must be an integer `> 0` (whole Taka).
- **Success Response — `201 Created` (`[PROPOSED]`):**
```json
{
  "id": "7a1d2b3c-0000-0000-0000-000000000001",
  "name": "Web Development - Spring 2027 Batch",
  "createdAt": "2026-12-11T00:52:00Z",
  "courses": [
    { "id": "c1...", "name": "Frontend", "fee": 12000, "updatedAt": "2026-12-11T00:52:00Z" },
    { "id": "c2...", "name": "Backend", "fee": 15000, "updatedAt": "2026-12-11T00:52:00Z" },
    { "id": "c3...", "name": "Database", "fee": 8000, "updatedAt": "2026-12-11T00:52:00Z" }
  ]
}
```
- **Error Responses:** `400 Bad Request` (validation / non-integer fee), `409 Conflict` (duplicate program name).
- **Implementation Notes (Phase 06):** Persisted atomically in a PostgreSQL `READ COMMITTED` transaction (`Programs`, `Courses`, `ProgramCourses`) and invalidates Redis key `ledger:programs:all` after commit.

---

### API 4: `GET /programs`
Retrieve all programs with their courses and current fees.

- **Caching (Phase 06):** Read-through Redis cache (`ledger:programs:all`, TTL 10 minutes) with automatic fallback to PostgreSQL on Redis unavailability.

- **Success Response — `200 OK` (`[PROPOSED]`):**
```json
[
  {
    "id": "7a1d2b3c-0000-0000-0000-000000000001",
    "name": "Web Development - Spring 2027 Batch",
    "createdAt": "2026-12-11T00:52:00Z",
    "courses": [
      { "id": "c1...", "name": "Frontend", "fee": 12000, "updatedAt": "2026-12-11T00:52:00Z" }
    ]
  }
]
```
- **Implementation Notes (Phase 10):** Single-query SQL projection computing `TotalPaid` from non-reversed payments (`p.Reversal == null`) without N+1 queries; supports case-insensitive `ILIKE` filtering on `Name` and `Mobile`.

---

### API 5: `PATCH /courses/{courseId}`
Update a course's current fee for future admissions only.

- **Route Param:** `courseId` (`uuid`).
- **Request Body (`[PROPOSED]`):**
```json
{
  "fee": 14000
}
```
- **Validation:**
  - `fee`: Required, integer `> 0` (reject decimal numbers in JSON via strict integer parsing/validation).
- **Success Response — `200 OK` (`[PROPOSED]`):**
```json
{
  "id": "c1...",
  "name": "Frontend",
  "fee": 14000,
  "updatedAt": "2026-12-11T01:00:00Z"
}
```
- **Error Responses:** `400 Bad Request` (invalid fee), `404 Not Found` (`courseId` not found).
- **Implementation Notes (Phase 06):** Updates `Courses.CurrentFee` and `Courses.UpdatedAt` only (never modifies `StudentCourses` or `Students` fee snapshots), and invalidates Redis key `ledger:programs:all`.

---

### API 6: `POST /students`
Admit a student, apply discount (`MidpointAwayFromZero`), allocate course-wise discounts, and persist an immutable fee snapshot.

- **Request Body (`[PROPOSED]`):**
```json
{
  "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "name": "Tariqul Islam",
  "mobile": "01711000111",
  "programId": "7a1d2b3c-0000-0000-0000-000000000001",
  "courseIds": ["c1...", "c2..."],
  "discountPercent": 15.0
}
```
- **Validation:**
  - `branchId`, `programId`: Required valid UUIDs that exist.
  - `name`: Required, trimmed `1..150`.
  - `mobile`: Required, trimmed `1..30`.
  - `courseIds`: Required, `Count >= 1`, distinct UUIDs, **every course must belong to `programId`**.
  - `discountPercent`: `0 <= discountPercent <= 100`, max `2` decimal places (`decimal.Round(d, 2) == d`).
- **Success Response — `201 Created` (`[PROPOSED]`):**
```json
{
  "id": "s1...",
  "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "branchName": "Dhaka Main",
  "programId": "7a1d2b3c-0000-0000-0000-000000000001",
  "programName": "Web Development - Spring 2027 Batch",
  "name": "Tariqul Islam",
  "mobile": "01711000111",
  "discountPercent": 15.00,
  "totalFee": 27000,
  "totalDiscount": 4050,
  "totalPayable": 22950,
  "totalPaid": 0,
  "due": 22950,
  "admittedAt": "2026-12-11T01:05:00Z",
  "courses": [
    {
      "courseId": "c1...",
      "courseName": "Frontend",
      "fee": 12000,
      "discount": 1800,
      "payable": 10200
    },
    {
      "courseId": "c2...",
      "courseName": "Backend",
      "fee": 15000,
      "discount": 2250,
      "payable": 12750
    }
  ]
}
```
- **Error Responses:** `400 Bad Request` (validation / course not in program), `404 Not Found` (branch/program missing).
- **Implementation Notes (Phase 07):** Reads authoritative current course fees directly from PostgreSQL (`ProgramCourses` + `Courses`, never Redis cache), calculates `totalDiscount` using `MidpointRounding.AwayFromZero` and course-wise allocations using Largest Remainder (`FeeCalculator`), and persists `Students` + `StudentCourses` atomically in a `READ COMMITTED` transaction.

---

### API 7: `GET /students`
List all students with their program, total payable, total paid, and due. Supports search by name or mobile.

- **Query Params (`[PROPOSED]`):**
  - `search` (optional `string`): case-insensitive substring match against `Name` or `Mobile`.
- **Success Response — `200 OK` (`[PROPOSED]`):**
```json
[
  {
    "id": "s1...",
    "name": "Tariqul Islam",
    "mobile": "01711000111",
    "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    "branchName": "Dhaka Main",
    "programId": "7a1d2b3c-0000-0000-0000-000000000001",
    "programName": "Web Development - Spring 2027 Batch",
    "totalPayable": 22950,
    "totalPaid": 5000,
    "due": 17950,
    "admittedAt": "2026-12-11T01:05:00Z"
  }
]
```
- **Implementation Notes (Phase 10):** Single-query SQL projection computing `TotalPaid` from non-reversed payments (`p.Reversal == null`) without N+1 queries; supports case-insensitive `ILIKE` filtering on `Name` and `Mobile`.

---

### API 8: `GET /students/{studentId}`
Retrieve complete student ledger including course-wise snapshot, payments, reversals, and due.

- **Route Param:** `studentId` (`uuid`).
- **Success Response — `200 OK` (`[PROPOSED]`):**
```json
{
  "id": "s1...",
  "name": "Tariqul Islam",
  "mobile": "01711000111",
  "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "branchName": "Dhaka Main",
  "programId": "7a1d2b3c-0000-0000-0000-000000000001",
  "programName": "Web Development - Spring 2027 Batch",
  "discountPercent": 15.00,
  "totalFee": 27000,
  "totalDiscount": 4050,
  "totalPayable": 22950,
  "totalPaid": 5000,
  "due": 17950,
  "admittedAt": "2026-12-11T01:05:00Z",
  "courses": [
    {
      "courseId": "c1...",
      "courseName": "Frontend",
      "fee": 12000,
      "discount": 1800,
      "payable": 10200
    }
  ],
  "payments": [
    {
      "id": "p1...",
      "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "branchName": "Dhaka Main",
      "receiptNumber": "0100000001",
      "amount": 5000,
      "receivedAt": "2026-12-11T02:00:00Z",
      "isReversed": false,
      "reversal": null
    }
  ]
}
```
  *(When reversed, `isReversed: true` and `reversal: { "id": "...", "reason": "...", "reversedAt": "..." }`.)*
- **Error Responses:** `404 Not Found`.

---

### API 9: `POST /students/{studentId}/payments`
Collect a fee payment at the active branch counter with cross-instance student locking and gapless 10-digit receipt generation.

- **Route Param:** `studentId` (`uuid`).
- **Headers (`[PROPOSED]`):** Optional `Idempotency-Key` (`1..100` chars) to prevent duplicate committed payments on network retries.
- **Request Body (`[PROPOSED]`):**
```json
{
  "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "amount": 10000,
  "receivedAt": "2026-12-11T08:00:00+06:00"
}
```
  *(Note: `receivedAt` is optional; defaults to current UTC server time. If provided, must not be in the future.)*
- **Validation:**
  - `branchId`: Required valid existing branch UUID.
  - `amount`: Required integer whole Taka `> 0`.
  - `receivedAt`: If present, converted to UTC and MUST satisfy `receivedAtUtc <= utcNow`.
  - Inside student row lock: `amount <= recomputedDue` and `recomputedDue > 0` (**HTTP 422** if violated).
- **Success Response — `201 Created` (`[PROPOSED]`):**
```json
{
  "id": "p1...",
  "studentId": "s1...",
  "studentName": "MD Enamul Haque",
  "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "branchCode": "001",
  "branchName": "Dhaka",
  "receiptNumber": "0010000001",
  "amount": 10000,
  "receivedAt": "2026-12-11T02:00:00Z",
  "receivedAtDhakaDate": "11-12-2026",
  "totalPayable": 15000,
  "totalPaid": 10000,
  "dueAfterPayment": 5000,
  "instituteName": "Onnorokom Projukti"
}
```
- **Error Responses:**
  - `400 Bad Request` (invalid amount `<= 0` / non-integer / malformed timestamp)
  - `404 Not Found` (`studentId` or `branchId` not found)
  - `409 Conflict` (`Idempotency-Key` reused with a different payment payload)
  - `422 Unprocessable Entity` **[PDF Mandatory]** (`amount > due`, `due == 0`, future `receivedAt`, or receipt capacity exhausted)

---

### API 10: `POST /payments/{paymentId}/reversal`
Reverse an existing payment once, preserving its receipt number and attributing the reversal to the original payment's branch on the reversal's `Asia/Dhaka` date.

- **Route Param:** `paymentId` (`uuid`).
- **Request Body (`[PROPOSED]`):**
```json
{
  "reason": "Wrong student selected by cashier"
}
```
- **Validation:**
  - `reason`: Required, non-whitespace string, trimmed length `1..500`.
- **Success Response — `201 Created` (`[PROPOSED]`):**
```json
{
  "id": "r1...",
  "paymentId": "p1...",
  "studentId": "s1...",
  "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "branchCode": "001",
  "branchName": "Dhaka",
  "receiptNumber": "0010000001",
  "amount": 5000,
  "reason": "Incorrect payment amount",
  "reversedAt": "2026-12-11T03:15:00Z",
  "studentDueAfterReversal": 15000
}
```
- **Error Responses:**
  - `400 Bad Request` (missing/blank `reason`)
  - `404 Not Found` (`paymentId` not found)
  - `409 Conflict` **[PDF Mandatory]** (payment was already reversed)
- **Implementation Notes (Phase 09):** Acquires `Students` (`FOR UPDATE`) then `Payments` (`FOR UPDATE OF p`) in canonical lock order, enforces single reversal via `UX_PaymentReversals_PaymentId` (`23505` -> `409`), never edits/deletes `Payments`, never issues a new receipt, and excludes reversed payments from `totalPaid`.

---

### API 11: `GET /branches/{branchId}/collections?date=YYYY-MM-DD`
Retrieve daily collection report for `branchId` on the specified `Asia/Dhaka` (`UTC+6`) date.

- **Route Param:** `branchId` (`uuid`).
- **Query Param:** `date` (`YYYY-MM-DD`, required).
- **Validation:** `branchId` must exist (`404`); `date` must be valid `YYYY-MM-DD` (`400` if missing/invalid).
- **Success Response — `200 OK` (`[PROPOSED]`):**
```json
{
  "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "branchName": "Dhaka Main",
  "branchCode": "001",
  "date": "2026-12-11",
  "timezone": "Asia/Dhaka",
  "grossCollection": 15000,
  "totalReversal": 5000,
  "netCollection": 10000,
  "paymentCount": 2,
  "reversalCount": 1,
  "payments": [
    {
      "paymentId": "p1...",
      "receiptNumber": "0010000001",
      "studentId": "s1...",
      "studentName": "Tariqul Islam",
      "studentMobile": "01711000111",
      "amount": 5000,
      "receivedAt": "2026-12-11T02:00:00Z",
      "isReversed": true
    }
  ],
  "reversals": [
    {
      "reversalId": "r1...",
      "paymentId": "p1...",
      "receiptNumber": "0010000001",
      "studentId": "s1...",
      "studentName": "Tariqul Islam",
      "amount": 5000,
      "reason": "Wrong student selected by cashier",
      "originalReceivedAt": "2026-12-11T02:00:00Z",
      "reversedAt": "2026-12-11T03:15:00Z"
    }
  ]
}
```
- **Error Responses:** `400 Bad Request` (invalid/missing `date`), `404 Not Found` (`branchId` not found).
- **Implementation Notes (Phase 10):** Evaluates exact `Asia/Dhaka` (`UTC+6`) half-open day window `[startUtc, endUtc)`, attributes reversals strictly by `Payment.BranchId` and `ReversedAt`, and caches closed historical dates (`date < todayDhaka`) in Redis (`ledger:collections:{branchId}:{date}`, TTL 60m) while always querying today live.

---

## 3. Optional Bonus API (`[PROPOSED]` — PDF p.3 §1.6)

### Bonus API: `GET /branches/{branchId}/due-report`
Return total due of all students admitted in `branchId`, broken down by program.

- **Success Response — `200 OK` (`[PROPOSED]`):**
```json
{
  "branchId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "branchName": "Dhaka Main",
  "totalStudentCount": 25,
  "totalDue": 320000,
  "programs": [
    {
      "programId": "7a1d2b3c-0000-0000-0000-000000000001",
      "programName": "Web Development - Spring 2027 Batch",
      "studentCount": 15,
      "totalPayable": 344250,
      "totalPaid": 144250,
      "totalDue": 200000
    }
  ]
}
```
- **Error Responses:** `404 Not Found` (`branchId` not found).
