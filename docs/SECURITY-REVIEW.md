# Security & Reliability Review — Student Fee & Due Ledger

**Scope:** Backend (`backend/src/**`), Frontend (`frontend/src/**`), Configuration (`.env.example`, `docker-compose.yml`, `appsettings.json`, `render.yaml`)

---

## 1. Secrets & Configuration Hygiene

| Check | Status | Notes |
|---|---|---|
| Tracked credentials | **PASS** | No production database passwords, API tokens, or private keys exist in source control. |
| `.env` exclusion | **PASS** | `.env` and `.env.*.local` are excluded in `.gitignore`; `.env.example` provides safe placeholders only. |
| Env precedence | **PASS** | [DotEnvLoader.cs](../backend/src/API/Configuration/DotEnvLoader.cs) loads `.env` only when an OS environment variable is not already set. |
| Development placeholder | **ADVISORY** | [appsettings.json](../backend/src/API/appsettings.json) contains a local dev placeholder connection string; override `ConnectionStrings__PostgreSQL` and `ConnectionStrings__Redis` in deployment environments. |

---

## 2. Access Model & CORS

- **No Login Model:** Per specification, all cashier and admin routes operate without user accounts or login gates; active branch selection is tracked via the UI branch selector and sent in requests.
- **CORS Policy:** [Program.cs](../backend/src/API/Program.cs) restricts origins via `Cors:AllowedOrigins` / `CORS_ALLOWED_ORIGINS` (defaulting to `http://localhost:5173`) instead of wildcard `*`.
- **Host Filtering & Swagger:** In public deployments behind a proxy, restrict `AllowedHosts` in configuration; keep `ENABLE_SWAGGER=false` if OpenAPI docs should not be exposed publicly.

---

## 3. Authoritative Server Rules & SQL Injection Prevention

1. **Server-Side Authority:** Frontend fee previews are display-only. `StudentAdmissionRepository` always reads `Courses.CurrentFee` directly from PostgreSQL (never cache) and computes fees/discounts via `FeeCalculator` (`MidpointRounding.AwayFromZero` + Hamilton remainder allocation).
2. **PostgreSQL Check & Unique Constraints:**
   - `Students`: `CK_Students_DiscountPercent_Range`, `CK_Students_TotalFee_Positive`, `CK_Students_TotalDiscount_Bounds`, `CK_Students_TotalPayable_Formula`.
   - `Payments`: `CK_Payments_ReceiptNumber_Format` (`^[0-9]{10}$`), `CK_Payments_Amount_Positive`, `CK_Payments_ReceivedAt_NotFuture`, `UX_Payments_ReceiptNumber`.
   - `PaymentReversals`: `CK_PaymentReversals_Reason_NonBlank`, `UX_PaymentReversals_PaymentId` (`409` on duplicate reversal), `DeleteBehavior.Restrict` across ledger foreign keys.
3. **Parameterized Queries:** EF Core LINQ (`ILike` with escaped `\`, `%`, `_` wildcards) and `NpgsqlCommand` (`Parameters.AddWithValue`) parameterize all inputs; `BranchRepository` advisory lock uses constant key `1001L` only.
4. **Safe Error Handling:** [GlobalExceptionHandler.cs](../backend/src/API/Middleware/GlobalExceptionHandler.cs) returns RFC 7807 `ProblemDetails` with structured error codes and masks unhandled `500` exceptions behind a generic message.
5. **Idempotency:** Optional `Idempotency-Key` headers on payment recording store a SHA-256 hash of `(studentId, branchId, amount)` in `PaymentIdempotencyRecords` and reject payload mismatches with `409 Conflict`.

---

## 4. Query Performance & Cache Coherence

- **Zero N+1 Queries:** `StudentListRepository`, `StudentDetailsRepository`, and `CollectionRepository` use single projected SQL queries and indexed `Asia/Dhaka` UTC range filters (`IX_Payments_BranchId_ReceivedAt`, `IX_PaymentReversals_ReversedAt`).
- **Cache Eviction Fix:** Historical collection caching in `GetDailyCollectionHandler` (`date < todayDhaka`) is invalidated by both `RecordPaymentHandler` and `ReversePaymentHandler` for the payment's `receivedAt` Dhaka date, preventing stale reports when backdating `receivedAt` or reversing an earlier payment (`IsReversed`).
