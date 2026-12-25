# KAROBIX Document Security and Data Handling

This document describes how uploaded files and imported drafts are stored, protected, downloaded, retained and logged.

Related guides: [KAROBIX_OCR_GUIDE.md](KAROBIX_OCR_GUIDE.md) · [KAROBIX_ONBOARDING_PLAYBOOK.md](KAROBIX_ONBOARDING_PLAYBOOK.md) · [KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md](KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md) · [KAROBIX_USER_MANUAL.md](KAROBIX_USER_MANUAL.md)

## 1. Storage layout

- Local development storage: files are stored under `data/uploads/<tenantId>/<random-uuid>.<ext>` (override: `KAROBIX_UPLOAD_DIR`).
- Cloud storage (`STORAGE_DRIVER=supabase`): files are stored in a **private** Supabase Storage bucket (`SUPABASE_STORAGE_BUCKET`, default `karobix-documents`) under `tenants/<tenantId>/<shared|branchId>/<random-name>`. The server refuses a bucket where `public=true` and creates it privately (10 MB limit) if missing. Provider, bucket and object path are stored in the `documents` row.
- The local folder is **outside** `dist/` and is never served by the SPA static handler. The only way to read a file is an authenticated backend route (`GET /api/documents/:id/download`, or a short-lived server-generated signed URL where configured).
- The stored file name is a random UUID. It does not contain the original file name and cannot be guessed from ids or timestamps.
- Each `documents` row is tenant-scoped (`tenant_id`) and stores: title, category, original file name, stored name, MIME type, size, SHA-256, source, retention date, uploader id and name, created time.
- The same file (same SHA-256) uploaded again to the same tenant returns the existing document with `duplicate: true`. Bytes are not stored twice.

## 2. Allowed file types and limits

| Type | Extensions / MIME |
| --- | --- |
| PDF | `.pdf`, `application/pdf` |
| Images | `.png`, `.jpg`, `.jpeg`, `.webp` |
| Spreadsheets | `.xlsx`, `.xls`, `.csv` |
| Text | `.txt` |

- Maximum size: **10 MB** per file (`413`/`400 FILE_TOO_LARGE`).
- Anything else returns `400 UNSUPPORTED_FILE` (including executables, archives, HTML, scripts).
- Downloads are sent with `content-type` from the stored record, `content-disposition: attachment`, `cache-control: private, no-store`, and `x-content-type-options: nosniff`.

## 3. Authentication and tenant isolation

| Endpoint | Who can call it |
| --- | --- |
| `GET /api/documents` | Signed-in tenant member with `documents.view`, `documents.manage` or `imports.view` |
| `POST /api/documents` | `documents.manage` or `imports.manage` |
| `GET /api/documents/:id` (metadata + access log) | `documents.view` or `documents.manage` |
| `GET /api/documents/:id/download` | `documents.view`, `documents.manage` or `imports.view` |
| `POST /api/documents/purge-expired` | `documents.manage` |

- A signed-out request gets `401`.
- A member of another tenant gets `404 NOT_FOUND` for metadata, download and access log. The query filters by `id = ? AND tenant_id = ?`, so cross-tenant ids reveal nothing.
- Branch-scoped staff can only read metadata/download/access documents of their own branch. Cross-branch metadata, download, access and view requests return `403`. A `branchId` query parameter cannot override a branch-scoped user's branch. Regression test `security.test.ts` covers this.
- The KAROBIX Implementation Specialist role has no document permissions. Specialists can only upload through an authorised `/api/impl/assignments/:id/documents` call during an active session; those files are stored in the customer's tenant and listed in the owner's tracker.

The upgrade test uploads a file as one tenant and confirms another tenant gets `404` on metadata, download and access log, and an anonymous request gets `401`.

## 4. Access logging

Every action writes a row to `document_access_logs`:

- `UPLOAD` — when a new file is stored;
- `DOWNLOAD` — on a successful download, with user id, user name and IP if forwarded;
- `VIEW` — when the app records a view (`POST /api/documents/:id/view`);
- `PURGE` — when an expired file is removed by `POST /api/documents/purge-expired`.

Actions allowed by the schema: `UPLOAD, VIEW, DOWNLOAD, UPDATE, DELETE, PURGE`. The owner can see the history for each document in the Document Centre modal. Document uploads and downloads also write `audit_logs` (`DOCUMENT_UPLOADED`, `DOCUMENT_DOWNLOADED`).

## 5. Retention and purge

- Each document gets `retention_until = created_at + DOCUMENT_RETENTION_DAYS` (default **365 days**).
- `POST /api/documents/purge-expired` removes the stored file for every document past `retention_until` in the current tenant, writes a `PURGE` access log row, and writes `DOCUMENTS_PURGED` to the audit log. The metadata row stays so the audit trail is not lost.
- Purge is manual (a button in the Document Centre) and is tenant-scoped. It is never automatic on upload.
- A purged file's download returns `404 FILE_MISSING`.

## 6. Import drafts are private too

- Import jobs (`import_jobs`) and draft rows (`import_rows`) are tenant-scoped and not readable outside the tenant.
- The original import file is stored as a Document (`category = import-<type>`, `source = smart-import`) and linked by `import_jobs.document_id`. For purchase invoices the document id is written into the draft PO notes (`Original bill attached (document <id>)`).
- `raw_text` in the job is limited to the first 20,000 characters.
- Employee import columns for passwords, Aadhaar/PAN, bank details, IFSC, UPI and cards are removed before storage (see `KAROBIX_OCR_GUIDE.md`).

## 7. Secrets and credentials

- OCR provider keys (`OCR_API_KEY`), payment gateway secrets and session tokens are read from server environment variables or cookies and never returned by document, import or specialist APIs. Payment gateway `key_secret` and `webhook_secret` are encrypted at rest with AES-256-GCM (`enc:v1:`) using server-only `PAYMENT_SECRETS_ENCRYPTION_KEY`; legacy plaintext rows use `bun run migrate:payment-secrets`. A missing/invalid key fails safely and never stores plaintext.
- `SUPABASE_SECRET_KEY` (preferred, starts with `sb_secret_`), optional legacy fallback `SUPABASE_SERVICE_ROLE_KEY`, and `DATABASE_URL` are server-only. Only backend code reads them. Never expose them to the frontend, Vite variables, logs or reports. Never require both keys; when both exist the preferred key is used.
- Specialist setup views never select `users.password_hash`, `payment_gateway_configs`, `sessions.token_hash` or webhook secrets. Tests check that responses contain neither `password_hash` nor an `$argon2` hash.
- Invitation tokens are stored as SHA-256 hashes. The plain token is returned once to the owner when the invitation is created.

## 8. Migration, backup and rollback

- SQLite migration files live in `server/migrations/` and are mirrored into `server/schema.sql`. `bun run migrate` runs `scripts/migrate.ts`, which copies the SQLite database to `backup/`, applies pending SQLite migrations and records versions in `schema_migrations`.
- PostgreSQL migrations live in `server/db/migrations/0001`–`0005` and are tracked with checksums in `schema_migrations`. Use `bun run migrate:pg`. See `KAROBIX_DATABASE_SCHEMA_MAPPING.md`, `KAROBIX_POSTGRESQL_OPERATIONS_GUIDE.md` and `KAROBIX_BACKUP_AND_RECOVERY_GUIDE.md`.
- The SQLite→PostgreSQL transfer (`bun run migrate:pg-data`) is dry-run by default, is idempotent and never modifies the SQLite source. The verified source backup remains available for rollback.
- Rollback: stop the app, restore the chosen verified backup to the database path (or switch `DB_DRIVER=sqlite` / `STORAGE_DRIVER=local`), restart and verify. Never delete existing backups.

## 9. Known limitations

- There is no antivirus or content scanning of uploaded files. Only type, extension, size and MIME checks are applied.
- There is no per-file encryption at rest beyond the host's disk protection. Database and uploads share the server disk.
- Supabase Storage support exists for private cloud files, but live Storage upload/download/privacy tests were not run in this session because Supabase credentials are not configured.
- RLS is defence in depth only: the backend service role bypasses RLS, so server-side tenant/branch checks remain mandatory.
- `DELETE` of a single document is not exposed; files leave storage through retention purge. Metadata stays for the audit trail.
- IP addresses are recorded only when a reverse proxy sends `x-forwarded-for`.
- Download links are session-authenticated; there are no public share links (by design).
- The SPA static handler serves only `dist/`; keep `KAROBIX_UPLOAD_DIR` outside any public web folder on other hosts.

## 10. Test results

Test 14 in `server/tests/upgrade.test.ts` verifies: SHA-256 duplicate detection, random stored name, private storage outside `dist/`, unsupported file rejection, anonymous download `401`, other-tenant metadata/download/access `404`, owner download with attachment/private headers, access log row for `DOWNLOAD`, access history via API, and purge endpoint. Test 20 verifies audit event coverage and the migration runner (backup created, idempotent re-run, existing data preserved). All pass.
