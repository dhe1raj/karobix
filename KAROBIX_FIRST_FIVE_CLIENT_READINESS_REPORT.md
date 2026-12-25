# KAROBIX — First Five Client Readiness Report

**Date:** 2026-12-25 (UTC)
**Verified release code:** `d2193804f0dbed3b37afd0d5d125047d6f0921c1` (reports added in the next commit on `main`)
**Verdict:** **NOT READY to onboard any real restaurant.** 0 of the first five clients can be onboarded today. Customers must not be onboarded into `karobix-dev` or `karobix-demo`; the production environment (`karobix-prod` + `https://app.karobix.in`) does not exist yet.

The repeatable onboarding product workflow and white-glove playbook are implemented and locally tested. The blocking items are production infrastructure, production backup/restore, live lead capture, production admin provisioning and final live verification.

## 1. Repeatable onboarding workflow (12 steps)

Each restaurant gets its own isolated tenant in production only, its own owner account, branches, staff roles, data and private documents. Never reuse demo credentials or copy demo/QA restaurants.

| Step | KAROBIX capability and procedure | Evidence of implementation / tests | Gap or gate before real use |
| --- | --- | --- | --- |
| 1. Restaurant registration | Owner registers at `/register` on the production app; creates organisation and owner account. With `DEMO_MODE=false`, registration is open on production and demo seeding is off. | Acceptance TEST 1 (register restaurant and owner) passes; security tests verify demo-only registration blocks on demo, not production. | Production deployment and verified HTTPS/registration flow are missing. Do not use dev/demo. |
| 2. Owner account | Owner receives the `owner` role; passwords use Argon2id; session cookie is HttpOnly, SameSite=Lax, Secure in production. | Acceptance tests pass; cookie flags verified in `server/lib/auth.ts`. | Production admin/owner flow not live-tested; legal/contact details still unset. |
| 3. Branch configuration | Configure business profile, taxes, invoice prefix, first branch and additional branches; branch-scoped access enforced. | Acceptance TEST 2 passes (branch, employees, roles, permission enforcement); PostgreSQL RBAC/branch isolation test passes earlier. | Must verify the new customer’s actual branch setup and invoice series before first bill. |
| 4. Tables | Add dining areas and tables for each branch; floor plan, table status and KDS/waiter use them. | Table/floor-plan workflow covered in acceptance tests; onboarding QA noted tables API works but a new white-glove workspace had 0 tables after org creation. | Tables are customer-provided; verify all table records and dining areas are created. Launch checklist requires evidence note (3–300 characters) for “Dining areas and tables created”. |
| 5. Menu import | Import menu via Smart Import (CSV, Excel, text-layer PDF, pasted text, or image OCR) as reviewable drafts; approve rows only after human review. Duplicate rows flagged. | Upgrade tests 2, 4, 15 pass; acceptance test 3 passes; OCR/extraction fixtures tested earlier (menu CSV/XLSX/PDF/image). OCR rows require review; some numeric OCR cases need manual correction. | Verify imported menu categories, items, prices, variants, tax rates and kitchen stations. Do not approve OCR drafts without checking quantities/prices. Scanned PDFs and Indian-language OCR are not supported. |
| 6. Employees and roles | Import employees without login creation; blocks password/identity/bank columns; generates invitations for staff to set their own password; roles and branch scope enforced. | Upgrade tests 5, 6 pass; security tests cover employee login/invitation restrictions and demo blocks. | No email/WhatsApp sending: share invitation links manually. Confirm each employee’s role and branch before training. |
| 7. Inventory | Add suppliers, import opening stock, link recipes; stock changes only on goods receipt; opening stock posts OPENING movements. | Upgrade tests 8, 10, 11, 13 pass; PO stock-only-after-receipt verified in acceptance/QA. | Verify opening stock units, conversions, supplier records and recipes; OCR invoice quantities need human review. |
| 8. Staff training | Use the 22-task / 10-phase onboarding workflow and help centre; mark owner/manager training complete with evidence note on the launch checklist. | Upgrade tests cover onboarding request, claim, authorise, tasks, comments, approvals, feedback and launch; evidence note requirement added (commit `d7cf697`) and tested. | Training records are task/checklist based only; no separate attendance or LMS. Notifications are in-app only. Schedule and deliver training manually; record evidence. |
| 9. First bill | During setup: waiter order → KOT on kitchen board → bill/invoice → payment recording. Verify GST inclusive/exclusive setup, totals, invoice numbering and stock impact. | Order, kitchen, billing and payment backend flows are covered by acceptance tests; tax, round-off, partial refund and cancellation rules pass regression tests. QA’s white-glove run did **not** execute a complete sale in the new workspace. | **Mandatory live verification in a production test tenant/setup workspace before launch approval:** complete a first test bill end-to-end with real staff devices. Do not claim production sale flow verified until this is observed. |
| 10. First successful payment recording | Record counter payment or labelled sandbox simulation; multiple payments per invoice supported; refunds/credit notes preserve history. | Acceptance payment tests and refund regression tests pass; payment permissions enforced. | **Live payment gateway processing is disabled.** Only counter-recorded and sandbox-simulated payments are allowed. Confirm with the customer which mode is used; never claim live gateway settlement. |
| 11. Launch approval | Complete the 18-point launch checklist (all 18 required, each with evidence 3–300 characters); owner feedback then “Go live now”; specialist assignment ends and access is revoked. Server rejects READY_FOR_LAUNCH if any item lacks evidence. | Upgrade/implementation tests pass: 22 tasks, 18-item gating, evidence gate `EVIDENCE_REQUIRED`, approvals, feedback, launch and session termination. | Run the checklist with real evidence in the production tenant. Do not tick items without proof. Owner must explicitly approve go-live. |
| 12. Post-launch support | Help Centre, in-app task/comments and owner tracker remain available; specialist access is time-limited and ended at launch; owner can request further support. | Help Centre and onboarding tracker tests pass; specialist boundaries tested (403 before authorisation, after revoke, after launch; 404 unrelated records). | No automated email alerts, uptime monitoring, or 24/7 support tooling configured yet. Set a manual support rota for the first five clients; review the 7-day post-launch checklist. |

## 2. Environment and isolation rules for every onboarding

1. **Production only:** onboard customers only on `https://app.karobix.in` backed by `karobix-prod`. Never use `karobix-dev` or `karobix-demo` for customers.
2. **One tenant per restaurant:** each customer gets a new organisation, owner account, branches, staff, menu, inventory, customers, documents and reports isolated by tenant ID and branch checks. KAROBIX operators use platform administration, not customer credentials.
3. **Private documents:** customer files go to the production private bucket through the Document Centre with tenant/branch access checks and access logs. Do not email/store customer files in temp exports or backups outside the approved backup process.
4. **No demo data in production:** `DEMO_MODE=false`; never copy demo or QA restaurants, users, platforms or storage objects into `karobix-prod`; never copy real customer data into demo.
5. **Payment scope:** record counter payments and sandbox simulation only until live gateway integration is separately approved and certified.
6. **Communication:** automatic email/WhatsApp notifications are not implemented; share invitations and status updates manually until an approved integration exists.

## 3. Hard pre-onboarding gates (all must be true)

| Gate | Requirement | Current status |
| --- | --- | --- |
| G1. Production Supabase | `karobix-prod` exists with separate `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, new `PAYMENT_SECRETS_ENCRYPTION_KEY`; migrations `0001`–`0007` applied; private bucket verified; no dev/QA data copied | **BLOCKED** — project not created |
| G2. Production hosting | `app.karobix.in` deployed from `main` on Hostinger with Hono/Bun and production env; HTTPS valid; `/api/health` returns `ok:true, demoMode:false, publicDemo:false`; HSTS/CSP/security headers verified; kitchen polling and restart persistence verified | **BLOCKED** — not deployed; DNS unresolved; no site slot |
| G3. Public demo separated | `karobix-demo` exists and `demo.karobix.in` is deployed with its own DB/Storage/keys, `DEMO_MODE=true`, `NODE_ENV=production`, `ALLOW_DEMO_RESET=false`, synthetic data only; demo isolation and cross-tenant denial verified live | **BLOCKED** — demo not deployed |
| G4. Backup and recovery | Production backup schedule configured (encrypted off-site copy or approved paid backup plan), retention agreed, and a restore drill into a separate approved project/bucket passes | **BLOCKED** — dev-only PGlite drill; no production backup exists |
| G5. Production admin | Real platform administrator provisioned under controlled database access; platform-admin-only lead management verified; no demo admin credentials used | **BLOCKED** — no production admin exists |
| G6. Marketing lead workflow | `karobix.in` Contact and Book a Demo submissions stored in production PostgreSQL, duplicate/idempotency/rate-limit/spam protections working, and readable only by platform administrator; a synthetic live test lead is stored and removed/retained per policy | **BLOCKED** — API offline; forms show network error; no lead stored |
| G7. Production sale verification | In a production verification tenant or the restaurant workspace before go-live: complete registration → branch → tables → menu import → employee invitation → inventory → test order → KOT → bill → payment recording → refund/credit note (optional) → reports; verify roles and branch isolation with real devices and collect evidence notes | **NOT DONE** — must be executed after G1–G3 pass |
| G8. Demo & production security verification | Live checks deny demo visitors access to another tenant, production data and platform admin; live production checks deny unauthorised roles/branches and service health succeeds | **NOT DONE** — no live endpoints |
| G9. Legal and contact details | Approve `PUBLIC_LEGAL_NAME` and public contact details (email/phone/address) for website, invoices and customer communications | **PENDING** — values not provided; placeholders/empty fallbacks remain |
| G10. Capacity and support | Confirm Hostinger combined resource usage, OCR/import timing under 120 s, backup of imports, support contact and training schedule for each client | **PENDING** — app/demo not running; no monitoring configured |
| G11. OCR and document quality | For each restaurant, test its real menu/invoice photos and confirm human review workflow; English-only OCR and no scanned-PDF support are communicated | **PER-CLIENT / PENDING** |
| G12. Payment scope sign-off | Customer accepts counter/sandbox-only payment recording (no live gateway processing) or agrees to wait for a separately approved gateway integration | **PER-CLIENT / PENDING** |

**Rule:** if any customer would be placed on `karobix-dev`, `karobix-demo`, SQLite, local storage or shared credentials, stop onboarding.

## 4. First-five rollout sequence after gates pass

1. **Internal pilot tenant in production:** complete G1–G8 with a disposable verification tenant; record checklist evidence; delete/retire only after owner-approved retention policy (never delete existing QA data or projects).
2. **Client 1:** full white-glove onboarding using the 12-step workflow; complete all 18 launch checklist items with evidence; owner approves go-live; capture first bill and payment evidence.
3. **Clients 2–5:** repeat in sequence, one isolated tenant each; complete training and a production test bill before each go-live; no parallel onboarding beyond the support team’s capacity.
4. **Post-launch (first 7 days per client):** daily check of bills, payments, stock, imports, staff access and backups; confirm no cross-tenant access; review delayed OCR/import jobs; collect owner feedback and support issues.
5. **Per-client closure:** owner feedback recorded; platform admin verifies specialist access ended; documents stored only in the customer’s private tenant space; no customer data placed in Git, demo, backups outside the approved process, reports or chat.

## 5. Per-client launch record (to complete for each of the five)

| Field | Client 1 | Client 2 | Client 3 | Client 4 | Client 5 |
| --- | --- | --- | --- | --- | --- |
| Restaurant / legal name | — | — | — | — | — |
| Production tenant ID | — | — | — | — | — |
| Owner account created (production) | Blocked | Blocked | Blocked | Blocked | Blocked |
| Branch / tables / GST verified | — | — | — | — | — |
| Menu imported and reviewed | — | — | — | — | — |
| Employees invited and roles checked | — | — | — | — | — |
| Inventory / suppliers / recipes verified | — | — | — | — | — |
| Training completed (evidence) | — | — | — | — | — |
| First test bill and payment recorded | — | — | — | — | — |
| 18/18 checklist with evidence | — | — | — | — | — |
| Owner go-live approval | — | — | — | — | — |
| Specialist access ended | — | — | — | — | — |
| Backup verified before onboarding | — | — | — | — | — |
| Post-launch review date | — | — | — | — | — |

All five are **BLOCKED** until G1–G12 are cleared. No real customer has been onboarded and no customer record was created during this launch phase.

## 6. Product limitations to disclose before signing a client

- Live payment gateway processing is disabled; payments are counter-recorded or sandbox-simulated only.
- Automatic email/WhatsApp notifications and invites are not sent; share links and updates manually.
- OCR supports English only, requires human review of every row, and does not support scanned PDFs; invoice and employee photo parsing can misread quantities/roles and must be checked.
- No antivirus scanning for uploaded files; uploads are restricted by type, size, magic bytes and access controls.
- Kitchen updates use HTTP polling (no WebSockets); large OCR/import jobs run inside a bounded processing request and are subject to Hostinger’s 120-second request limit.
- Full responsive/keyboard review of every application screen and fresh production end-to-end sale verification remain open until the production environment exists.
- Backups and retention must be approved before any customer data is stored; Supabase Free has no automatic backups and pauses after 7 days of low activity.

## 7. Evidence reference

- Onboarding playbook: `docs/KAROBIX_ONBOARDING_PLAYBOOK.md` (22 tasks, 10 phases, 18 checklist items, evidence rule).
- OCR guide and known limits: `docs/KAROBIX_OCR_GUIDE.md`, `docs/KAROBIX_FINAL_QA_REPORT.md`.
- Partial refund remediation: `KAROBIX_PARTIAL_REFUND_REMEDIATION_REPORT.md`.
- Backup/restore drill (dev only): `KAROBIX_SUPABASE_BACKUP_RESTORE_REPORT.md`.
- Current test run (2026-12-25): 95 pass, 11 skip, 0 fail; typecheck and both builds pass; secret scan 0 findings.
- Environment and deployment blockers: `KAROBIX_THREE_ENVIRONMENT_REPORT.md`, `KAROBIX_THREE_WEBSITE_DEPLOYMENT_REPORT.md`, `KAROBIX_PRODUCTION_SECURITY_REPORT.md`, `KAROBIX_FINAL_LAUNCH_REPORT.md`.
