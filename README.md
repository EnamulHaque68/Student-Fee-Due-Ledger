# Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Stack:** .NET 8+ (Clean Architecture, EF Core) · PostgreSQL · Redis · React 18+ (TypeScript, Vite)

---

## Repository Structure

```text
StudentFeeDueLedger/
├── backend/
│   ├── StudentFeeDueLedger.sln
│   ├── src/
│   │   ├── Domain/          # Pure domain primitives, exceptions, Asia/Dhaka clock helpers
│   │   ├── Application/     # Use-case interfaces, DTOs, FluentValidation validators
│   │   ├── Infrastructure/  # EF Core DbContext, Npgsql, Redis cache, health checks
│   │   └── API/             # ASP.NET Core Web API (http://localhost:8080), Swagger, ProblemDetails
│   └── tests/
│       ├── UnitTests/       # Domain & application unit tests (xUnit)
│       └── IntegrationTests/# API & health check integration tests (WebApplicationFactory)
├── frontend/                # React 18 + TypeScript + Vite SPA
├── docs/                    # Architecture, database, API contracts, concurrency & phase reports
├── docker-compose.yml       # PostgreSQL 16 & Redis 7 with health checks & persistent volumes
├── .env.example             # Environment variable template (never commit real .env secrets)
└── .gitignore
```

---

## Prerequisites

- [.NET 8 SDK or newer](https://dotnet.microsoft.com/) (verified with .NET 9 SDK + .NET 8 runtime)
- [Node.js 20+](https://nodejs.org/) & `npm`
- [Docker & Docker Compose](https://docs.docker.com/compose/) (or local PostgreSQL 16+ & Redis 7+ instances)

---

## Environment Configuration

1. Copy `.env.example` to `.env` at the repository root (and optionally `frontend/.env.example` to `frontend/.env` when running Vite directly):
   ```bash
   cp .env.example .env
   ```
2. Update credentials/connection strings in `.env` as needed:
   - `ConnectionStrings__PostgreSQL` — PostgreSQL connection string
   - `ConnectionStrings__Redis` — Redis connection string
   - `VITE_API_BASE_URL` — Backend URL consumed by the React frontend (default `http://localhost:8080`)

---

## Starting Infrastructure (PostgreSQL & Redis)

```bash
docker compose up -d
docker compose ps
```

Verify both `student-fee-ledger-postgres` and `student-fee-ledger-redis` report `healthy`.

---

## Running the Backend (`http://localhost:8080`)

```bash
dotnet restore backend/StudentFeeDueLedger.sln
dotnet build backend/StudentFeeDueLedger.sln
dotnet run --project backend/src/API/StudentFeeDueLedger.API.csproj
```

- **API Base URL:** `http://localhost:8080`
- **Swagger UI (Development):** `http://localhost:8080/swagger`
- **Health Check:** `http://localhost:8080/health` (reports PostgreSQL & Redis status)
- **Liveness Probe:** `http://localhost:8080/health/live`

---

## Running the Frontend (`http://localhost:5173`)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` to view the frontend and live backend/PostgreSQL/Redis health status.

---

## Build, Format & Test Commands

### Backend
```bash
dotnet build backend/StudentFeeDueLedger.sln
dotnet test backend/StudentFeeDueLedger.sln
dotnet format backend/StudentFeeDueLedger.sln --verify-no-changes
```

### Frontend
```bash
cd frontend
npm run typecheck
npm run lint
npm run format:check
npm run test
npm run build
```
