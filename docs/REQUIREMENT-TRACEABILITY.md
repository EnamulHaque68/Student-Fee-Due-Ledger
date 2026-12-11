# Requirement Traceability Matrix — Student Fee & Due Ledger

**Client:** Onnorokom Projukti Limited  
**Source of Truth:** `docs/assignment-brief.pdf` (Pages 1–4)  
**Phase:** Phase 01 — Requirement Analysis & Project Understanding

---

## Planned 12-Phase Delivery Map (for Traceability)

| Phase | Scope |
|---|---|
| **Phase 01** | Requirement Analysis & Project Understanding (Current) |
| **Phase 02** | System Architecture & Database Design |
| **Phase 03** | Solution Scaffolding, Git Setup, PostgreSQL/Redis Infrastructure & Migrations |
| **Phase 04** | Domain Entities, Value Objects, Financial Calculation & Snapshot Engine |
| **Phase 05** | Setup & Admission APIs (`branches`, `programs`, `courses`, `students`) |
| **Phase 06** | Payment, Gapless Receipt Counter, Concurrency Locking & Reversal APIs |
| **Phase 07** | Daily Collection Reporting (`Asia/Dhaka`), Redis Caching & Bonus Due Report API |
| **Phase 08** | Backend Unit, Integration & Cross-Instance Concurrency Test Suite |
| **Phase 09** | Frontend Scaffolding, Global Branch Selector, Asia/Dhaka Formatter & Error Handling |
| **Phase 10** | Frontend Screens 1–3 (Setup Admin, Student Admission, Student List) |
| **Phase 11** | Frontend Screens 4–5 (Student Details, Take Payment, Reversal, Daily Collection, Bonus) |
| **Phase 12** | End-to-End Verification, Load Testing, `README.md`, `DECISIONS.md`, `AI_USAGE.md` & Release Audit |

---

## 1. Functional & UI Requirements Traceability

| Req ID | PDF Page & Section | Requirement | Planned Phase | Future Test Evidence |
|---|---|---|---|---|
| **REQ-UI-001** | Page 2 §1.3 | No login required; global branch dropdown at top of page sets collecting branch for payments. | Phase 05 (Shell/Dropdown) & Phase 09–11 | Branch dropdown wired to `GET /branches` in `MainLayout` (`BranchContext`); payment usage verified in Phase 11. |
| **REQ-UI-002** | Page 2 §1.3 | **Screen 1 (Setup / Admin):** Create branch, create program with courses, change course fee. | Phase 05–06 (Implemented) | `BranchManagement.test.tsx` + `ProgramManagement.test.tsx` verify branch, multi-course program creation, details view, and fee updates. |
| **REQ-UI-003** | Page 2 §1.3 | **Screen 2 (Student Admission):** Name, mobile, program, multiple courses, discount %; on save displays course-wise fee, discount, payable. | Phase 07 (Implemented) | `AdmissionForm.test.tsx` verifies program course filtering, live fee preview, validation, and post-save snapshot display. |
| **REQ-UI-004** | Page 2 §1.3 | **Screen 3 (Student List):** Show all students, program, total payable, total paid, due; search by name or mobile. | Phase 10 (Implemented) | `StudentListPage.test.tsx` verifies table totals, search by name/mobile, and navigation to Student Details. |
| **REQ-UI-005** | Page 2 §1.3 | **Screen 4 (Student Details):** Course-wise fee/discount/payable, total paid, due, all payments & reversals, "টাকা নাও" form (amount, optional receivedAt), "Reverse" button with mandatory reason. | Phase 08–09 (Implemented) | `PaymentForm.test.tsx` + `ReversalFlow.test.tsx` verify full ledger, Take Payment, Reverse modal with reason, and Audit Trail. |
| **REQ-UI-006** | Page 2 §1.3 | **Screen 5 (Daily Collection):** Show daily collection report by selected branch and date. | Phase 10 (Implemented) | `DailyCollectionPage.test.tsx` verifies branch/Dhaka-date filters, gross, reversals, net, and itemized tables. |
| **REQ-UI-007** | Page 3 §1.5 | All operations usable solely via UI without Postman or direct DB access. | Phase 12 | Full E2E walkthrough covering Branch -> Collection using browser UI only. |
| **REQ-UI-008** | Page 3 §1.5 | Rapid double-click on "টাকা নাও" or "Reverse" must create at most 1 payment or 1 reversal. | Phase 08–09 (Implemented) | `PaymentForm.test.tsx` + `ReversalFlow.test.tsx` verify synchronous double-click prevention on both forms. |
| **REQ-UI-009** | Page 3 §1.5 | All UI dates/times rendered in Bangladesh time (`Asia/Dhaka`, UTC+6) regardless of client computer timezone. | Phase 09, Phase 11 | Automated frontend unit/E2E test with mocked non-Dhaka browser timezone (e.g., `America/New_York`, `UTC`). |
| **REQ-UI-010** | Page 3 §1.5 | All errors (overpayment, invalid input, server offline) shown in user-friendly language; never blank page or console-only error. | Phase 09–11 | UI error-boundary & negative test cases (422, 409, 400, network failure) asserting visible alert text. |

---

## 2. API Requirements Traceability

| Req ID | PDF Page & Section | Requirement | Planned Phase | Future Test Evidence |
|---|---|---|---|---|
| **REQ-API-001** | Page 2 §1.4 (#1) | `POST /branches` — Create branch. | Phase 05 (Implemented) | `BranchHandlersTests` (unit) + `BranchesEndpointTests` (API + PostgreSQL + cache invalidation). |
| **REQ-API-002** | Page 2 §1.4 (#2) | `GET /branches` — List all branches. | Phase 05 (Implemented) | `BranchHandlersTests` (unit) + `BranchesEndpointTests` (API + PostgreSQL). |
| **REQ-API-003** | Page 2 §1.4 (#3) | `POST /programs` — Create program with courses and fees. | Phase 06 (Implemented) | `ProgramAndCourseHandlersTests` + `ProgramsAndCoursesEndpointTests` (atomic multi-course creation, decimal/zero fee -> 400, duplicate -> 409). |
| **REQ-API-004** | Page 2 §1.4 (#4) | `GET /programs` — List all programs with courses and current fees. | Phase 06 (Implemented) | `ProgramAndCourseHandlersTests` (cache hit/miss) + `ProgramsAndCoursesEndpointTests`. |
| **REQ-API-005** | Page 2 §1.4 (#5) | `PATCH /courses/{courseId}` — Update course fee. | Phase 06 (Implemented) | `ProgramAndCourseHandlersTests` + `ProgramsAndCoursesEndpointTests` (updates fee without mutating StudentCourse snapshots). |
| **REQ-API-006** | Page 2 §1.4 (#6) | `POST /students` — Admit student with selected courses & discount %. | Phase 07 (Implemented) | `AdmitStudentHandlerTests` + `StudentAdmissionEndpointTests` (multi-course, midpoint rounding, 0/100% discount, rollback, snapshot immutability). |
| **REQ-API-007** | Page 2 §1.4 (#7) | `GET /students` — List all students with due (and search support). | Phase 10 (Implemented) | `GetStudentsHandlerTests` + `StudentListAndCollectionEndpointTests`. |
| **REQ-API-008** | Page 2 §1.4 (#8) | `GET /students/{studentId}` — Full student financial account. | Phase 08 (Implemented; reversal field added Phase 09) | `PaymentsEndpointAndConcurrencyTests` + `PaymentForm.test.tsx`. |
| **REQ-API-009** | Page 2 §1.4 (#9) | `POST /students/{studentId}/payments` — Record payment with gapless receipt & overpayment guard. | Phase 08 (Implemented) | `RecordPaymentHandlerTests` + `PaymentsEndpointAndConcurrencyTests` (20 concurrent across 2 instances, 0010000001 format, 422 overpayment, Idempotency-Key). |
| **REQ-API-010** | Page 3 §1.4 (#10) | `POST /payments/{paymentId}/reversal` — Reverse payment once; 409 on repeat. | Phase 09 (Implemented) | `ReversePaymentHandlerTests` + `ReversalEndpointAndConcurrencyTests` (10 simultaneous reversals across 2 instances -> 1x 201, 9x 409; mixed payment/reversal serialization). |
| **REQ-API-011** | Page 3 §1.4 (#11) | `GET /branches/{branchId}/collections?date=YYYY-MM-DD` — Daily collection report. | Phase 10 (Implemented) | `GetDailyCollectionHandlerTests` + `StudentListAndCollectionEndpointTests` (Dhaka midnight boundaries, cross-branch reversal attribution, historical stability). |

---

## 3. Financial & Data Integrity Requirements Traceability

| Req ID | PDF Page & Section | Requirement | Planned Phase | Future Test Evidence |
|---|---|---|---|---|
| **REQ-FIN-001** | Page 3 §1.5 | All monetary amounts are whole Taka (integers). | Phase 04 | Unit + API validation tests rejecting fractional Taka amounts. |
| **REQ-FIN-002** | Page 3 §1.5 | `discountPercent` must be `0`–`100` with at most `2` decimal places. | Phase 04 | Unit tests covering boundary values (`0`, `100`, `15.25`, `-0.01`, `100.01`, `12.345`). |
| **REQ-FIN-003** | Page 3 §1.5 | `totalDiscount = round(totalFee * discountPercent / 100)` with `.5` rounding up (`MidpointAwayFromZero`, e.g., `87.5 -> 88`). | Phase 04 | Unit tests verifying `87.5 -> 88` and course-wise allocation summing exactly to `totalDiscount`. |
| **REQ-FIN-004** | Page 3 §1.5 | Post-admission course fee updates must NOT affect existing students' fee, discount, payable, or due. | Phase 04, Phase 05 | Integration test: admit student -> patch course fee -> verify student ledger unchanged. |
| **REQ-FIN-005** | Page 3 §1.5 | `due = totalPayable - sum(non-reversed payments)`. | Phase 04, Phase 06 | Unit + integration test across partial payments and reversals. |
| **REQ-FIN-006** | Page 3 §1.5 | Reject payments exceeding `due` with HTTP `422`, even under concurrent cashiers on same student. | Phase 06, Phase 08 | Multi-threaded/multi-instance concurrency test: 20 simultaneous payments against remaining due; zero overpayments. |
| **REQ-FIN-007** | Page 3 §1.5 | Payments cannot be deleted or edited; only reversed once (`409` on duplicate reversal). | Phase 06, Phase 08 | Integration + concurrency test: no DELETE/PUT endpoints; parallel reversal requests yield one 200/201 and rest 409. |
| **REQ-FIN-008** | Page 3 §1.5 | Reversed payment's receipt number is preserved and never reassigned. | Phase 06, Phase 08 | Integration test: reverse payment -> record new payment -> verify new receipt increments without reusing retired number. |
| **REQ-FIN-009** | Page 3 §1.5 | Gapless, duplicate-free, branch-identifiable 10-digit sequential receipts per branch even under concurrency and failed/rolled-back transactions. | Phase 02, Phase 06, Phase 08 | Concurrency test mixing valid payments + forced 422 rollbacks across 2 app instances: receipts form contiguous `1..N` per branch. |
| **REQ-FIN-010** | Page 3 §1.5 | Collection report counts payments on `receivedAt` Dhaka date and reversals on `reversedAt` Dhaka date in original payment's branch; historical reports never change. | Phase 07, Phase 08 | Integration test: payment Day 1 at Branch A, reverse Day 2 while UI/request context is Branch B -> Day 1 Branch A unchanged; Day 2 Branch A shows reversal. |
| **REQ-FIN-011** | Page 3 §1.5 | "Day" is `Asia/Dhaka` (UTC+6) regardless of server timezone; future `receivedAt` rejected. | Phase 06, Phase 07 | Tests at `17:59 UTC` (`23:59 +06:00`) vs `18:00 UTC` (`00:00 +06:00` next day) + test rejecting `UtcNow + 5m`. |
| **REQ-FIN-012** | Page 3 §1.5 | Cross-instance serialization of concurrent operations (payment, reversal) on the same student. | Phase 02, Phase 06, Phase 08 | Integration/concurrency test running parallel payment & reversal requests against the same student across 2 API instances. |

---

## 4. Non-Functional & Delivery Requirements Traceability

| Req ID | PDF Page & Section | Requirement | Planned Phase | Future Test Evidence |
|---|---|---|---|---|
| **REQ-NFR-001** | Page 1 §1.2 + Prompt | Backend in C# / .NET 8+, Clean Architecture, EF Core, PostgreSQL. | Phase 02, Phase 03 | Solution builds cleanly (`dotnet build`); architecture dependency rules verified. |
| **REQ-NFR-002** | Page 1 §1.2 + Prompt | Frontend in React 18+, TypeScript, Vite. | Phase 09 | Production build succeeds (`npm run build`, `tsc --noEmit`). |
| **REQ-NFR-003** | Page 1 §1.2, p.3 §1.5 | Multiple app instances supported simultaneously in production. | Phase 02, Phase 06, Phase 08 | Multi-instance Docker Compose / dual-process concurrency verification. |
| **REQ-NFR-004** | Page 1 §1.2 | Redis cache integrated; caching strategy & rationale documented in `DECISIONS.md`. | Phase 02, Phase 07, Phase 12 | Integration test verifying Redis cache hit/invalidation & fallback safety. |
| **REQ-NFR-005** | Page 1 §1.2 | Backend runs at `http://localhost:8080`; DB, Redis, and Frontend API URL configurable via environment variables. | Phase 03, Phase 09, Phase 12 | Clean startup verification via Docker/local env vars on `http://localhost:8080`. |
| **REQ-NFR-006** | Page 4 §1.7, §2 | Git repository with incremental commits, `backend/`, `frontend/`, `README.md`, `DECISIONS.md`, `AI_USAGE.md`; PDF NOT made public. | Phase 03–12 | Repo inspection confirming incremental commits, clean `README.md`, `DECISIONS.md`, `AI_USAGE.md`, and PDF excluded. |

---

## 5. Optional Bonus Requirements Traceability

| Req ID | PDF Page & Section | Requirement | Planned Phase | Future Test Evidence |
|---|---|---|---|---|
| **REQ-BON-001** | Page 3 §1.6 | Branch due report: total due of all students admitted in a branch, broken down by program (self-designed API + UI). | Phase 07, Phase 11 | Integration + UI test verifying program-wise due sums match student ledgers admitted at that branch. |
| **REQ-BON-002** | Page 3 §1.6 | Load test script and recorded results documented in `README.md`. | Phase 12 | Executed load test script (e.g., k6/NBomber) output & zero-gap/zero-overpayment audit query. |
