# QA Audit & Test Verification Report — Student Fee & Due Ledger

**Phase:** Phase 11 — Complete Quality Assurance, Security and Performance Audit  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 1–4) and [REQUIREMENT-TRACEABILITY.md](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/docs/REQUIREMENT-TRACEABILITY.md)  
**Environment Audited:** Windows (`net8.0` on .NET SDK 9.0.319, Node.js v24.22.0); `.env` absent (`False`), Docker/Redis unavailable locally, PostgreSQL 18 installed on `localhost:5432` without configured project credentials.

---

## 1. Executed Test & Build Summary (Observed After Final Phase 11 Edit)

| Check / Suite | Command | Passed | Failed | Skipped | Notes |
|---|---|---:|---:|---:|---|
| **Backend Build** | `dotnet build backend\StudentFeeDueLedger.sln --no-restore --disable-build-servers -m:1 -nr:false -p:UseSharedCompilation=false` | All 6 projects | 0 | 0 | `0 Warning(s), 0 Error(s)` |
| **Backend Unit Tests** | `dotnet test backend\tests\UnitTests\StudentFeeDueLedger.UnitTests.csproj --no-build --disable-build-servers -m:1` | **69** | 0 | 0 | Pure domain/application logic, mocked repositories/cache/clock |
| **API Live Health Test** | `dotnet test backend\tests\IntegrationTests\StudentFeeDueLedger.IntegrationTests.csproj --no-build --disable-build-servers -m:1 --filter "FullyQualifiedName~HealthEndpointTests"` | **1** | 0 | 0 | Tests `/health/live` via `WebApplicationFactory<Program>` |
| **API Live Swagger Smoke** | Local `http://localhost:8080` probe via `Invoke-RestMethod` | **2 checks** | 0 | 0 | `/health/live` -> `Healthy`; Swagger reports all **8 paths** / **11 operations** |
| **Frontend Format & Lint** | `npm run format:check`, `npm run typecheck`, `npm run lint` | Passed | 0 | 0 | Prettier, TypeScript (`tsc --noEmit`), ESLint zero errors |
| **Frontend Vitest Suite** | `npm test` (`vitest run`) | **19** (10 files) | 0 | 0 | React Testing Library + JSDOM with mocked `fetch` |
| **Frontend Production Build** | `npm run build` (`tsc -b && vite build`) | Passed | 0 | 0 | 73 modules transformed (`dist/`) |
| **PostgreSQL Integration & Concurrency Suite** | Compiled inside `StudentFeeDueLedger.IntegrationTests.dll` (14 test methods across 6 test classes) | **0** | 0 | **14 (Not Run)** | **Blocked by environment:** `.env` missing; local PostgreSQL credentials & Redis unavailable |
| **Reproducible Load Script** | `node scripts/load-test.mjs` | **0** | 0 | **Not Run** | Script created at [load-test.mjs](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/scripts/load-test.mjs); requires live PostgreSQL + Redis + running API |

---

## 2. Requirement Traceability Audit Matrix

Legend:
- **Verified (Full Stack / Unit + Mock UI):** Domain/Application/UI logic verified automatically; PostgreSQL DB execution remains compiled-only until live DB credentials exist.
- **Verified (Build / Live Host):** Compiled cleanly and verified live on `http://localhost:8080`.
- **Blocked (Needs Live PostgreSQL/Redis):** Compiled test cases exist in `IntegrationTests`, awaiting live PostgreSQL/Redis `.env` to execute.
- **Not Implemented (Optional Bonus):** Explicitly out of mandatory scope.

| Req ID | Requirement Summary | Unit / Mocked Test Coverage | PostgreSQL Integration Test Method (Compiled; Not Run Locally) | Phase 11 Status |
|---|---|---|---|---|
| **REQ-UI-001** | No login; global cashier branch selector sets collecting branch | `AppShellAndBoundaries.test.tsx`, `PaymentForm.test.tsx` | Verified live Swagger & CORS wiring | **Verified (Mocked API / Live Shell)** |
| **REQ-UI-002** | Screen 1: Setup (Admin) — Branches, Programs, Courses, Fee Updates | `AppShellAndBoundaries.test.tsx`, `BranchManagement.test.tsx`, `ProgramManagement.test.tsx` | `BranchesEndpointTests`, `ProgramsAndCoursesEndpointTests` | **Verified (Component Tests); API DB Blocked** |
| **REQ-UI-003** | Screen 2: Student Admission — multi-course, discount %, preview & save | `AdmissionForm.test.tsx` | `StudentAdmissionEndpointTests` | **Verified (Component Tests); API DB Blocked** |
| **REQ-UI-004** | Screen 3: Student List — totals + search by name/mobile | `StudentListPage.test.tsx` | `StudentListAndCollectionEndpointTests` | **Verified (Component Tests); API DB Blocked** |
| **REQ-UI-005** | Screen 4: Student Details — snapshots, payment, receipt, reversal | `PaymentForm.test.tsx`, `ReversalFlow.test.tsx` | `PaymentsEndpointAndConcurrencyTests`, `ReversalEndpointAndConcurrencyTests` | **Verified (Component Tests); API DB Blocked** |
| **REQ-UI-006** | Screen 5: Daily Collection — branch + date filters, gross/reversals/net | `DailyCollectionPage.test.tsx` | `StudentListAndCollectionEndpointTests` | **Verified (Component Tests); API DB Blocked** |
| **REQ-UI-007** | Full end-to-end UI workflow without Postman/direct DB | Covered piecewise across 10 Vitest files | Pending live DB + browser E2E run | **Partial — Live E2E Blocked (No `.env` DB)** |
| **REQ-UI-008** | Prevent duplicate submits on rapid double-click (Payment & Reversal) | `PaymentForm.test.tsx`, `ReversalFlow.test.tsx` | `PaymentsEndpointAndConcurrencyTests` (`Idempotency-Key`) | **Verified (Component Tests); API DB Blocked** |
| **REQ-UI-009** | All dates/times formatted in `Asia/Dhaka` (UTC+6) | `dhakaTime.test.ts`, `AppShellAndBoundaries.test.tsx` | Server `DhakaTime` covered in `DhakaTimeTests` | **Verified (Unit + Component Tests)** |
| **REQ-UI-010** | Friendly error alerts (400/409/422/network) & ErrorBoundary recovery | `AppShellAndBoundaries.test.tsx`, `BranchManagement.test.tsx`, `PaymentForm.test.tsx`, `ReversalFlow.test.tsx` | All endpoint tests assert HTTP status codes | **Verified (Component Tests)** |
| **REQ-API-001..002** | `POST /branches`, `GET /branches` | `BranchHandlersTests` (Unit) | `BranchesEndpointTests.PostAndGetBranches_ValidDuplicateAndInvalidRequests_WorkEndToEndWithPostgreSqlAndCacheInvalidation` | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-API-003..005** | `POST /programs`, `GET /programs`, `PATCH /courses/{courseId}` | `ProgramAndCourseHandlersTests` (Unit) | `ProgramsAndCoursesEndpointTests.ProgramsAndCoursesEndpoints_HandleValidationConflictsFeeUpdatesAndPreserveStudentSnapshots` | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-API-006** | `POST /students` | `AdmitStudentHandlerTests` (Unit) | `StudentAdmissionEndpointTests.PostStudents_CoversNormalMultiCourseZeroPayableValidationRollbackAndSnapshotImmutability` | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-API-007** | `GET /students` | `GetStudentsHandlerTests` (Unit) | `StudentListAndCollectionEndpointTests.StudentListAndDailyCollection_VerifySearchDhakaBoundariesAndCrossBranchHistoricalReversals` | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-API-008..009** | `GET /students/{studentId}`, `POST /students/{studentId}/payments` | `RecordPaymentHandlerTests` (Unit) | `PaymentsEndpointAndConcurrencyTests` (3 integration methods including 20-request concurrency + 10-student contention) | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-API-010** | `POST /payments/{paymentId}/reversal` | `ReversePaymentHandlerTests` (Unit) | `ReversalEndpointAndConcurrencyTests` (2 integration methods including 10 simultaneous reversals across 2 instances) | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-API-011** | `GET /branches/{branchId}/collections?date=YYYY-MM-DD` | `GetDailyCollectionHandlerTests` (Unit) | `StudentListAndCollectionEndpointTests` | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-FIN-001..003** | Whole-Taka ints, discount 0–100 (max 2 decimals), MidpointAwayFromZero & exact sum allocation | `FeeCalculatorTests`, `DomainLedgerRulesTests` | `PostgreSqlSchemaIntegrationTests` check constraints | **Unit Verified; DB Constraint Run Blocked** |
| **REQ-FIN-004** | Historical fee snapshot immutability | `DomainLedgerRulesTests` | `PostgreSqlSchemaIntegrationTests`, `ProgramsAndCoursesEndpointTests`, `StudentAdmissionEndpointTests` | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-FIN-005..008** | Due calculation excluding reversals, 422 overpayment, immutable payment/409 single reversal, retired receipt preservation | `DomainLedgerRulesTests`, `RecordPaymentHandlerTests`, `ReversePaymentHandlerTests` | `PaymentsEndpointAndConcurrencyTests`, `ReversalEndpointAndConcurrencyTests`, `PostgreSqlSchemaIntegrationTests` | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-FIN-009..012** | Gapless 10-digit branch receipts, `Asia/Dhaka` business dates, future `receivedAt` rejection, cross-instance student row locking | `DhakaTimeTests`, `EntityValidationTests`, `DomainLedgerRulesTests` | `PaymentsEndpointAndConcurrencyTests`, `ReversalEndpointAndConcurrencyTests`, `StudentListAndCollectionEndpointTests` | **Unit Verified; PostgreSQL Run Blocked** |
| **REQ-NFR-001..006** | .NET 8+ Clean Architecture, React 18/TS/Vite, Redis, `http://localhost:8080`, Git hygiene | `dotnet build`, `vite build`, `/health/live`, Swagger probe | Multi-instance tests compiled in `IntegrationTests`; Redis health live check requires running Redis | **Verified (Build & Live HTTP); Multi-Instance DB/Redis Run Blocked** |
| **REQ-BON-001** | Branch due report broken down by program (Optional) | — | — | **Not Implemented (Optional Bonus)** |
| **REQ-BON-002** | Load test script and recorded measurements | Script authored (`scripts/load-test.mjs`) | — | **Script Ready; Execution Blocked (No `.env` DB)** |

---

## 3. Defects Found & Remediated During Phase 11

1. **Historical Daily Collection Cache Staleness (`RecordPaymentHandler` & `ReversePaymentHandler`):**
   - **Defect:** `GetDailyCollectionHandler` caches past closed dates (`dhakaDate < TodayDhakaDate`) in Redis. Recording a backdated payment (`receivedAt` on a past day) or reversing a past-day payment today (which flips `IsReversed` on that payment's row in the historical report) did not evict the cached report key `ledger:collections:{branchId}:{date}`.
   - **Root Fix:** Added `[JsonIgnore] DateTimeOffset? OriginalReceivedAt = null` to `PaymentReversalDto`, projected `p."ReceivedAt"` inside `ReversalRepository.LockPaymentRowAsync`, and invalidated `CollectionCacheKeys.DailyCollection(branchId, date)` in both `RecordPaymentHandler` and `ReversePaymentHandler`. Added regression tests (`HandleAsync_InvalidatesDailyCollectionCacheForReceivedDhakaDate`, `HandleAsync_InvalidatesCachedReportForOriginalPaymentDhakaDate`).
2. **Test Suite Hardening:**
   - Added 14 new backend unit assertions (`DomainLedgerRulesTests`, cache invalidation unit tests -> total **69** passing unit tests).
   - Added explicit DB receipt counter invariance assertions (`BranchReceiptCounters.LastSequence` unchanged after 400/422 rollbacks) and 10-distinct-student dual-instance contention test (`ConcurrentPaymentsAcrossTenDifferentStudents_SerializeBranchCountersWithoutGapsOrDeadlocks`) in `PaymentsEndpointAndConcurrencyTests.cs`.
   - Added 3 frontend component/timezone/error-boundary tests (`AppShellAndBoundaries.test.tsx` -> total **19** passing Vitest tests across 10 files).

---

## 4. Remaining Gap to Full Live Database & Load Sign-Off

The 14 PostgreSQL integration/concurrency tests and `scripts/load-test.mjs` could not execute in this local audit pass because `.env` is absent (`Test-Path .env = False`), Redis is not running on port `6379`, and host PostgreSQL requires database credentials not configured in this environment. Running them once `.env` and PostgreSQL/Redis services are started is mandatory before treating PostgreSQL runtime behavior as empirically verified.
