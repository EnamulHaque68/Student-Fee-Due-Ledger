# QA & Test Verification Summary — Student Fee & Due Ledger

---

## 1. Automated Verification Summary

| Suite / Check | Command | Result | Notes |
|---|---|---|---|
| **Backend Build** | `dotnet build backend/StudentFeeDueLedger.sln` | **0 Warnings, 0 Errors** | Targets `net8.0` across all 6 projects |
| **Backend Unit Tests** | `dotnet test backend/tests/UnitTests/StudentFeeDueLedger.UnitTests.csproj` | **69 / 69 Passed** | `FeeCalculator`, `DhakaTime`, `Branch`, `Program`, `Student`, `Payment`, `Reversal`, cache invalidation |
| **Health & Cloud Parser Integration Tests** | `dotnet test backend/tests/IntegrationTests/StudentFeeDueLedger.IntegrationTests.csproj --filter "FullyQualifiedName~HealthEndpointTests\|FullyQualifiedName~CloudConnectionStringParserTests"` | **5 / 5 Passed** | Live `/health/live` test + Neon/Upstash URI normalization |
| **Frontend Static Checks** | `npm run format:check`, `npm run typecheck`, `npm run lint` | **Passed** | Prettier, TypeScript (`tsc --noEmit`), ESLint |
| **Frontend Component Tests** | `npm test` (`vitest run`) | **20 / 20 Passed (10 files)** | React Testing Library + JSDOM (mocked `fetch`) |
| **Frontend Production Build** | `npm run build` (`tsc -b && vite build`) | **Passed** | Production bundle output under `frontend/dist/` |
| **PostgreSQL Integration & Concurrency Suite** | `dotnet test backend/tests/IntegrationTests/StudentFeeDueLedger.IntegrationTests.csproj` | **Compiled (14 DB tests unexecuted locally)** | Requires live `.env` PostgreSQL credentials and Redis |
| **Load & Concurrency Benchmark** | `BASE_URL=http://localhost:8080 CONCURRENCY=20 node scripts/load-test.mjs` | **Script ready (not executed locally)** | Requires running PostgreSQL + API |

---

## 2. Covered Test Scenarios

- **Financial Rules & Snapshots:** Whole-Taka integer checks, `0`–`100` discount with max 2 decimals, `MidpointRounding.AwayFromZero` (`87.5 -> 88`), Hamilton largest-remainder allocation, zero payable (`100%` discount), and snapshot immutability when `PATCH /courses/{courseId}` updates catalog fees.
- **Receipts & Concurrency (Compiled in `IntegrationTests`):** Gapless 10-digit receipts (`0010000001`), rollback counter invariance after `400`/`422` errors, `Idempotency-Key` retry protection, 20 simultaneous payments across 2 `WebApplicationFactory` instances preventing overpayment, 10 distinct students paying concurrently, and 10 simultaneous reversals yielding `1x 201` + `9x 409`.
- **Asia/Dhaka Timezone:** UTC midnight boundary cutoffs (`17:59:59Z` vs `18:00:00Z`), future `receivedAt` rejection (`HTTP 422`), and browser-timezone-independent `Asia/Dhaka` formatting.
- **UI Workflows:** All 6 navigation routes (`Dashboard`, `Setup Management`, `Student Admission`, `Student List`, `Student Details`, `Daily Collection`), global branch switcher, client/server error alerts, confirmation dialogs, and double-click locking.
