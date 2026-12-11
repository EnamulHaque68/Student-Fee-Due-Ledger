# Phase 04 Status Report — Database Implementation & EF Core

**Project:** Student Fee & Due Ledger  
**Client:** Onnorokom Projukti Limited  
**Phase:** Phase 04 of 12  
**Date (Asia/Dhaka):** 2026-12-11  

---

## 1. Deliverables Implemented

### Domain Entities & Financial Engine (`backend/src/Domain/`)
- `Entities/Branch.cs` — `Id`, `Code` (`01`–`99`), `Name`, `CreatedAt`, `ReceiptCounter`.
- `Entities/Program.cs` — `Id`, `Name`, `CreatedAt`, `ProgramCourses`.
- `Entities/Course.cs` — `Id`, `Name`, `CurrentFee` (`bigint > 0`), `CreatedAt`, `UpdatedAt`, `UpdateFee(...)`.
- `Entities/ProgramCourse.cs` — Normalized join entity `(ProgramId, CourseId)`.
- `Entities/Student.cs` — `Id`, `AdmissionBranchId`, `ProgramId`, `Name`, `Mobile`, `DiscountPercent`, `TotalFee`, `TotalDiscount`, `TotalPayable`, `AdmittedAt`, `Courses`, `Payments`, `Admit(...)`, `CalculateDue(...)`.
- `Entities/StudentCourse.cs` — Immutable admission snapshot (`CourseNameSnapshot`, `FeeSnapshot`, `DiscountAllocated`, `PayableAmount`).
- `Entities/Payment.cs` — Immutable payment (`StudentId`, `BranchId`, `ReceiptNumber`, `Amount`, `ReceivedAt`, `CreatedAt`) enforcing `ReceivedAt <= CreatedAt`.
- `Entities/PaymentReversal.cs` — Immutable 1:1 reversal (`PaymentId`, `Reason`, `ReversedAt`).
- `Entities/BranchReceiptCounter.cs` — Transactional counter (`BranchId`, `LastSequence`, `UpdatedAt`) + `FormatReceiptNumber(...)` (10-digit `BBSSSSSSSS`).
- `Services/FeeCalculator.cs` — `MidpointRounding.AwayFromZero` total discount + Largest Remainder course-wise discount allocation.

### EF Core Configurations, DbContext & Migrations (`backend/src/Infrastructure/`)
- `Persistence/Configurations/` — 9 separate `IEntityTypeConfiguration<T>` classes (`BranchConfiguration`, `ProgramConfiguration`, `CourseConfiguration`, `ProgramCourseConfiguration`, `StudentConfiguration`, `StudentCourseConfiguration`, `PaymentConfiguration`, `PaymentReversalConfiguration`, `BranchReceiptCounterConfiguration`) with `DeleteBehavior.Restrict` on all FKs, whole-Taka `bigint` columns, `numeric(5,2)` discount precision, `char(10)` fixed receipt column, check constraints, and unique indexes.
- `Persistence/AppDbContext.cs` & `AppDbContextFactory.cs` — All 9 `DbSet<>` properties + design-time factory.
- `Persistence/Migrations/20261211012550_InitialLedgerSchema.cs` — Generated EF Core migration including functional case-insensitive indexes (`UX_Branches_Name_Lower`, `UX_Programs_Name_Lower`, `IX_Students_Name_Lower`); generated idempotent PostgreSQL DDL SQL reviewed cleanly.
- `backend/.config/dotnet-tools.json` — Local `dotnet-ef` `8.0.11` manifest.

### Tests (`backend/tests/`)
- `UnitTests/FeeCalculatorTests.cs` & `UnitTests/EntityValidationTests.cs` — 12 new unit tests covering rounding (`87.5 -> 88`), Largest Remainder allocation, discount precision/bounds, branch code format, receipt format, future `receivedAt`, and blank reversal reason.
- `IntegrationTests/PostgreSqlSchemaIntegrationTests.cs` — 5 real PostgreSQL integration tests covering migration execution, relationships (`ProgramCourses` composite FK & `ON DELETE RESTRICT`), check constraints, unique receipt number (`23505`), single reversal per payment (`23505`), and immutable fee snapshots.

---

## 2. Build & Test Results (Observed)

| Check | Status | Details |
|---|---|---|
| `dotnet build backend/StudentFeeDueLedger.sln --no-restore --disable-build-servers -m:1 -nr:false -p:UseSharedCompilation=false` | **Passed** | `0 Warning(s)`, `0 Error(s)` across all 6 projects. |
| `dotnet tool run dotnet-ef migrations script --idempotent ...` | **Passed** | Generated and verified complete PostgreSQL DDL for all 9 tables, PKs, FKs (`ON DELETE RESTRICT`), check constraints, and indexes. |
| `UnitTests` (`dotnet test ...`) | **Passed** | **16/16 tests passed** (`DhakaTimeTests`, `DomainExceptionTests`, `FeeCalculatorTests`, `EntityValidationTests`). |
| `IntegrationTests` (`HealthEndpointTests`) | **Passed** | **1/1 passed** (`/health/live` -> HTTP 200). |
| `PostgreSqlSchemaIntegrationTests` (5 tests) | **Compiled, NOT YET EXECUTED** | Blocked: no `.env` / PostgreSQL credentials configured for `localhost:5432` (and Docker/WSL2 not installed). |
| Apply EF Core Migration (`dotnet ef database update`) | **NOT YET APPLIED** | Blocked: requires `.env` with valid PostgreSQL connection string for development database. |

---

## 3. Blocker to Finalize Phase 04 Verification

To apply `InitialLedgerSchema` to the development database and execute all 5 `PostgreSqlSchemaIntegrationTests` against PostgreSQL 18 (`localhost:5432`):
1. Create `.env` (from `.env.example`) at the repository root with valid `ConnectionStrings__PostgreSQL` credentials (and ensure the target database, e.g. `student_fee_ledger`, exists or the configured user has permission).
2. Reply so I can run `dotnet ef database update` and execute `PostgreSqlSchemaIntegrationTests` before marking Phase 04 complete.
