# AI Usage Log

This project was designed and built by me with AI coding assistance (LLM pair-programming in my IDE) used primarily to speed up boilerplate, EF Core configurations, repetitive test cases, and React/Tailwind UI scaffolding. Every core architectural decision, PostgreSQL locking flow, financial invariant, and test check was reviewed and verified by hand.

## Where AI Helped

- **Scaffolding & Boilerplate:** Generating Clean Architecture project files, FluentValidation rules, EF Core entity type configurations, and RFC 7807 `ProblemDetails` exception mapping.
- **Frontend UI & Styling:** Building the React + TypeScript layout, Tailwind CSS / shadcn-style UI primitives, Recharts dashboard visualization, and Vitest / React Testing Library component tests.
- **Test Coverage:** Expanding unit test matrices for `MidpointRounding.AwayFromZero`, Hamilton discount remainder allocation, `Asia/Dhaka` midnight cutoffs, and concurrent payment/reversal test fixtures.

## Mistakes Caught & Manual Fixes Made

1. **Gapless Receipt Numbering (`SEQUENCE` vs Row Lock):**
   - *Initial AI suggestion:* Use a standard PostgreSQL `SEQUENCE` (`nextval()`) for 10-digit receipt generation.
   - *Why that breaks:* PostgreSQL sequences increment outside transaction rollback boundaries, so rejected payment transactions (such as `422` overpayment or future `receivedAt`) leave permanent gaps in receipt numbers.
   - *Fix:* Replaced it with an explicit `BranchReceiptCounters` table updated via transactional `UPDATE ... RETURNING "LastSequence"` at the end of `PaymentRepository.RecordPaymentAsync`, strictly after locking the `Students` row and validating due and `receivedAt`.

2. **Stale Historical Collection Cache on Reversal / Backdated Payment:**
   - *Issue caught during review:* Past closed-day `Asia/Dhaka` collection reports were cached in Redis (`ledger:collections:{branchId}:{date}`), but recording a payment with a backdated `receivedAt` or reversing an older payment later (which updates `IsReversed` on the payment row) would leave the cached report stale until TTL expiry.
   - *Fix:* Added targeted Redis key eviction in both `RecordPaymentHandler` and `ReversePaymentHandler` without altering the JSON API contract.

3. **Test Verification Discipline:**
   - Kept real PostgreSQL `WebApplicationFactory` concurrency tests separated from mocked unit/component tests, and documented local test scope accurately when local `.env` / PostgreSQL credentials or Redis were not yet configured.
