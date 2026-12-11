# Phase 05 Status Report — Branch Management Module

**Project:** Student Fee & Due Ledger  
**Client:** Onnorokom Projukti Limited  
**Phase:** Phase 05 of 12  
**Date (Asia/Dhaka):** 2026-12-11  

---

## 1. Deliverables Implemented

### Backend (`backend/src/`)
- **Application (`Application/Branches/`):**
  - `BranchDtos.cs` (`BranchDto`, `CreateBranchRequest`)
  - `BranchCacheKeys.cs` (`ledger:branches:all`, TTL 10 minutes)
  - `IBranchRepository.cs`
  - `CreateBranchRequestValidator.cs` (required non-blank name <= 120 chars; optional 2-digit code `01`–`99`)
  - `CreateBranchHandler.cs` (validates request, creates branch + counter, invalidates Redis cache after commit)
  - `GetBranchesHandler.cs` (read-through Redis cache with transparent DB fallback on miss/error)
  - Registered handlers in `Application/DependencyInjection.cs`
- **Infrastructure (`Infrastructure/Persistence/Repositories/BranchRepository.cs`):**
  - Uses PostgreSQL `SELECT pg_advisory_xact_lock(1001)` inside `READ COMMITTED` transaction to serialize branch code allocation across multiple app instances.
  - Enforces case-insensitive trimmed branch name uniqueness and code uniqueness (with PostgreSQL `23505` unique violation mapped to `409 Conflict`).
  - Atomically inserts both `Branch` and `BranchReceiptCounter` (`LastSequence = 0`) in one transaction.
- **API (`API/Controllers/BranchesController.cs`):**
  - `GET /branches` (`200 OK`)
  - `POST /branches` (`201 Created`, `400 Bad Request`, `409 Conflict`, `422 Unprocessable Entity`)

### Frontend (`frontend/src/`)
- **Branches Feature (`src/features/branches/`):**
  - `types.ts`, `branchesApi.ts` (real `GET /branches` and `POST /branches` calls, zero mock data)
  - `BranchContext.tsx` (loads branches on mount, manages persistent `activeBranchId`, updates live on creation)
  - `BranchForm.tsx` (name + optional 2-digit code, client validation, double-submit guard via `useAsyncAction`, success & error alerts)
  - `BranchList.tsx` (loading state, error + retry state, empty state, BDT formatted timestamps)
  - `BranchManagement.tsx`
- **Integration (`src/layouts/MainLayout.tsx`, `src/pages/SetupPage.tsx`, `src/App.tsx`):**
  - Global top-bar Active Branch Dropdown wired to `BranchContext`.
  - Setup (Admin) page wired to `BranchManagement` (Programs & Courses intentionally deferred to Phase 06).

### Documentation Updates
- `docs/API-CONTRACTS.md` — Added Phase 05 advisory-lock and Redis caching notes for `POST /branches` and `GET /branches`.
- `docs/REQUIREMENT-TRACEABILITY.md` — Updated `REQ-UI-001`, `REQ-UI-002`, `REQ-API-001`, and `REQ-API-002` evidence.
- `docs/DECISIONS.md` — Added `DEC-12` documenting `pg_advisory_xact_lock(1001)` for conflict-free cross-instance branch code allocation.

---

## 2. Build & Test Results (Observed)

| Check | Status | Details |
|---|---|---|
| Backend Build (`dotnet build ... --no-restore --disable-build-servers -m:1 -nr:false -p:UseSharedCompilation=false`) | **Passed** | `0 Warning(s)`, `0 Error(s)`. |
| Backend Unit Tests (`UnitTests`: 24 tests, including 8 new `BranchHandlersTests`) | **Passed** | **24/24 passed** (valid creation + cache invalidation, invalid inputs, duplicate name/code `ConflictException`, cache hit/miss). |
| Backend `HealthEndpointTests` | **Passed** | **1/1 passed** (`/health/live` -> HTTP `200`). |
| Live Swagger OpenAPI Verification (`http://localhost:8080/swagger/v1/swagger.json`) | **Passed** | `API Ready: True`, Swagger JSON includes `/branches`. |
| Frontend Prettier (`format:check`), `tsc --noEmit`, ESLint (`lint`) | **Passed** | All exited `0`. |
| Frontend Tests (`vitest run`) | **Passed** | **6/6 passed** (`dhakaTime.test.ts` 2/2, `HealthStatusBanner.test.tsx` 2/2, `BranchManagement.test.tsx` 2/2). |
| Frontend Build (`vite build`) | **Passed** | Production bundle built (`178.20 kB` JS) with 0 errors. |
| `BranchesEndpointTests` (PostgreSQL + API integration) | **Compiled, NOT YET EXECUTED** | Blocked: no `.env` PostgreSQL credentials configured for `localhost:5432` (and Docker/Redis unavailable on host). |
| Live Browser UI Verification against Running DB | **Blocked** | Requires running PostgreSQL (with `.env` credentials & migrations applied) so `POST /branches` and `GET /branches` persist in real DB from the browser UI. |

---

## 3. Restrictions Verified

- No Programs or Courses business modules implemented.
- No Phase 06 work started.
- No mock data left in production frontend code.

---

## 4. Next Action to Complete Live DB & UI Verification

1. Create `.env` from `.env.example` with local PostgreSQL 18 credentials (`student_fee_ledger` database) and start Redis (or Docker Compose when available).
2. Reply to run `dotnet ef database update`, execute `BranchesEndpointTests` + `PostgreSqlSchemaIntegrationTests`, and verify Branch Creation & Listing in the live UI against `http://localhost:8080`.
