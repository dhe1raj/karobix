# KAROBIX Security Remediation Report

Date: 2026-12-24
Scope: verified security and financial findings from the prior audit, fixed in the local repository. No production deployment was performed.

## 1. Audit verification note

`karobix_master_audit_report.md` was not present in the repository. Every finding below was therefore verified directly from source code and runtime behaviour before changing anything. The preliminary 52/100 score could not be re-read from the missing report and is not treated as a measured result here.

## 2. Finding-by-finding remediation

| ID | Finding | Verification result | Status | Evidence |
| --- | --- | --- | --- | --- |
| P0-1 | Unauthenticated `POST /api/demo/reset` possible when demo mode is on | Verified. The route previously allowed reset with demo mode and a weak owner check. | **Fixed** | `server/routes/auth.ts` now requires: authenticated platform-administrator actor, `DEMO_MODE=true`, `NODE_ENV !== "production"`, `ALLOW_DEMO_RESET=true`, and body confirmation `RESET_DEMO_DATABASE`. Default/example config disables reset. `render.yaml` sets `DEMO_MODE=false` and `ALLOW_DEMO_RESET=false`. Tests cover anonymous (401), owner (403), missing confirmation (400), production deployment with flags forced on (403 `DEMO_RESET_DISABLED`), and local platform-admin reset (200). |
| P0-2 | Render Free relies on ephemeral SQLite and local uploads | Verified. `render.yaml` used a free Render service without durable storage. | **Mitigated in code/config; cutover blocked** | `render.yaml` now sets `DB_DRIVER=postgres`, `STORAGE_DRIVER=supabase`, `DEMO_MODE=false`, `ALLOW_DEMO_RESET=false`, and documents the Free-plan sleep/ephemeral limits. PostgreSQL and Supabase Storage adapters exist. A live Render/Supabase deployment was not performed and is not claimed. |
| P0-3 | Gateway `key_secret` / `webhook_secret` stored in plaintext | Verified. Raw secrets were written to `payment_gateway_configs`. | **Fixed** | `server/lib/crypto.ts` adds AES-256-GCM (`enc:v1:` format, random IV, auth tag, optional AAD). Key comes only from server env `PAYMENT_SECRETS_ENCRYPTION_KEY`: exactly 64 hexadecimal characters (32 bytes) or 44-character standard base64 (32 bytes, ending with `=`). Secrets are never returned by APIs or logged. Missing/invalid key throws `CRYPTO_CONFIG_ERROR` (500) instead of storing plaintext. Legacy rows are migrated by `bun run scripts/migrate-payment-secrets.ts` (idempotent). Tests cover round trip, tamper rejection, missing key failure, API redaction, DB ciphertext check and legacy migration retries. |
| P0-4 | `business_profiles.tax_inclusive` not respected in order/invoice tax | Verified. Tax was always added on top. | **Fixed** | `server/lib/tax.ts` computes line tax for inclusive and exclusive prices; `server/services/billing.ts` rebuilds totals using the business profile flag; CGST/SGST/IGST split and HSN are stored on orders/invoices. Tests independently check paise arithmetic and API order/invoice totals for inclusive (10,500 → taxable 10,000 + GST 500) and exclusive (10,500 → taxable 10,500 + GST 525). Invoice final total is rounded to the nearest rupee with an explicit `round_off_paise` (-25 in the test), so subtotal + tax + round-off = total. Existing historic rows are not rewritten. |
| P1-1 | Fully refunded invoice cannot be cancelled | Verified. Cancellation re-checked paid amount against total without accounting for refunds. | **Fixed** | `server/services/billing.ts` checks net collected amount and permits cancellation after a full refund. Test pays 10,500, refunds 10,500, cancels invoice, verifies `CANCELLED`, zero-value `CANCELLATION` credit note plus `REFUND` credit note, and that further payments return 409. Audit events `REFUND_PROCESSED` and `INVOICE_CANCELLED` are recorded. |
| P1-2 | Missing branch isolation on `POST /api/refunds/:id/reject` | Verified. Approval had a branch check; reject did not. | **Fixed** | `server/routes/payments.ts` applies branch ownership checks to both approve and reject. Test creates a cashier in Branch B, a pending refund in Branch B, and confirms a Branch A manager receives 403 on approve and reject while the refund stays pending; tenant owner resolves it. |
| P1-3 | Missing branch isolation on document endpoints | Verified. Document read/download/access routes were tenant-scoped only. | **Fixed** | `server/routes/documents.ts` and `server/services/documents.ts` enforce branch scope on list, metadata, download, signed access and view logging. Test uploads a private PDF to Branch B and confirms a Branch A manager gets 403 on metadata/download/access/view and does not see it in list results; another tenant gets 404. |
| P1-4 | View-only payment permission allows reconciliations | Verified. Reconciliation creation accepted `payments.view`. | **Fixed** | `server/routes/payments.ts` requires `payments.create` or `payments.reconcile` for reconciliation mutations. Test confirms an auditor can GET reconciliation (200) but POST reconciliation and POST payment are 403. |
| P1-5 | CGST/SGST/IGST and HSN incomplete | Verified in billing lines. | **Fixed** | Invoice and invoice-item rows now carry CGST/SGST/IGST (and tax-inclusive flag) and product HSN. Test confirms 250/250 split for inclusive and 262/263 split for exclusive, and HSN `996331` copied to the invoice item. |
| P1-6 | Frontend single ~1,215 KB JS bundle | Verified: production build produced one 1,244.15 kB JS file. | **Fixed** | `web/src/App.tsx` uses route-level `React.lazy` + `Suspense` for all pages. Production build now has a 265.99 kB entry (80.43 kB gzip); the 409.54 kB chart chunk (112.03 kB gzip) loads only for dashboard/analytics; Go pages are separate 8–22 kB chunks. Full build output checked; local browser smoke check on a temporary DB copy verified `/go/login` → `/go/tables` loaded lazy chunks and tables API 200 (no page errors). Other screens were not rechecked. |
| P1-7 | Bun unavailable blocked runtime tests | Bun 1.4.2 is available in this environment. | **Resolved** | Tests executed successfully; see results below. |

## 3. Additional hardening completed

- Async database refactor completed across the server so both SQLite and PostgreSQL drivers use the same awaited data-access API.
- PostgreSQL connection errors are wrapped and sanitised; connection strings and passwords are not logged. Pool size is bounded (`PG_POOL_MAX`, default 5, clamped 1–20). `prepare: false` is set for Supabase PgBouncer transaction pooling compatibility.
- Migration checksums and a transaction-scoped advisory lock prevent double application and detect edited applied migrations.
- SQLite writes remain transactionally consistent for orders, bills, payments, refunds, stock and imports. PostgreSQL uses the same transaction boundaries through `tx()`.
- Supabase Storage uploads validate the bucket is private (`public=false`), create it privately if absent, use server-generated safe object paths (`tenants/<tenant>/<branch>/<file>`), reject public buckets, and are served only through authenticated backend routes or short-lived signed URLs (30–300 s). Uploads retain existing type/magic-byte/size validation in document handling.
- `scripts/migrate-payment-secrets.ts` and `bun run migrate:payment-secrets` added for legacy plaintext encryption.
- `.env.example` documents server-only variables and contains placeholders only.

## 4. Tests run (actual output summary)

Command: `bun test server/tests`

- 5 files, **52 passed, 8 skipped, 0 failed**, 846 assertions (60 tests; Phase 2 local run).
- Skipped tests: 7 PostgreSQL integration tests (`TEST_DATABASE_URL` not configured) and 1 live Supabase Storage test (credentials/flags not configured). Latest Phase 2 local run: 52 passed, 8 skipped, 0 failed across 5 files (60 tests).
- New security regression file `server/tests/security.test.ts`: 17 passed, 138 assertions.
- Existing `acceptance.test.ts` (15 tests) and `upgrade.test.ts` (20 tests) still pass.
- Config-only suite added later (`supabase-config.test.ts` + skipped live `supabase.storage.test.ts`): **13 passed, 1 skipped, 0 failed**, 75 assertions. No database or network connection. It validates `SUPABASE_SECRET_KEY` preference, legacy fallback, fail-safe malformed key handling, no secret values in errors, Storage config resolution, and exact AES-256-GCM key formats (64 hex chars or 44-char standard base64). Production `dist/` scan found no privileged variable names or secret values.

Other checks:

- `bun run typecheck` (server + web): passed.
- `bun run build`: passed; entry JS 265.99 kB (gzip 80.43 kB), CSS 70.68 kB (gzip 13.58 kB).
- PostgreSQL migrations executed on the PGlite PostgreSQL engine: 5 migrations OK, 76 tables, 76 with RLS, 64 policies.
- SQLite-to-PostgreSQL preflight on PGlite: all 2,938 rows inserted, 0 row errors, 0 count mismatches, 30 monetary/quantity sums matched.

## 5. Residual risks and work not done

- **Supabase live verification is blocked.** `DATABASE_URL`, `SUPABASE_URL`, and a Supabase server key (`SUPABASE_SECRET_KEY` preferred, or legacy `SUPABASE_SERVICE_ROLE_KEY` fallback) are not configured. PostgreSQL integration tests and live Storage tests did not run.
- **RLS is defence in depth only.** The backend uses a privileged database role that bypasses RLS, and KAROBIX does not use Supabase Auth. Server-side session/branch checks remain the primary control. RLS blocks direct anon/authenticated Data API access; a future restricted database role must set `app.tenant_id` / `app.is_platform_admin` per transaction.
- **No production cutover.** `DB_DRIVER` defaults to `sqlite`; `render.yaml` configures the target cloud mode but was not deployed. Render Free is not suitable for production even with external PostgreSQL/Storage because it sleeps and has free-tier limits.
- **Secrets:** rotate any real payment gateway secrets that were previously stored in plaintext after running the encryption migration. The demo/test keys used in tests are fake.
- **Still missing before a public launch:** Content-Security-Policy at the reverse proxy/app, antivirus scanning for uploads, email/SMS notifications, live payment provider certification, automated browser E2E tests, and a tested Supabase restore drill.
- **No live external payment gateway claims.** Encryption at rest does not change sandbox/live certification status.
