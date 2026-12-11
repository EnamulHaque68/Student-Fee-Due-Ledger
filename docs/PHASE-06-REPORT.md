# Phase 06 Status Report — Program & Course Management

**Project:** Student Fee & Due Ledger  
**Client:** Onnorokom Projukti Limited  
**Phase:** Phase 06 of 12  
**Date (Asia/Dhaka):** 2026-12-11  

---

## 1. Deliverables Implemented

### Backend (`backend/src/`)
- **Application (`Application/Programs/`):**
  - `ProgramDtos.cs` (`ProgramDto`, `CourseDto`, `CreateProgramRequest`, `CreateProgramCourseItem`, `UpdateCourseFeeRequest`)
  - `ProgramCacheKeys.cs` (`ledger:programs:all`, TTL 10 minutes)
  - `IProgramRepository.cs`
  - `CreateProgramRequestValidator.cs` (`CreateProgramRequestValidator`, `UpdateCourseFeeRequestValidator`) — validates non-blank program/course names, optional batch composition (`"{name} - {batch}"` <= 150 chars), >= 1 course, unique course names within a program, and positive whole-Taka fees (`> 0`).
  - `CreateProgramHandler.cs`, `GetProgramsHandler.cs`, `UpdateCourseFeeHandler.cs` — handle validation, cache read-through (`GET /programs`), and post-commit Redis invalidation (`POST /programs`, `PATCH /courses/{courseId}`).
  - Registered handlers in `Application/DependencyInjection.cs`.
- **Infrastructure (`Infrastructure/Persistence/Repositories/ProgramRepository.cs`):**
  - `CreateProgramWithCoursesAsync`: transactional creation (`READ COMMITTED`) of `Program`, `Course`s, and `ProgramCourse` links; maps case-insensitive duplicate program names and `23505` violations to `ConflictException` (`409`).
  - `GetAllWithCoursesAsync`: returns programs with associated courses and current fees.
  - `UpdateCourseFeeAsync`: updates `Courses.CurrentFee` & `Courses.UpdatedAt` only (`404 EntityNotFoundException` if missing); **never modifies `StudentCourses` or `Students` historical fee snapshots**.
  - Registered `IProgramRepository` in `Infrastructure/DependencyInjection.cs`.
- **API (`API/Controllers/`):**
  - `ProgramsController.cs` (`POST /programs` -> `201 Created`, `GET /programs` -> `200 OK`)
  - `CoursesController.cs` (`PATCH /courses/{courseId}` -> `200 OK`, `400 Bad Request`, `404 Not Found`)

### Frontend (`frontend/src/features/programs/` & `frontend/src/pages/SetupPage.tsx`)
- `types.ts`, `programsApi.ts` (`getPrograms`, `createProgram`, `updateCourseFee`), `usePrograms.ts`
- `ProgramForm.tsx` — Program Name, optional Batch Information, dynamic multi-course builder (`+ Add Course` / `Remove`), whole-Taka fee validation, double-submit guard, success & error banners.
- `ProgramList.tsx` — Programs table, **View Details** selection panel showing associated courses and current fees, inline **Edit Fee** / **Save Fee** (`PATCH /courses/{courseId}`) with whole-Taka validation and historical-snapshot reminder.
- `ProgramManagement.tsx` & updated `SetupPage.tsx` (Screen 1: Setup Admin now provides Branch Management + Program & Course Management).

### Documentation Updates
- `docs/API-CONTRACTS.md` — Documented optional `batch` composition, transactional persistence, and Redis `ledger:programs:all` caching/invalidation for APIs #3–#5.
- `docs/REQUIREMENT-TRACEABILITY.md` — Updated `REQ-UI-002`, `REQ-API-003`, `REQ-API-004`, and `REQ-API-005`.
- `docs/DECISIONS.md` — Added `DEC-13` documenting Program Name + optional Batch composition.

---

## 2. Build & Test Results (Observed)

| Check | Status | Details |
|---|---|---|
| Backend Build (`dotnet build ... --no-restore --disable-build-servers -m:1 -nr:false -p:UseSharedCompilation=false`) | **Passed** | `0 Warning(s)`, `0 Error(s)`. |
| Backend Unit Tests (`UnitTests`: 29 tests, including 5 new `ProgramAndCourseHandlersTests`) | **Passed** | **29/29 passed** (multi-course + batch creation, cache invalidation, invalid fees/duplicates, cache hit/miss, fee update + `404` + historical student snapshot invariance). |
| Backend `HealthEndpointTests` | **Passed** | **1/1 passed** (`/health/live` -> HTTP `200`). |
| Live Swagger OpenAPI Verification (`http://localhost:8080/swagger/v1/swagger.json`) | **Passed** | `API Ready: True`; `/programs` and `/courses/{courseId}` present in Swagger JSON. |
| Frontend Prettier (`format:check`), `tsc --noEmit`, ESLint (`lint`) | **Passed** | All exited `0`. |
| Frontend Tests (`vitest run`) | **Passed** | **8/8 passed** across 4 files (including 2 new tests in `ProgramManagement.test.tsx`). |
| Frontend Build (`vite build`) | **Passed** | Production bundle built (`186.82 kB` JS) with 0 errors. |
| `ProgramsAndCoursesEndpointTests` (PostgreSQL + API integration) | **Compiled, NOT YET EXECUTED** | Blocked: no `.env` PostgreSQL credentials configured for `localhost:5432` (and Docker/Redis unavailable on host). |
| Live Browser UI Verification against Running DB | **Blocked** | Requires `.env` PostgreSQL credentials and applied migrations so `POST /programs`, `GET /programs`, and `PATCH /courses/{courseId}` execute against live PostgreSQL. |

---

## 3. Restrictions Verified

- No Student Admission module implemented.
- No Payment module implemented.
- No Phase 7 work started.
- Historical `StudentCourses` snapshots are untouched by `PATCH /courses/{courseId}`.
