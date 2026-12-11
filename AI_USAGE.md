# AI Usage Transparency Log (`AI_USAGE.md`)

**Project:** Student Fee & Due Ledger (Onnorokom Projukti Limited)  
**Workflow:** Structured 12-phase engineering lifecycle (Antigravity / AI-assisted architecture, implementation, test authoring, and security audit with human review gates after each phase)

---

## 1. How AI Was Used Across Phases

| Phase | AI Contribution | Human / Reviewer Verification |
|---|---|---|
| **Phases 01–02 (Requirements & Design)** | Extracted requirements from the 4-page brief, drafted Clean Architecture boundaries, PostgreSQL 3NF schema, ER diagram, lock-ordering design, and API contracts. | Reviewed edge-case ambiguities in `DECISIONS.md` (e.g., 3+7 receipt format, Hamilton largest-remainder discount allocation, Redis scope, and Bonus scope). |
| **Phases 03–04 (Foundation & EF Core Schema)** | Scaffolded .NET 8 Clean Architecture projects, React 18 + Vite + TypeScript shell, Docker Compose, `.env.example`, Domain entities, EF Core configurations, and initial migrations. | Verified project references, PostgreSQL check constraints (`TotalPayable = TotalFee - TotalDiscount`, receipt regex, non-future `receivedAt`), and `.gitignore` protection excluding `*.pdf` and `.env`. |
| **Phases 05–10 (Backend & Frontend Modules)** | Implemented all 11 REST endpoints, FluentValidation validators, PostgreSQL `FOR UPDATE` transactional payment & reversal repositories, gapless `BranchReceiptCounters` updates, Redis catalog/report caching, and all 5 React UI screens. | Verified API contracts via Swagger OpenAPI on `http://localhost:8080`, ran xUnit unit tests and Vitest/RTL UI tests after every module, and reviewed `PaymentForm` / `ReversalModal` double-click guards. |
| **Phase 11 (QA, Security & Performance Audit)** | Audited codebase against `REQUIREMENT-TRACEABILITY.md`, expanded unit/concurrency/UI test suites, wrote `scripts/load-test.mjs`, and produced security & test audit reports. | Caught and fixed a subtle Redis historical cache staleness bug (`RecordPaymentHandler` and `ReversePaymentHandler` now invalidate `ledger:collections:{branchId}:{date}` on write); explicitly reported blocked PostgreSQL/load execution due to missing local `.env` / Redis credentials. |
| **Phase 12 (Final Documentation & Release Prep)** | Consolidated `README.md`, `DECISIONS.md`, `AI_USAGE.md`, and final release checklist audit. | Verified clean Git tree, excluded PDF/secrets (`git ls-files`), and verified final build/unit/frontend test counts strictly from live command output. |

---

## 2. Key Human Engineering Overrides & Quality Controls Applied

1. **Replaced Naïve Sequence Design with Row-Locked Counter:** Rejected standard PostgreSQL `SEQUENCE` for receipt generation because rolled-back overpayment transactions (`HTTP 422`) would permanently create receipt gaps; implemented `UPDATE "BranchReceiptCounters" ... RETURNING "LastSequence"` at the tail of the transaction after all validation and `FOR UPDATE` checks pass.
2. **Closed Cache-Coherence Edge Case Caught During Phase 11:** During code review in Phase 11, identified that past closed-day caching in `GetDailyCollectionHandler` could serve stale data if a cashier backdated `receivedAt` or later reversed an earlier-day payment (`IsReversed` flag). Added write-through eviction across both payment and reversal handlers rather than trusting TTL expiry.
3. **Strict Truthfulness in Test Reporting:** Maintained explicit separation between executed offline checks (69 backend unit tests, 1 health test, live Swagger probe, 19 React/Vitest tests, production builds) and database/load checks that compiled cleanly (`14` PostgreSQL concurrency/integration tests and `scripts/load-test.mjs`) but could not execute without live `.env` PostgreSQL/Redis services.
