# Student Fee & Due Ledger

Full-stack student fee ledger and cashier management platform built for **Onnorokom Projukti Limited** using **.NET 8 (Clean Architecture, EF Core)**, **PostgreSQL**, **Redis**, and **React 18 (TypeScript, Vite, Tailwind CSS)**.

---

## Repository Layout

```text
StudentFeeDueLedger/
├── backend/
│   ├── Dockerfile                   # Multi-stage .NET 8 production container image
│   ├── StudentFeeDueLedger.sln
│   ├── src/
│   │   ├── Domain/                  # Entities, FeeCalculator (MidpointAwayFromZero + Hamilton allocation), DhakaTime
│   │   ├── Application/             # Command/query handlers, DTOs, FluentValidation validators, cache keys
│   │   ├── Infrastructure/          # EF Core DbContext, Npgsql FOR UPDATE repositories, migrations, Redis cache
│   │   └── API/                     # ASP.NET Core Web API (http://localhost:8080), Swagger, ProblemDetails
│   └── tests/
│       ├── UnitTests/               # Domain, fee calculation, timezone & handler unit tests (xUnit)
│       └── IntegrationTests/        # Health, cloud connection parser & PostgreSQL concurrency tests
├── frontend/                        # React 18 + TypeScript + Vite SPA (Tailwind CSS, Recharts, TanStack Query)
├── docs/                            # Architecture, ER diagram, DB schema, concurrency & deployment guides
├── scripts/
│   └── load-test.mjs                # Concurrent load & overpayment/receipt-gap verification script
├── docker-compose.yml               # Local PostgreSQL 16 & Redis 7 with persistent volumes
├── render.yaml                      # Free-tier Render Web Service blueprint
├── .env.example                     # Environment variable template
├── DECISIONS.md                     # Architectural, concurrency, receipt & caching decisions
├── AI_USAGE.md                      # AI-assisted engineering & review notes
└── README.md
```

---

## Prerequisites

- [.NET 8 SDK or newer](https://dotnet.microsoft.com/) (verified on .NET 8/9 targeting `net8.0`)
- [Node.js 20+](https://nodejs.org/) & `npm`
- [Docker & Docker Compose](https://docs.docker.com/compose/) (or local PostgreSQL 16+ & Redis 7+ instances)

---

## Quick Local Setup

### 1. Configure Environment Variables

Copy `.env.example` to `.env` at the repository root (and `frontend/.env.example` to `frontend/.env` if customizing `VITE_API_BASE_URL`):

```bash
cp .env.example .env
```

Update `ConnectionStrings__PostgreSQL` and `ConnectionStrings__Redis` in `.env` with your local credentials.

### 2. Start PostgreSQL & Redis + Apply Migrations

```bash
docker compose up -d
docker compose ps
```

Once PostgreSQL is healthy, apply EF Core migrations:

```bash
dotnet ef database update --project backend/src/Infrastructure/StudentFeeDueLedger.Infrastructure.csproj --startup-project backend/src/API/StudentFeeDueLedger.API.csproj
```

### 3. Run the Backend (`http://localhost:8080`)

```bash
dotnet restore backend/StudentFeeDueLedger.sln
dotnet build backend/StudentFeeDueLedger.sln
dotnet run --project backend/src/API/StudentFeeDueLedger.API.csproj
```

- **API Base URL:** `http://localhost:8080`
- **Swagger UI (Development):** `http://localhost:8080/swagger`
- **Readiness Health Check:** `http://localhost:8080/health`
- **Liveness Probe:** `http://localhost:8080/health/live`

### 4. Run the Frontend (`http://localhost:5173`)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. No login is required; select the active cashier branch in the top header dropdown before recording payments.

---

## Implemented APIs

| Method & Path | Purpose | Key Rules |
|---|---|---|
| `POST /branches` | Create branch | Unique name & 3-digit receipt prefix (`001`–`999`), advisory-locked allocation |
| `GET /branches` | List all branches | Ordered by branch code; cached in Redis with write invalidation |
| `POST /programs` | Create program with courses & fees | Atomic transaction; whole-Taka positive fees |
| `GET /programs` | List programs with courses | Reflects current catalog fees; cached in Redis with write invalidation |
| `PATCH /courses/{courseId}` | Update current course fee | Whole-Taka fee; historical `StudentCourses` snapshots remain immutable |
| `POST /students` | Admit student | 0–100% discount (`<= 2` decimals), `MidpointAwayFromZero`, Hamilton allocation |
| `GET /students?search=` | List/search students | Returns payable, valid paid, current due; searchable by name/mobile |
| `GET /students/{studentId}` | Full student ledger | Course snapshots, payments, 10-digit receipts, reversals, current due |
| `POST /students/{studentId}/payments` | Record payment | Locks `Students` row (`FOR UPDATE`), `422` overpayment/future `receivedAt`, gapless 10-digit receipt, idempotency |
| `POST /payments/{paymentId}/reversal` | Reverse payment | Required reason, locks `Students -> Payments`, `409` on repeat, preserves original payment & receipt |
| `GET /branches/{branchId}/collections?date=YYYY-MM-DD` | Daily collection report | `Asia/Dhaka` day boundaries; gross, reversals (original branch on `reversedAt` date), net collection |

---

## Frontend Screens

1. **Dashboard** (`/`) — Live KPI summary, Recharts payable-vs-collected chart, recent branch payments, recent admissions, active branch card, and connectivity health.
2. **Setup Management** (`/setup`) — Create branches, create programs with multiple courses, and update course fees with confirmation.
3. **Student Admission** (`/admission`) — Multi-course enrollment, discount validation, live fee preview, and saved authoritative snapshots.
4. **Student List** (`/students`) — Search by name/mobile, filter by program, paginate, and inspect Paid/Partial/Due statuses.
5. **Student Details** (`/students/:studentId` & `/student-details`) — Full course breakdown, Take Payment form with double-click & `Idempotency-Key` protection, receipt view, payment history, and modal payment reversal + audit trail.
6. **Daily Collection** (`/collections`) — Branch & `Asia/Dhaka` date reconciliation showing gross payments, reversals, and net collection.

---

## Build, Test & Load Benchmark Commands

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

### Load & Concurrency Script

With `.env` configured, PostgreSQL + Redis running, and the API running on `http://localhost:8080`:

```bash
BASE_URL=http://localhost:8080 CONCURRENCY=20 node scripts/load-test.mjs
```

> **Verification Status:** Backend unit tests (69/69), liveness & cloud parser integration tests (5/5), live Swagger/validation HTTP probes, and frontend checks (`prettier`, `tsc`, `eslint`, 20/20 Vitest tests, `vite build`) passed locally. Running the 14 PostgreSQL transaction/concurrency integration tests and `scripts/load-test.mjs` requires an environment with `.env` PostgreSQL credentials and Redis running. See [docs/TEST-REPORT.md](docs/TEST-REPORT.md) and [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md).

---

## Documentation

- [docs/FREE-DEPLOYMENT.md](docs/FREE-DEPLOYMENT.md) — Free cloud deployment guide (Neon, Upstash, Render, Vercel)
- [DECISIONS.md](DECISIONS.md) — Architecture, receipt, locking & caching trade-offs
- [AI_USAGE.md](AI_USAGE.md) — AI collaboration & manual review fixes
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) & [docs/DATABASE-DESIGN.md](docs/DATABASE-DESIGN.md)
- [docs/CONCURRENCY-DESIGN.md](docs/CONCURRENCY-DESIGN.md) & [docs/RECEIPT-DESIGN.md](docs/RECEIPT-DESIGN.md)
- [docs/TEST-REPORT.md](docs/TEST-REPORT.md) & [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md)
