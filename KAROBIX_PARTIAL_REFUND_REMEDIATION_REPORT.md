# KAROBIX — Partial Refund Remediation Report

Date: 25 December 2026
Scope: Critical partial-refund defect (payment `PAY-00002`, ₹177.00 remaining refundable, second refund rejected because status was `PARTIALLY_REFUNDED`).

## 1. Executive summary

The refund eligibility check was tied to `payment.status === "SUCCESS"`. When a partial refund succeeded, the payment status became `PARTIALLY_REFUNDED`, so every later refund was rejected even when a positive refundable balance remained. The defect is fixed.

The refund flow now:

- Calculates remaining refundable balance from actual payment and completed refund records in integer paise.
- Accepts `SUCCESS` and `PARTIALLY_REFUNDED` payments while a positive refundable balance remains.
- Rejects fully refunded, pending, failed, cancelled, unauthorised, cross-tenant and cross-branch requests.
- Uses locked transactions (`SELECT ... FOR UPDATE` on PostgreSQL), a serialized transaction queue on SQLite, and a PostgreSQL guard trigger to stop over-refunds.
- Supports idempotency keys and prevents duplicate or concurrent double refunds.
- Keeps refunds `PENDING` until the refund operation succeeds, and records failures as `FAILED` without changing invoice, credit-note or stock records.
- Keeps live gateway refunds disabled and clearly separated from sandbox simulations and counter-recorded refunds.

All requested backend, PostgreSQL, refund regression, typecheck, production build and browser checks passed. No live gateway refund was initiated. No data was reset or deleted, and no commit or deployment was made.

## 2. Root cause

`server/services/payments.ts`, `createRefund`:

```ts
if (payment.status !== "SUCCESS") fail("INVALID_STATE", ...);
```

A first partial refund correctly changed the payment status from `SUCCESS` to `PARTIALLY_REFUNDED`. A second refund then failed this status check before the remaining balance was considered.

Additional gaps identified during the investigation:

- Remaining balance was derived from status rather than from payment amount minus completed refunds.
- No row-level lock protected concurrent refund creation or approval.
- Refund requests had no idempotency protection.
- Refund processing had no distinct failed state or failure path.
- Refund approval did not revalidate the payment and refund state inside the transaction.
- The database had no constraint or trigger preventing total refunds above the payment amount.

## 3. What changed

### 3.1 Refund eligibility and amount calculation

- Refundable payments: original payment status `SUCCESS` or `PARTIALLY_REFUNDED`.
- Fully refunded (`REFUNDED`) payments fail with `ALREADY_REFUNDED` (HTTP 409).
- Pending, failed and cancelled payments fail with `INVALID_STATE` (HTTP 409).
- Remaining refundable = original successful payment amount − sum of `PROCESSED` refunds, in integer paise.
- Pending refunds reserve balance: available refundable = remaining refundable − pending refunds. Requests above available fail with `OVER_REFUND` (HTTP 400) or `REFUND_PENDING` (HTTP 409 when balance is only reserved by pending refunds).
- Payment responses expose `refunded_paise`, `pending_refund_paise`, `refundable_paise`, `available_refund_paise` and `refund_status`.

### 3.2 Concurrency, transactions and database protection

- PostgreSQL refund creation and approval lock the payment row with `SELECT ... FOR UPDATE` inside the transaction.
- SQLite writes use `BEGIN IMMEDIATE` with the existing serialized transaction queue.
- Eligibility, balance, idempotency and state are revalidated inside the locked transaction for both create and approve operations.
- Refund approval claims the refund with a conditional status update, so two approvals cannot process the same refund.
- New PostgreSQL migration `server/db/migrations/0006_refund_remediation.sql` adds refund columns, indexes and the `karobix_refund_guard` trigger. The trigger rejects over-refunds, negative amounts and tenant mismatches at database level.
- SQLite schema, runtime column ensure logic and `server/migrations/003_refund_remediation.sql` add the matching columns and indexes.

### 3.3 Refund lifecycle and failure handling

- Payment lifecycle verified: `SUCCESS → PARTIALLY_REFUNDED → PARTIALLY_REFUNDED → REFUNDED`.
- Refund lifecycle: `PENDING → PROCESSED` only after the refund operation succeeds; `PENDING → FAILED` when the operation fails.
- Failed refunds do not change payment totals, invoice refund status, credit notes or stock. An audit entry `REFUND_FAILED` is written.
- Refund rejection requires a pending refund, keeps payment totals unchanged, and is audited.
- Operation modes:
  - `SANDBOX`: simulated operation; supports `simulateOutcome: "FAILURE"` for failure/retry tests. Counter mode rejects failure simulation with HTTP 400 `NOT_SANDBOX`.
  - `COUNTER`: records a counter refund reference (`counter_refund_<number>`).
  - `LIVE`: refunds fail safely with a clear not-enabled message. No live gateway refund is attempted.
- Refund requests accept an `idempotencyKey`:
  - Same key, same payment returns the existing refund with HTTP 200 and `duplicate: true`.
  - Same key used on another payment fails with `IDEMPOTENCY_CONFLICT` (HTTP 409).
- Refund approval failure returns HTTP 409 `REFUND_FAILED` with the failed refund object.

### 3.4 Invoice and audit preservation

- `invoice.status` remains `PAID` or `CANCELLED` because of the existing invoice constraint and cancellation flow.
- Invoice detail now includes a derived `refund_status` (`NONE`, `PARTIALLY_REFUNDED`, `REFUNDED`) from refunded paise compared with paid paise.
- Existing payment, refund, credit-note and audit rows are preserved. No historical record was rewritten to change presentation.
- Cancelled invoices cannot process further refunds; already completed refunds remain recorded.

### 3.5 Frontend changes

- `web/src/pages/InvoiceDetailPage.tsx`:
  - Shows payment original amount, total refunded and remaining refundable.
  - Shows pending and available refundable amounts in the refund modal.
  - Keeps another partial refund action available while balance remains.
  - Shows a disabled “Fully refunded” control and `₹0.00` remaining for fully refunded payments.
  - Shows inline errors and the over-refund limit, generates an idempotency key per modal open, and reloads data after `REFUND_FAILED`.
  - Shows invoice header/banner refund state and refund/credit-note breakdown.
- `web/src/pages/PaymentsPage.tsx`:
  - Adds Refunded and Remaining columns.
  - Payment detail modal shows original payment, total refunded, remaining refundable, refund history and disabled refund action when the balance is zero.
  - Refund modal shows original, refunded, remaining, available, error messages and idempotency key handling.
- `web/src/pages/BillingPage.tsx`:
  - Handles failed refund approval responses and reloads data.

## 4. Tests executed and results

All test runs used isolated QA records or temporary databases. No existing QA data was reset or deleted.

| Check | Command / environment | Result |
|---|---|---|
| Refund regression suite | `bun test server/tests/refund.regression.test.ts` (isolated SQLite, port 3195) | **10 passed, 0 failed, 460 assertions** |
| Backend test suite | `bun test server/tests` (SQLite; PostgreSQL/live storage tests skipped without env) | **75 passed, 10 skipped, 0 failed, 1,381 assertions** |
| PostgreSQL integration suite | `TEST_DATABASE_URL` from project `DATABASE_URL` (Supabase development database `karobix-dev`), `ALLOW_SUPABASE_DEV_TESTS=true STORAGE_DRIVER=local bun test server/tests/postgres.integration.test.ts` | **9 passed, 0 failed, 270 assertions**, about 211 seconds |
| Typecheck | `bun run typecheck` | **Passed (exit 0)** |
| Production build | `bun run build` | **Passed (Vite build, exit 0)** |

Migration `0006_refund_remediation.sql` was applied to the development database when the local server started. The PostgreSQL run used isolated tenants created for the tests; older QA tenants were not modified or removed.

### Coverage of requested scenarios

The regression and PostgreSQL tests cover:

- Exact sequence: ₹500 payment → ₹100 refund → ₹150 refund → remaining ₹250 refund → another ₹1 refund rejected.
- Integer paise arithmetic, including 1-paise refunds, over-refund rejection and zero-balance rejection.
- Pending refund balance reservation, rejection, and invalid refund state transitions.
- Two simultaneous refund requests and simultaneous approvals (only one succeeds; no over-refund).
- Duplicate idempotency key, including concurrent duplicate requests, and same key on a different payment.
- Failed refund path and retry, plus sandbox failure simulation (counter mode cannot simulate failure).
- Partial refund followed by full remaining refund, full refund followed by attempted refund.
- Refunds against pending, failed and cancelled records.
- Owner, manager and cashier permissions; branch restriction and cross-tenant isolation.
- Partially refunded, fully refunded and cancelled invoice states.
- Refund audit trail entries, including failed refunds.

## 5. Frontend browser verification

Environment: local server at `http://127.0.0.1:3210` against the Supabase development database, with an isolated QA tenant and invoice created for UI verification:

- Tenant: `Refund UI Kitchen hc0n6` (tenant ID `a91c886b-fef8-45f4-9b77-7eef0b927ee0`)
- Branch: `Refund UI Main` (ID `f0d597ab-05fc-499d-b634-66662ab39a7f`)
- Invoice: `UI-UIR-00001` (ID `129f825a-61c7-43c7-ab32-9509ff98b12d`)
- Payment: `PAY-00001` (ID `8d04db0e-c733-490a-a410-bfb813b0ad19`), ₹500 cash counter payment with one ₹100 processed refund (₹400 remaining) before the UI run.

Checks performed in the browser:

1. Invoice detail showed `Paid` and `Partially refunded`, banner `₹100.00 refunded · ₹400.00 remaining refundable`, and payment card values:
   - Original payment: ₹500.00
   - Refunded: ₹100.00
   - Remaining refundable: ₹400.00
   - Status: Partially Refunded
2. Opening “Refund remaining” showed the modal breakdown: Original payment ₹500.00, Total refunded ₹100.00, Remaining refundable ₹400.00, Available now ₹400.00.
3. Invalid request: entered ₹500 (above available balance) and submitted. The UI blocked it with `Refund cannot be more than ₹400.00.` The modal stayed open and no data changed.
4. Valid partial refund of ₹150 with reason entered: processed successfully; new credit note `CN-UIR-00002` appeared; invoice showed `₹250.00 refunded · ₹250.00 remaining refundable`; payment still `Partially Refunded` with another refund action available.
5. Remaining ₹250 refund: modal showed total refunded ₹250.00 and remaining ₹250.00; processed successfully with credit note `CN-UIR-00003`.
6. After the final refund:
   - Payment row showed `₹500.00 (Refunded)`.
   - Banner showed `Fully refunded · ₹500.00 returned`.
   - Payment card showed Original payment ₹500.00, Refunded ₹500.00, Remaining refundable ₹0.00, status Refunded.
   - A disabled `Fully refunded` button was shown; no active refund action remained.
7. **Gap found and fixed during browser verification:** at first, a `REFUNDED` payment hid the remaining-refundable line and the disabled refund button. `InvoiceDetailPage.tsx` was updated to show both for refunded payments, then typecheck, build and browser verification were repeated successfully.
8. Payments page: table showed `Refunded −₹500.00`, `Remaining ₹0.00`, status `Refunded`. The payment detail modal showed original payment ₹500.00, total refunded ₹500.00, remaining refundable ₹0.00, all three processed refunds (₹250, ₹150, ₹100) and a disabled `Fully refunded` button.
9. Server log showed no request errors; the local server was stopped after verification.

The browser check used one desktop viewport (1280 × 900) and a single owner role. Role and branch permission rules were checked by automated backend and PostgreSQL tests.

## 6. Files changed

| File | Change |
|---|---|
| `server/services/payments.ts` | Refund eligibility, balance calculation, locking, idempotency, failure path, approval revalidation, derived payment refund fields |
| `server/routes/payments.ts` | Refund API idempotency, simulation option, `REFUND_FAILED` response, list enrichment |
| `server/services/billing.ts` | Invoice detail payment refund fields and derived `refund_status` |
| `server/db/migrations/0006_refund_remediation.sql` | PostgreSQL columns, indexes and `karobix_refund_guard` trigger |
| `server/migrations/003_refund_remediation.sql` | SQLite refund indexes |
| `server/schema.sql` | SQLite refund columns and constraints |
| `server/db/sqlite.ts` | Runtime column ensure and indexes for existing SQLite databases |
| `web/src/pages/InvoiceDetailPage.tsx` | Refund breakdown, modal, validation errors, disabled state, refunded payment display |
| `web/src/pages/PaymentsPage.tsx` | Refunded/remaining columns, detail tiles, refund modal/idempotency/error handling |
| `web/src/pages/BillingPage.tsx` | Failed approval handling and reload |
| `server/tests/refund.regression.test.ts` | New SQLite refund regression suite |
| `server/tests/postgres.integration.test.ts` | Extended PostgreSQL integration coverage for refund remediation |

## 7. Limitations and notes

- Live gateway refunds are intentionally not implemented. `LIVE` payments fail safely with a clear message; only sandbox simulations and counter-recorded refunds were exercised.
- Invoice status stays `PAID` or `CANCELLED`; refund state is exposed as the derived `refund_status` field. This avoids rewriting historical invoice rows to change presentation.
- Isolated QA records were added in the Supabase development project for integration and UI checks. Existing QA data was not reset, deleted or overwritten.
- Unrelated known issues outside the refund scope were not changed.
- Changes remain uncommitted and undeployed.
