# Phase 07 Status Report — Student Admission & Fee Calculation

**Project:** Student Fee & Due Ledger  
**Client:** Onnorokom Projukti Limited  
**Phase:** Phase 07 of 12  
**Date (Asia/Dhaka):** 2026-12-11  

---

## 1. Deliverables Implemented

### Backend (`backend/src/`)
- **Application (`Application/Students/`):**
  - `StudentAdmissionDtos.cs` (`AdmitStudentRequest`, `StudentAdmissionDto`, `AdmittedCourseDto`)
  - `IStudentAdmissionRepository.cs`
  - `AdmitStudentRequestValidator.cs` (validates branch, program, student name <= 150, mobile <= 30, >= 1 distinct course IDs, discount `0..100` with max `2` decimal places)
  - `AdmitStudentHandler.cs` (validates request, normalizes fields, delegates to transactional repository, logs admission snapshot totals)
  - Registered `IAdmitStudentHandler` in `Application/DependencyInjection.cs`
- **Infrastructure (`Infrastructure/Persistence/Repositories/StudentAdmissionRepository.cs`):**
  - Runs inside a `READ COMMITTED` PostgreSQL transaction.
  - Reads branch, program, and authoritative current course fees **directly from PostgreSQL** (`ProgramCourses` + `Courses`), never from Redis cache.
  - Rejects any course not belonging to the chosen program with `400 Bad Request` (`INVALID_COURSE_PROGRAM_COMBINATION`).
  - Uses `Student.Admit(...)` & `FeeCalculator.CalculateAdmissionFees(...)` (`decimal` + `MidpointRounding.AwayFromZero` + Largest Remainder course-wise allocation, supporting `0%` and `100%` zero-payable).
  - Saves `Students` and all `StudentCourses` snapshots atomically.
  - Registered `IStudentAdmissionRepository` in `Infrastructure/DependencyInjection.cs`.
- **API (`API/Controllers/StudentsController.cs`):**
  - `POST /students` (`201 Created`, `400 Bad Request`, `404 Not Found`)

### Frontend (`frontend/src/features/admission/` & `frontend/src/pages/AdmissionPage.tsx`)
- `types.ts`, `admissionApi.ts` (`POST /students`)
- `feePreview.ts` — Integer basis-point scaled live fee preview matching backend `MidpointAwayFromZero` and Largest Remainder course allocation without IEEE-754 floating-point drift.
- `AdmissionForm.tsx` & `AdmissionPage.tsx`:
  - Loads branches (`BranchContext`) and programs (`usePrograms`) from real APIs.
  - Filters available courses by selected program with multi-course checkboxes.
  - Validates inputs & discount precision (`0–100`, max 2 decimals).
  - Renders Live Fee Preview (Course-wise Fee, Discount, Payable + Totals) and post-save Authoritative Server Snapshot card (supporting `৳ 0` payable at 100% discount).
  - Prevents duplicate submissions via `useAsyncAction` (ref + `isSubmitting` guard).

### Documentation Updates
- `docs/API-CONTRACTS.md` — Updated `POST /students` implementation notes.
- `docs/REQUIREMENT-TRACEABILITY.md` — Updated `REQ-UI-003` and `REQ-API-006`.

---

## 2. Build & Test Results (Observed)

| Check | Status | Details |
|---|---|---|
| Backend Build (`dotnet build ... --no-restore --disable-build-servers -m:1 -nr:false -p:UseSharedCompilation=false`) | **Passed** | `0 Warning(s)`, `0 Error(s)`. |
| Backend Unit Tests (`UnitTests`: 34 tests, including 5 new `AdmitStudentHandlerTests`) | **Passed** | **34/34 passed** (0% & 100% zero-payable discounts, midpoint rounding `87.5 -> 88`, Largest Remainder allocation, excess decimals, out-of-range discounts, duplicate courses). |
| Backend `HealthEndpointTests` | **Passed** | **1/1 passed** (`/health/live` -> HTTP `200`). |
| Live Swagger OpenAPI Verification (`http://localhost:8080/swagger/v1/swagger.json`) | **Passed** | `API Ready: True`; `/students` present, `/payments` absent. |
| Frontend Prettier (`format:check`), `tsc --noEmit`, ESLint (`lint`) | **Passed** | All exited `0`. |
| Frontend Tests (`vitest run`) | **Passed** | **10/10 passed** across 5 files (including 2 new tests in `AdmissionForm.test.tsx`). |
| Frontend Build (`vite build`) | **Passed** | Production bundle built (`194.58 kB` JS) with 0 errors. |
| `StudentAdmissionEndpointTests` (PostgreSQL + API integration) | **Compiled, NOT YET EXECUTED** | Blocked: no `.env` PostgreSQL credentials configured for `localhost:5432` (and Docker/Redis unavailable on host). |
| Live Browser UI Verification against Running DB | **Blocked** | Requires `.env` PostgreSQL credentials and applied migrations so `POST /students` executes against live PostgreSQL. |

---

## 3. Restrictions Verified

- No Student List (`GET /students`) or Student Details (`GET /students/{studentId}`) implemented.
- No Payment module implemented.
- No Phase 8 work started.
- Zero floating-point money calculations used.
