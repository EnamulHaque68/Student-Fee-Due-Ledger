# Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Stack:** C# / .NET 8+ (Clean Architecture, EF Core) · PostgreSQL · Redis · React 18+ (TypeScript, Vite)

Full-stack financial ledger supporting branch setup, multi-course program management, discounted student admissions with immutable fee snapshots, concurrent-safe whole-Taka payments with gapless 10-digit branch receipts, single-use payment reversals, and `Asia/Dhaka` (`UTC+6`) daily collection reports.

---

## Repository Structure

```text
StudentFeeDueLedger/
├── backend/
│   ├── StudentFeeDueLedger.sln
│   ├── src/
│   │   ├── Domain/          # Entities, FeeCalculator (MidpointAwayFromZero + Hamilton allocation), DhakaTime
│   │   ├── Application/     # Handlers, DTOs, FluentValidation validators, cache keys
│   │   ├── Infrastructure/  # EF Core DbContext, Npgsql FOR UPDATE repositories, migrations, Redis cache
│   │   └── API/             # ASP.NET Core Web API (http://localhost:8080), Swagger, ProblemDetails
│   └── tests/
│       ├── UnitTests/       # Domain, financial calculation & handler unit tests (xUnit)
│       └── IntegrationTests/# Live health, PostgreSQL schema, concurrency & endpoint tests
├── frontend/                # React 18 + TypeScript + Vite SPA (5 screens + global cashier branch selector)
├── docs/                    # Architecture, ER diagram, concurrency, receipt & QA/security reports
├── scripts/
│   └── load-test.mjs        # Reproducible Node.js concurrency & throughput benchmark script
├── docker-compose.yml       # PostgreSQL 16 & Redis 7 with health checks & persistent volumes
├── .env.example             # Environment variable template (never commit real .env secrets)
├── DECISIONS.md             # Key architectural, concurrency, receipt & Redis decisions
├── AI_USAGE.md              # AI-assisted development & verification transparency log
└── README.md
```

---

## Prerequisites

- [.NET 8 SDK or newer](https://dotnet.microsoft.com/) (verified with .NET 9 SDK targeting `net8.0`)
- [Node.js 20+](https://nodejs.org/) & `npm`
- [Docker & Docker Compose](https://docs.docker.com/compose/) (or local PostgreSQL 16+ & Redis 7+ instances)

---

## Environment Configuration

1. Copy `.env.example` to `.env` at the repository root (and `frontend/.env.example` to `frontend/.env` if customizing Vite env vars):
   ```bash
   cp .env.example .env
   ```
2. Configure environment variables in `.env`:
   - `ConnectionStrings__PostgreSQL` — PostgreSQL connection string
   - `ConnectionStrings__Redis` — Redis connection string (`localhost:6379,abortConnect=false`)
   - `Cors__AllowedOrigins__0` — Frontend URL allowed by API CORS policy (default `http://localhost:5173`)
   - `VITE_API_BASE_URL` — Backend URL consumed by Vite React app (default `http://localhost:8080`)

---

## Starting Infrastructure & Applying Migrations

```bash
docker compose up -d
docker compose ps
```

Verify both `student-fee-ledger-postgres` and `student-fee-ledger-redis` report `healthy`, then apply EF Core migrations:

```bash
dotnet ef database update --project backend/src/Infrastructure/StudentFeeDueLedger.Infrastructure.csproj --startup-project backend/src/API/StudentFeeDueLedger.API.csproj
```

---

## Running the Backend (`http://localhost:8080`)

```bash
dotnet restore backend/StudentFeeDueLedger.sln
dotnet build backend/StudentFeeDueLedger.sln
dotnet run --project backend/src/API/StudentFeeDueLedger.API.csproj
```

- **API Base URL:** `http://localhost:8080`
- **Swagger UI (Development):** `http://localhost:8080/swagger`
- **Readiness Health Check:** `http://localhost:8080/health` (PostgreSQL + Redis status)
- **Liveness Probe:** `http://localhost:8080/health/live`

---

## Running the Frontend (`http://localhost:5173`)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in a browser. No login is required; select the active cashier branch in the top header dropdown before collecting payments.

---

## Implemented APIs (All 11 Required Endpoints)

| Method & Path | Purpose | Key Rules |
|---|---|---|
| `POST /branches` | Create branch | Unique name & 3-digit receipt prefix (`001`–`999`), advisory-locked allocation |
| `GET /branches` | List all branches | Ordered by branch code; cached in Redis with write invalidation |
| `POST /programs` | Create program with courses & fees | Atomic transaction; whole-Taka positive fees |
| `GET /programs` | List programs with courses | Reflects current catalog fees; cached in Redis with write invalidation |
| `PATCH /courses/{courseId}` | Update current course fee | Whole-Taka fee; historical `StudentCourses` snapshots never mutate |
| `POST /students` | Admit student | Validates 0–100% discount (`<= 2` decimals), `MidpointAwayFromZero`, Hamilton allocation |
| `GET /students?search=` | List/search students | Returns payable, valid paid, current due; searchable by name/mobile |
| `GET /students/{studentId}` | Full student ledger | Course snapshots, payments, 10-digit receipts, reversals, current due |
| `POST /students/{studentId}/payments` | Record payment | Locks `Students` row (`FOR UPDATE`), `422` overpayment/future `receivedAt`, gapless 10-digit receipt, idempotency |
| `POST /payments/{paymentId}/reversal` | Reverse payment | Required reason, locks `Students -> Payments`, `409` on repeat, preserves original payment & receipt |
| `GET /branches/{branchId}/collections?date=YYYY-MM-DD` | Daily collection report | `Asia/Dhaka` day boundaries; gross, reversals (original branch on `reversedAt` date), net collection |

---

## UI Screens (`frontend/`)

1. **Setup (Admin)** (`/setup`) — Create branches, create programs with multiple courses, view course fees, and update course fees.
2. **Student Admission** (`/admission`) — Admit student into branch + program + multiple courses with live fee/discount breakdown and saved immutable snapshots.
3. **Student List** (`/students`) — Search by name or mobile and inspect total payable, valid paid, and current due.
4. **Student Details** (`/students/:studentId`) — View fee snapshots, payments, 10-digit receipts, Take Payment form (with double-click & idempotency protection), printable receipt card, and Reverse Payment modal + Audit Trail.
5. **Daily Collection** (`/collections`) — Filter by branch and `Asia/Dhaka` date to reconcile gross payments, reversals, and net collection.

---

## Build, Format & Test Commands

### Backend

```bash
dotnet build backend/StudentFeeDueLedger.sln
dotnet test backend/tests/UnitTests/StudentFeeDueLedger.UnitTests.csproj
dotnet test backend/tests/IntegrationTests/StudentFeeDueLedger.IntegrationTests.csproj
```

### Frontend

```bash
cd frontend
npm run format:check
npm run typecheck
npm run lint
npm run test
npm run build
```

### Reproducible Load & Concurrency Benchmark

With `.env` configured, PostgreSQL + Redis running, and the API listening at `http://localhost:8080`:

```bash
BASE_URL=http://localhost:8080 CONCURRENCY=20 node scripts/load-test.mjs
```

> **Verification Note:** Unit tests (69/69), `/health/live` & cloud connection parser tests (5/5), Swagger API verification, and all frontend checks/tests (20/20 across 10 files) were verified locally. Running the 14 PostgreSQL integration/concurrency tests and `scripts/load-test.mjs` requires an environment with `.env` PostgreSQL credentials and Redis running (Docker/Redis and local PostgreSQL credentials were not configured in the local test environment). See [docs/TEST-REPORT.md](docs/TEST-REPORT.md) and [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md) for complete evidence.

---

## Further Documentation

- [docs/FREE-DEPLOYMENT.md](docs/FREE-DEPLOYMENT.md) — Deploy 100% free ($0/month) via Neon, Upstash, Render, and Vercel
- [DECISIONS.md](DECISIONS.md) — Architectural, concurrency, receipt, caching & bonus scope decisions
- [AI_USAGE.md](AI_USAGE.md) — AI collaboration & verification log
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Clean Architecture layering
- [docs/DATABASE-DESIGN.md](docs/DATABASE-DESIGN.md) & [docs/ER-DIAGRAM.md](docs/ER-DIAGRAM.md) — PostgreSQL 3NF schema & constraints
- [docs/CONCURRENCY-DESIGN.md](docs/CONCURRENCY-DESIGN.md) & [docs/RECEIPT-DESIGN.md](docs/RECEIPT-DESIGN.md) — Lock ordering & gapless 10-digit receipt generation
- [docs/TEST-REPORT.md](docs/TEST-REPORT.md) & [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md) — QA traceability & security audit
