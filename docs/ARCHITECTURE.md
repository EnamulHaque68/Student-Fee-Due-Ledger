# System Architecture — Student Fee & Due Ledger

**Backend:** .NET 8 (Clean Architecture, EF Core, Npgsql, StackExchange.Redis)  
**Frontend:** React 18, TypeScript, Vite, Tailwind CSS

---

## 1. Clean Architecture & Dependency Direction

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
Centralized `GlobalExceptionHandler : IExceptionHandler` converts unhandled and domain exceptions into consistent RFC 7807 `ProblemDetails` JSON with a human-readable `detail` message so the UI never shows blank pages or raw stack traces:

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

## 4. `Asia/Dhaka` Business-Date & Reporting Design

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

## 5. Redis Caching Design

### Core Invariant
> **NEVER cache authoritative student balances (`totalPaid`, `due`), payment lists, or `BranchReceiptCounters` in Redis.** All financial mutations and due calculations MUST read/lock directly from PostgreSQL.

### Cache Keys, TTL & Invalidation

| Cache Key | Cached Payload | TTL | Invalidation Trigger | Rationale |
|---|---|---|---|---|
| `ledger:branches:all` | Serialized list of branches (`GET /branches`) | `10 min` | Delete key on `POST /branches` | Read on every page load by top branch dropdown; rarely changes. |
| `ledger:programs:all` | Serialized programs + courses + current fees (`GET /programs`) | `10 min` | Delete key on `POST /programs` and `PATCH /courses/{courseId}` | Read heavily during admission & setup; small payload; strictly invalidated on fee/program changes. |
| `ledger:collections:{branchId}:{yyyy-MM-dd}` | Daily collection report DTO **ONLY when `date < currentDhakaDate`** | `60 min` | Never changes once Dhaka day has closed! | Historical daily collection reports never change even if payments are reversed later; past-day reports are immutable snapshots ideal for caching. Today's (`>= currentDhakaDate`) report is never cached so live cash reconciliation is always real-time. |

### Resilience & Graceful Degradation
- Wrap Redis `GET`/`SET`/`DEL` calls in a safe `ICacheService` with short timeouts (`500ms`) and `try/catch` warning logs: if Redis is temporarily unavailable, reads seamlessly fall back to PostgreSQL without failing financial operations.
- On writes (`POST /branches`, `POST /programs`, `PATCH /courses/{courseId}`), invalidate cache keys **after** the PostgreSQL transaction commits.

---

## 6. Frontend Architecture

- **Stack:** React 18+, TypeScript, Vite (`frontend/`), React Router (`react-router-dom`), Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form + Zod.
- **Environment Variable:** `VITE_API_BASE_URL` (default `http://localhost:8080`).

### Directory Structure (`frontend/src/`)
```
src/
├── components/           # Shared layout/UI primitives, ErrorBoundary, ErrorAlert, LoadingState
│   └── ui/               # Reusable shadcn/ui primitives (button, card, dialog, input, select, table, etc.)
├── features/             # Feature modules (API wrappers, types, hooks, forms, and tests)
│   ├── admission/        # AdmissionForm + live whole-taka fee preview
│   ├── branches/         # BranchContext (active cashier branch persisted in localStorage) + setup UI
│   ├── collections/      # DailyCollection API types + tests
│   ├── payments/         # PaymentForm, PaymentReceiptCard, ReversalModal
│   ├── programs/         # ProgramForm, ProgramList, usePrograms
│   └── students/         # Student list API + tests
├── hooks/                # useAsyncAction, useHealthCheck
├── layouts/              # MainLayout (collapsible sidebar, top bar, active cashier branch selector)
├── lib/                  # queryClient, Tailwind class helpers
├── pages/                # Route pages: Overview, Setup, Admission, StudentList, StudentDetailsHub, StudentDetails, DailyCollection
├── services/             # apiClient.ts (ProblemDetails parser), healthService.ts
└── utils/                # dhakaTime.ts (Intl Asia/Dhaka), currency.ts (whole-taka BDT), env.ts
```

### Routing Map
- `/` -> `OverviewPage` (Operational overview derived from branches, programs, students, and daily collection APIs)
- `/setup` -> `SetupPage` (Branch, Program, and Course fee management)
- `/admission` -> `AdmissionPage` (Student Admission + course-wise fee/discount breakdown)
- `/students` -> `StudentListPage` (Searchable student ledger table by name or mobile)
- `/student-details` -> `StudentDetailsHubPage` (Quick student lookup jump-off view)
- `/students/:studentId` -> `StudentDetailsPage` (Course snapshots, Take Payment form, Reverse Payment modal, printable 10-digit receipt)
- `/collections` -> `DailyCollectionPage` (Branch + `Asia/Dhaka` date report: gross, reversals, net)

### Double-Submit & Error-Handling Mechanics
- Every mutating action (`Take Payment`, `Reverse`, `Admit Student`, `Create Branch`, etc.) uses both React `isSubmitting` state AND a synchronous `useRef<boolean>` guard so two rapid clicks within the same render frame send **only 1 HTTP request**.
- All API errors (`422` overpayment, `409` already reversed, `400` validation, `Failed to fetch` when backend is down) are parsed into clear messages and rendered in `<ErrorAlert />`; a top-level `<ErrorBoundary />` catches unexpected render failures so the user never sees a blank page.

---

## 7. Test Strategy

| Test Layer | Tooling | Coverage Scope |
|---|---|---|
| **Domain & Application Unit Tests** (`UnitTests`) | xUnit, FluentAssertions | Whole-Taka enforcement, `discountPercent` bounds (`0..100`, max 2 decimals), `MidpointAwayFromZero` (`87.5 -> 88`), Largest Remainder course discount allocation (`SUM(courseDiscount) == totalDiscount`), due calculation, and `Asia/Dhaka` `[startUtc, endUtc)` boundaries. |
| **API & PostgreSQL Integration Tests** (`IntegrationTests`) | xUnit, `WebApplicationFactory`, Npgsql | Full HTTP contracts across all 11 APIs, post-admission `PATCH /courses/{id}` snapshot immutability, single reversal constraint (`409`), cross-branch/next-day reversal attribution, and health checks. |
| **PostgreSQL Concurrency Tests** (`IntegrationTests`) | xUnit + concurrent Npgsql connections | Parallel payment attempts against one student row (`422` overpayment protection), concurrent branch receipt generation (`0` gaps, `0` duplicates), and simultaneous reversal races (`1` succeeds, others `409`). |
| **Frontend Component & UI Tests** | Vitest, React Testing Library | Rapid double-click prevention on payment/reversal forms, `Asia/Dhaka` formatting independent of browser timezone, and error/loading/empty states. |
| **Load Verification** | Node script ([`load-test.mjs`](../scripts/load-test.mjs)) | High-concurrency admission and payment bursts against running API + PostgreSQL + Redis, plus post-run balance and receipt checks. |
