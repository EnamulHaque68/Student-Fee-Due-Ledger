# Security & Reliability Audit — Student Fee & Due Ledger

**Phase:** Phase 11 — Complete Quality Assurance, Security and Performance Audit  
**Scope:** Backend (`backend/src/**`), Frontend (`frontend/src/**`), Configuration (`.env.example`, `docker-compose.yml`, `appsettings.json`)

---

## 1. Secrets & Credential Hygiene

| Check | Status | Evidence / Notes |
|---|---|---|
| Real credentials in Git | **PASS** | Searched all `.cs`, `.json`, `.ts`, `.tsx`, `.env.example`, and `docker-compose.yml` files for `password`, `secret`, `apikey`, and `connectionstring`. Zero production secrets or API keys exist in tracked files. |
| `.env` exclusion | **PASS** | `.env` is absent from tracked workspace (`Test-Path .env` = `False`) and excluded via `.gitignore`. `.env.example` documents safe placeholders (`change_me_strong_password`). |
| Env variable precedence | **PASS** | `DotEnvLoader.LoadIfPresent` ([DotEnvLoader.cs](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/backend/src/API/Configuration/DotEnvLoader.cs)) loads local `.env` variables only when OS environment variables are unset (`string.IsNullOrEmpty(Environment.GetEnvironmentVariable(key))`). |
| `appsettings.json` placeholder | **ADVISORY** | [appsettings.json](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/backend/src/API/appsettings.json) holds a local development connection string placeholder (`Username=ledger_user;Password=change_me_strong_password`). Always override `ConnectionStrings__PostgreSQL` and `ConnectionStrings__Redis` via deployment environment variables or secret manager in staging/production. |

---

## 2. Authentication, Authorization & Access Model

- **Intentional Public Operations Model (`Page 2 §1.3`):** The assignment explicitly specifies **no login** and a global cashier branch selector (`GET /branches` -> topbar dropdown).
- **Compliance:** No mandatory login gate was added; `Program.cs` configures standard `app.UseCors("FrontendPolicy")` and `app.UseAuthorization()` without restricting required functional screens.

---

## 3. CORS, Host Filtering & Swagger Surface

| Surface | Implementation | Assessment |
|---|---|---|
| CORS Policy | [Program.cs](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/backend/src/API/Program.cs#L42-L53) reads `Cors:AllowedOrigins` (default `http://localhost:5173`) and uses `.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()`. | **PASS** — avoids wildcard `AllowAnyOrigin()`. In production, configure `Cors__AllowedOrigins__0` strictly to the deployed frontend origin. |
| AllowedHosts | [appsettings.json](file:///e:/IsBD/Job_work\Projects\StudentFeeDueLedger\backend/src/API/appsettings.json#L10) sets `"AllowedHosts": "*"`. | **ADVISORY** — acceptable for local/container dev; restrict `AllowedHosts` in public production deployments to prevent Host-header spoofing. |
| Swagger / OpenAPI | [Program.cs](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/backend/src/API/Program.cs#L62-L69) guards `UseSwagger()` and `UseSwaggerUI()` inside `if (app.Environment.IsDevelopment())`. | **PASS** — Swagger UI is disabled outside Development mode. |

---

## 4. Server-Side Input & Financial Rule Enforcement

Never trusting client-supplied calculations or timestamps is enforced across Application handlers, Domain entities, and PostgreSQL schema constraints:

1. **Authoritative Server Calculation:** Client fee previews are display-only; `StudentAdmissionRepository.AdmitStudentAsync` reads `Courses.CurrentFee` directly from PostgreSQL (never Redis cache) and delegates to `Student.Admit` / `FeeCalculator` (`MidpointRounding.AwayFromZero`, 0–100 discount, max 2 decimal places).
2. **Authoritative Overpayment & Future Date Guards:** `RecordPaymentHandler` rejects `receivedAt > UtcNow` (`422 FUTURE_RECEIVED_AT`) before acquiring branch counter locks, and `PaymentRepository.RecordPaymentAsync` locks the `Students` row (`FOR UPDATE`), sums non-reversed payments inside the transaction, and throws `OverpaymentException` (`HTTP 422`) when due is exceeded or zero.
3. **Database-Level Invariants (`Configurations/`):**
   - `Students`: `CK_Students_DiscountPercent_Range`, `CK_Students_TotalFee_Positive`, `CK_Students_TotalDiscount_Bounds`, `CK_Students_TotalPayable_Formula`.
   - `Payments`: `CK_Payments_ReceiptNumber_Format` (`^[0-9]{10}$`), `CK_Payments_Amount_Positive`, `CK_Payments_ReceivedAt_NotFuture` (`"ReceivedAt" <= "CreatedAt"`), `UX_Payments_ReceiptNumber`.
   - `PaymentReversals`: `CK_PaymentReversals_Reason_NonBlank`, `UX_PaymentReversals_PaymentId` (enforcing single reversal -> `HTTP 409`), `DeleteBehavior.Restrict` on financial foreign keys (no payment deletion).

---

## 5. Injection & Information Disclosure Review

| Vector | Audit Result |
|---|---|
| **SQL Injection** | **PASS** — `StudentListRepository` uses EF Core parameterized `EF.Functions.ILike` with escaped LIKE metacharacters (`\`, `%`, `_`). `PaymentRepository` and `ReversalRepository` parameterize all `NpgsqlCommand` queries (`cmd.Parameters.AddWithValue(...)`). `BranchRepository` advisory lock uses constant `1001L` only. |
| **Stack Trace / DB Error Leakage** | **PASS** — [GlobalExceptionHandler.cs](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/backend/src/API/Middleware/GlobalExceptionHandler.cs) returns RFC 7807 `ProblemDetails` with safe error codes/messages and returns `"An unexpected error occurred while processing your request. Please try again."` for unhandled exceptions (HTTP 500). |
| **Frontend API Client & XSS** | **PASS** — [apiClient.ts](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/frontend/src/services/apiClient.ts) parses JSON safely without `eval`/`innerHTML`; React JSX escapes all user-entered names, mobiles, branches, and reversal reasons automatically. |
| **Idempotency Abuse Protection** | **PASS** — `PaymentRepository` hashes `(studentId, branchId, amount)` with SHA-256 against `PaymentIdempotencyRecords` and rejects key reuse with a mismatched payload (`409 IDEMPOTENCY_KEY_CONFLICT`), while returning the original receipt idempotently for matching retries. |

---

## 6. Performance, Index & Cache Audit

1. **Query Shape / N+1 Audit:**
   - `StudentListRepository.SearchAsync`: single projected SQL query aggregating non-reversed payments (`Payments.Where(p => p.Reversal == null).Sum(...)`) — **zero N+1 queries**.
   - `StudentDetailsRepository.GetByIdAsync`: single `SingleOrDefaultAsync` projection including `Courses` and `Payments` + `Reversal` — **zero N+1 queries**.
   - `CollectionRepository.GetDailyCollectionAsync`: 3 bounded queries using UTC boundary windows from `DhakaTime.GetDhakaDayRangeUtc(dhakaDate)` backed by indexes `IX_Payments_BranchId_ReceivedAt` and `IX_PaymentReversals_ReversedAt`.
2. **Cache Coherence Defect Found & Fixed (`Task 11`):**
   - **Finding:** `GetDailyCollectionHandler` caches past closed dates (`dhakaDate < TodayDhakaDate`) in Redis (`ledger:collections:{branchId}:{date}`). If a payment was later recorded with a past `receivedAt` date, or if an older payment was reversed today (updating `IsReversed` on the payment's original date report), the cached closed-day entry could become stale until TTL expiry (60 minutes).
   - **Fix:** Extended `PaymentReversalDto` with `[JsonIgnore] OriginalReceivedAt`, updated `ReversalRepository.LockPaymentRowAsync` to return `p."ReceivedAt"`, and updated both [RecordPaymentHandler.cs](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/backend/src/Application/Payments/RecordPaymentHandler.cs) and [ReversePaymentHandler.cs](file:///e:/IsBD/Job_work/Projects/StudentFeeDueLedger/backend/src/Application/Payments/ReversePaymentHandler.cs) to invalidate `CollectionCacheKeys.DailyCollection(branchId, DhakaTime.ToDhakaDate(...))`. Verified with unit tests in `RecordPaymentHandlerTests` and `ReversePaymentHandlerTests`.
