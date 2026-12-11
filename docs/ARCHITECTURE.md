# System Architecture — Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 1–4), `docs/REQUIREMENTS.md`  
**Phase:** Phase 02 — System Architecture & Database Design

---

## 1. Clean Architecture & Dependency Direction (Task 1)

The backend (`backend/`) follows **Clean Architecture** targeting **.NET 8+** (`ASP.NET Core`), structured into four core assemblies plus dedicated test projects:

```
                    ┌───────────────────────────┐
                    │            API            │  (HTTP Endpoints, Middleware, ProblemDetails, DI Composition Root)
                    └─────────────┬─────────────┘
                                  │ depends on
          ┌───────────────────────┴───────────────────────┐
          ▼                                               ▼
┌───────────────────┐                           ┌───────────────────┐
│    Application    │                           │  Infrastructure   │
│  (Use Cases, DTOs,│◄──────────────────────────│ (EF Core/Npgsql,  │
│  Validators,Ports)│        implements         │  Redis, DhakaClock│
└─────────┬─────────┘                           │  Locking, Repos)  │
          │ depends on                          └─────────┬─────────┘
          ▼                                               │
┌─────────────────────────────────────────────────────────┴─────────┐
│                              Domain                               │
│ (Entities, Value Objects, Financial Calculator, Domain Exceptions)│
└───────────────────────────────────────────────────────────────────┘
```

### Project Responsibilities & Strict Dependency Rules

| Layer | Project Name | Depends On | Responsibilities |
|---|---|---|---|
| **Domain** | `StudentFeeLedger.Domain` | *(None — pure C#)* | Core entities (`Branch`, `Program`, `Course`, `ProgramCourse`, `Student`, `StudentCourse`, `Payment`, `PaymentReversal`, `BranchReceiptCounter`), financial calculation & Largest Remainder discount allocation (`FeeCalculator`), validation invariants, `Asia/Dhaka` date conversion helpers, and typed `DomainException` hierarchy (`OverpaymentException`, `DuplicateReversalException`, `EntityNotFoundException`, `ConflictException`, `BusinessRuleValidationException`). |
| **Application** | `StudentFeeLedger.Application` | `Domain` | Use-case handlers (Commands & Queries), Request/Response DTOs, FluentValidation validators, repository/unit-of-work/locking/cache abstractions (`IUnitOfWork`, `IStudentLedgerRepository`, `ICacheService`, `IDateTimeProvider`), and transaction orchestration logic. Zero EF Core, Npgsql, or StackExchange.Redis references. |
| **Infrastructure** | `StudentFeeLedger.Infrastructure` | `Application`, `Domain` | `AppDbContext` (EF Core + Npgsql), entity configurations, PostgreSQL pessimistic locking (`SELECT ... FOR UPDATE`), atomic gapless `BranchReceiptCounter` increment, Redis cache implementation (`StackExchange.Redis`), `BangladeshClock` (`Asia/Dhaka` / `Bangladesh Standard Time`), and EF Core migrations. |
| **API** | `StudentFeeLedger.API` | `Application`, `Infrastructure` *(for DI wiring only)* | Thin REST Controllers (or Minimal API endpoints) for the 11 specified APIs + Bonus API, global `IExceptionHandler` mapping exceptions to RFC 7807 `ProblemDetails`, Swagger/OpenAPI, CORS configuration for React frontend, health checks (`/health`), and `Program.cs` composition root listening on `http://localhost:8080`. |

---

## 2. CQRS Usage & Justification

- **Approach:** **Lightweight Command/Query Separation (without MediatR overhead)** — distinct `Commands/` (state mutations with transactions, locking, and cache invalidation) and `Queries/` (read-only operations using `AsNoTracking()`, SQL projections, and optional Redis catalog caching) handler classes registered directly in DI.
- **Justification:**
  1. Financial writes (`AdmitStudent`, `RecordPayment`, `ReversePayment`, `UpdateCourseFee`) require strict ACID transactions, row locks, and invariant enforcement.
  2. Reads (`GetStudents`, `GetStudentDetails`, `GetDailyCollectionReport`) benefit from direct read projections (`due = totalPayable - SUM(...)`) and read-through catalog caching without mutating domain entities.
  3. Direct typed handler interfaces (`IRecordPaymentHandler`, `IGetDailyCollectionHandler`, etc.) keep stack traces clean, avoid reflection magic, and ease unit testing.

---

## 3. Dependency Injection, Validation, Logging & Error Handling

### Dependency Injection (DI)
- Each layer exposes a single extension method: `AddApplication()` and `AddInfrastructure(IConfiguration)`.
- `AppDbContext` and repositories are registered as **Scoped** (one unit of work per HTTP request).
- `IConnectionMultiplexer` (Redis) and `IDateTimeProvider` (`BangladeshClock`) are registered as **Singleton**.
- Validators (`IValidator<TRequest>`) are auto-registered via FluentValidation assembly scanning.

### Validation Pipeline
- **Two-tier validation:**
  1. **Request/Input Validation (FluentValidation):** Validates shape, required strings, positive whole-Taka integers, `discountPercent` range `[0, 100]` with max 2 decimal places, valid `YYYY-MM-DD` date strings. Returns `400 Bad Request` (`ValidationProblemDetails`).
  2. **Domain / Transactional Validation:** Runs inside Domain/PostgreSQL transaction (e.g., `amount <= recomputedDue` -> `422 Unprocessable Entity`; `payment` not yet reversed -> `409 Conflict`; `receivedAt <= utcNow` -> `400`/`422`; course belongs to selected program -> `400`/`422`).

### Structured Logging
- Built-in ASP.NET Core structured logging (`ILogger<T>`) enriched with `TraceIdentifier` / `CorrelationId`, `BranchId`, `StudentId`, `PaymentId`, and elapsed time.
- **Financial Audit Logging:** Explicit structured `Information` logs on admission snapshot creation, payment commit (logging `ReceiptNumber`, `BranchId`, `Amount`, `ReceivedAt`), and payment reversal (`PaymentId`, `ReceiptNumber`, `OriginalBranchId`, `ReversedAt`, `Reason`).
- **Concurrency/Rejection Logging:** `Warning` logs on HTTP `422` overpayment rejections and `409` duplicate reversal rejections.

### Global Error Handling
Centralized `GlobalExceptionHandler : IExceptionHandler` converts unhandled and domain exceptions into consistent RFC 7807 `ProblemDetails` JSON with a human-readable `detail` message (required by PDF p.3 §1.5 so UI never shows blank pages or raw stack traces):

| Exception Type | HTTP Status | Error Code (`extensions.code`) |
|---|---|---|
| `ValidationException` / `BadRequestException` | `400 Bad Request` | `VALIDATION_ERROR` |
| `FutureTimestampException` | `422 Unprocessable Entity` *(or `400`; see `DECISIONS.md`)* | `FUTURE_RECEIVED_AT` |
| `EntityNotFoundException` | `404 Not Found` | `NOT_FOUND` |
| `DuplicateReversalException` | `409 Conflict` | `PAYMENT_ALREADY_REVERSED` |
| `ConflictException` (e.g., duplicate branch/program name) | `409 Conflict` | `CONFLICT` |
| `OverpaymentException` | `422 Unprocessable Entity` | `OVERPAYMENT_NOT_ALLOWED` |
| `BusinessRuleException` | `422 Unprocessable Entity` | `BUSINESS_RULE_VIOLATION` |
| Unhandled Exception / DB Timeout | `500 Internal Server Error` | `INTERNAL_ERROR` (safe user message, full detail in server logs) |

---

## 4. `Asia/Dhaka` Business-Date & Reporting Design (Task 7)

### Timezone Resolution
- Bangladesh Standard Time (`Asia/Dhaka`) is fixed at `UTC+6` (no DST).
- `BangladeshClock` resolves `TimeZoneInfo` safely across Linux (`"Asia/Dhaka"`) and Windows (`"Bangladesh Standard Time"`), with a fixed `TimeSpan.FromHours(6)` `CreateCustomTimeZone` fallback if OS tzdata is missing.

### Timestamp Storage & Business-Date Boundaries
- All timestamps (`AdmittedAt`, `ReceivedAt`, `ReversedAt`, `CreatedAt`, `UpdatedAt`) are stored in PostgreSQL as `timestamp with time zone` (`timestamptz`) in **UTC**.
- **Payment `receivedAt` validation:**
  - If client omits `receivedAt`, server uses `DateTimeOffset.UtcNow`.
  - If client supplies `receivedAt`, parse offset (if ISO-8601 without offset is passed, interpret as `Asia/Dhaka +06:00` or require explicit offset—handled cleanly in DTO validator), convert to UTC, and reject if `receivedAtUtc > DateTimeOffset.UtcNow`.
- **Daily Collection Query (`GET /branches/{branchId}/collections?date=YYYY-MM-DD`):**
  - Parse `date` as `DateOnly` (`YYYY-MM-DD`).
  - Compute exact half-open UTC window for that Bangladesh day:
    - `dhakaStart = new DateTimeOffset(date.Year, date.Month, date.Day, 0, 0, 0, TimeSpan.FromHours(6))`
    - `startUtc = dhakaStart.UtcDateTime` (i.e., previous UTC day `18:00:00Z`)
    - `endUtc = dhakaStart.AddDays(1).UtcDateTime` (exclusive)
  - **Payments query:** `WHERE BranchId = @branchId AND ReceivedAt >= @startUtc AND ReceivedAt < @endUtc`
    *(Includes ALL payments collected on that day at that branch, even if reversed on the same day or a later day—preserving historical gross accuracy!)*
  - **Reversals query:** `JOIN Payments p ON r.PaymentId = p.Id WHERE p.BranchId = @branchId AND r.ReversedAt >= @startUtc AND r.ReversedAt < @endUtc`
    *(Counts reversals on the **reversal date** in the **original payment's branch**, so past days' reports never mutate!)*
  - **Summary Totals:**
    - `grossCollection = SUM(payments.Amount)`
    - `totalReversal = SUM(reversals.Amount)`
    - `netCollection = grossCollection - totalReversal`

---

## 5. Redis Caching Design (Task 9)

### Core Invariant
> **NEVER cache authoritative student balances (`totalPaid`, `due`), payment lists, or `BranchReceiptCounters` in Redis.** All financial mutations and due calculations MUST read/lock directly from PostgreSQL.

### Cache Keys, TTL & Invalidation

| Cache Key | Cached Payload | TTL | Invalidation Trigger | Rationale |
|---|---|---|---|---|
| `ledger:branches:all` | Serialized list of branches (`GET /branches`) | `10 min` | Delete key on `POST /branches` | Read on every page load by top branch dropdown; rarely changes. |
| `ledger:programs:all` | Serialized programs + courses + current fees (`GET /programs`) | `10 min` | Delete key on `POST /programs` and `PATCH /courses/{courseId}` | Read heavily during admission & setup; small payload; strictly invalidated on fee/program changes. |
| `ledger:collections:{branchId}:{yyyy-MM-dd}` | Daily collection report DTO **ONLY when `date < currentDhakaDate`** | `60 min` | Never changes once Dhaka day has closed! | Per PDF p.3 §1.5, historical daily collection reports never change even if payments are reversed later; past-day reports are immutable snapshots ideal for caching. Today's (`>= currentDhakaDate`) report is NEVER cached so live cash reconciliation is always real-time. |

### Resilience & Graceful Degradation
- Wrap Redis `GET`/`SET`/`DEL` calls in a safe `ICacheService` with short timeouts (`500ms`) and `try/catch` warning logs: if Redis is temporarily unavailable, reads seamlessly fall back to PostgreSQL without failing financial operations.
- On writes (`POST /branches`, `POST /programs`, `PATCH /courses/{courseId}`), invalidate cache keys **after** the PostgreSQL transaction commits.

---

## 6. Frontend Architecture (Task 10)

- **Stack:** React 18+, TypeScript, Vite (`frontend/`), React Router (`react-router-dom`), Tailwind CSS (or clean minimal CSS module/component library for fast, accessible UI).
- **Environment Variable:** `VITE_API_BASE_URL` (default `http://localhost:8080`).

### Directory Structure (`frontend/src/`)
```
src/
├── api/
│   ├── client.ts          # Typed fetch wrapper, ProblemDetails error parser, base URL from VITE_API_BASE_URL
│   ├── branchesApi.ts
│   ├── programsApi.ts
│   ├── studentsApi.ts
│   ├── paymentsApi.ts
│   └── collectionsApi.ts
├── context/
│   └── BranchContext.tsx  # Holds branches list & activeBranchId (persisted in localStorage, defaulted on load)
├── utils/
│   ├── dhakaTime.ts       # Intl.DateTimeFormat('en-GB'/'en-CA', { timeZone: 'Asia/Dhaka' }), todayDhakaDate()
│   └── currency.ts        # Whole-Taka BDT formatter (৳ 15,000)
├── components/
│   ├── Layout.tsx         # Persistent top bar: navigation links + Active Branch Dropdown
│   ├── ErrorAlert.tsx     # User-friendly error banner (handles network/422/409/400)
│   ├── LoadingState.tsx
│   └── ReversalModal.tsx  # Mandatory reason input + double-click disabled Confirm button
├── pages/
│   ├── SetupPage.tsx           # Screen 1: Create Branch, Create Program+Courses, Update Course Fee
│   ├── AdmissionPage.tsx       # Screen 2: Student Admission + post-save course-wise breakdown
│   ├── StudentListPage.tsx     # Screen 3: All students, search by name/mobile, payable/paid/due
│   ├── StudentDetailsPage.tsx  # Screen 4: Ledger breakdown, Take Payment ("টাকা নাও"), Reverse button
│   ├── DailyCollectionPage.tsx # Screen 5: Branch + Dhaka date report (gross, reversals, net)
│   └── BranchDueReportPage.tsx # Bonus Screen: Program-wise due report per branch
└── App.tsx                     # Routes & global React ErrorBoundary (prevents blank page crashes)
```

### Routing Map
- `/` -> redirects to `/students` (or `/admission`)
- `/setup` -> `SetupPage` (Screen 1)
- `/admission` -> `AdmissionPage` (Screen 2)
- `/students` -> `StudentListPage` (Screen 3)
- `/students/:studentId` -> `StudentDetailsPage` (Screen 4)
- `/collections` -> `DailyCollectionPage` (Screen 5)
- `/due-report` -> `BranchDueReportPage` (Bonus)

### Double-Submit & Error-Handling Mechanics
- Every mutating action (`Take Payment`, `Reverse`, `Admit Student`, `Create Branch`, etc.) uses both React `isSubmitting` state AND a synchronous `useRef<boolean>` guard so two rapid clicks within the same render frame send **only 1 HTTP request**.
- All API errors (`422` overpayment, `409` already reversed, `400` validation, `Failed to fetch` when backend is down) are parsed into clear messages and rendered in `<ErrorAlert />`; a top-level `<ErrorBoundary />` catches unexpected render failures so the user never sees a blank page.

---

## 7. Test Design & Requirement Mapping (Task 11)

| Test Layer | Tooling | Target Requirements & Scenarios |
|---|---|---|
| **Unit Tests** (`StudentFeeLedger.Domain.Tests`) | xUnit, FluentAssertions | - `REQ-FIN-001..003`: Whole-Taka enforcement, `discountPercent` bounds (`0..100`, max 2 decimals), `MidpointAwayFromZero` (`87.5 -> 88`), Largest Remainder course discount allocation invariance (`SUM(courseDiscount) == totalDiscount`).<br>- `REQ-FIN-005`: Due formula.<br>- `REQ-FIN-011`: `Asia/Dhaka` `DateOnly -> [startUtc, endUtc)` boundaries & future `receivedAt` rejection. |
| **Integration Tests** (`StudentFeeLedger.IntegrationTests`) | xUnit, `WebApplicationFactory`, Testcontainers (PostgreSQL + Redis) | - `REQ-API-001..011`: Full HTTP contract tests for all 11 APIs + Bonus API.<br>- `REQ-FIN-004`: Post-admission `PATCH /courses/{id}` leaves earlier student snapshots untouched.<br>- `REQ-FIN-007..008`: Reversal returns `409` on second attempt; receipt number preserved & never reused.<br>- `REQ-FIN-010`: Payment at Branch A Day 1, Reversal on Day 2 (with Branch B context) updates Day 2 Branch A only; Day 1 unchanged.<br>- `REQ-NFR-004`: Redis catalog cache hit, invalidation on write, and past-day collection caching. |
| **Concurrency Tests** (`StudentFeeLedger.ConcurrencyTests`) | xUnit + Testcontainers PostgreSQL + **2 simultaneous API host instances** | - `REQ-FIN-006` & `REQ-FIN-012`: 20 concurrent payment requests across 2 API instances on one student with `due = 5000` (e.g., 1000 each) -> **exactly 5 succeed (`201`), 15 return `422`**, final `due == 0`.<br>- `REQ-FIN-009`: 50 concurrent payments on same branch mixed with intentional `422` failures -> **zero receipt gaps, zero duplicates**, exact contiguous 10-digit sequence.<br>- `REQ-FIN-007`: 10 concurrent reversal requests on same payment -> **exactly 1 succeeds, 9 return `409`**. |
| **Frontend / UI Tests** | Vitest + React Testing Library + Playwright | - `REQ-UI-008`: Rapid double-click on `"টাকা নাও"` and `"Reverse"` sends exactly 1 POST.<br>- `REQ-UI-009`: Browser mocked to `UTC` and `America/New_York` still formats all dates/times in `Asia/Dhaka`.<br>- `REQ-UI-010`: Network down / `422` / `409` shows clear banner, never blank page. |
| **Load Test (Bonus)** | k6 / NBomber script | - `REQ-BON-002`: High-concurrency admission + payment burst simulation against running API + PostgreSQL + Redis, plus post-run SQL gap/overpayment audit check. |
