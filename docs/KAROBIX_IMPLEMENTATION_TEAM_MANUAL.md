# KAROBIX Implementation Team Manual

This manual is for KAROBIX Implementation Specialists and the team that supports them. It explains the dedicated role, the workspace, the access rules, the audit trail and the code locations.

Related guides: [KAROBIX_ONBOARDING_PLAYBOOK.md](KAROBIX_ONBOARDING_PLAYBOOK.md) · [KAROBIX_OCR_GUIDE.md](KAROBIX_OCR_GUIDE.md) · [KAROBIX_DOCUMENT_SECURITY.md](KAROBIX_DOCUMENT_SECURITY.md) · [KAROBIX_USER_MANUAL.md](KAROBIX_USER_MANUAL.md)

## 1. The role

| Item | Value |
| --- | --- |
| Role code | `implementation_specialist` |
| Role name | KAROBIX Implementation Specialist |
| Scope | `platform` |
| Permissions | `implementation.access`, `help.view` |
| Platform tenant | `karobix-platform` (slug `karobix-platform`) |
| Demo account (DEMO_MODE=true) | `specialist@demo.onepos.app` / `Demo@1234` |
| Role record id | `role_implementation_specialist` |

The role is re-synchronised from `ROLE_PERMISSIONS` in `server/seed.ts` on every start. It is blocked from employee assignment in `/api/employees` and hidden from the assignable role list.

## 2. Hard rules

1. **Assigned customers only.** Every `/api/impl/*` endpoint that touches an assignment checks `assignment.specialist_user_id === auth.user.id`. Another specialist gets `404` (not `403`) so assignments cannot be enumerated.
2. **Explicit owner authorisation.** No customer data can be read or written while the assignment is `PENDING_OWNER_AUTHORISATION`, `REVOKED`, `EXPIRED`, or past `access_expires_at`.
3. **Time-limited access.** The owner sets 1–30 days. The server checks expiry on every request; an expired assignment is marked `EXPIRED` and its sessions are ended.
4. **Visible active session.** Customer data endpoints require an active `onboarding_sessions` row. Sessions last at most 2 hours and never past the owner's `access_expires_at`. The owner sees every session in `/onboarding-tracker`.
5. **Separate flags for financial and employee data.** `financial_access` and `employee_access` default to 0. When 0, the setup view returns `null` for that data with a reason string.
6. **No credentials.** Passwords, password hashes, payment gateway keys, webhook secrets and session tokens are never selected by any `/api/impl/*` query or returned. There is no endpoint to sign in as a customer or impersonate a user.
7. **No invisible access.** Every session start/end, setup view, task change, checklist change, approval request, document upload, organisation creation and ready-for-launch action writes an audit log row.
8. **Owner can revoke at any time.** Revocation ends active sessions immediately and blocks all `/api/impl/*` data access with `403 ACCESS_REVOKED`.

## 3. Workspace (`/implementation`)

Sign in as the specialist. The sidebar shows **Setup & help → Implementation** and **Help & Support** only.

- **Stat cards:** my customers, active access, awaiting owner, open requests.
- **My assigned customers:** every request assigned to you, with access status, flags, and whether a session is active.
- **Open customer requests:** requests with no active or pending assignment. **Claim request** creates your assignment (`PENDING_OWNER_AUTHORISATION`) and moves the request to `ASSIGNED`.
- **Customer panel:**
  - status badges, progress %, access end time, flags;
  - **Start work session** (only when access is `ACTIVE` and no session is active) and **End session**;
  - **Create organisation** form (phase 2) when the customer has no tenant yet;
  - **Setup snapshot** (counts, and financial/employee blocks only with flags);
  - **10-phase tasks** with status, note, comments;
  - **Launch checklist** toggles and **Mark ready for launch**;
  - **Documents** upload to the customer Document Centre;
  - **Ask the owner for approval**;
  - **Session log**.

## 4. Standard operating steps

1. Open `/implementation`. Claim a `REQUESTED` customer only when you can start the kick-off.
2. Wait for the owner to authorise. Use the time to review the request notes. Do not ask the owner for passwords.
3. Start a session before opening data. Work in short sessions and end them when done.
4. Create the organisation with the owner's real legal name, address, GSTIN and branch details. The owner keeps ownership; the workspace appears under their login.
5. Run the phases in order. Use Smart Import for menu, staff, suppliers, customers, opening stock, expenses, purchase bills and recipes. Always review drafts with the owner.
6. Record decisions as task comments. Ask for approval through the approvals feature for price, scope, data or go-live decisions.
7. Tick checklist items only when verified. A test bill and payment must be seen.
8. Mark ready for launch when all 18 items are done. Remind the owner to revoke access or to go live.
9. Do not keep access after go-live. Ask the owner to go live (which ends access) or release the assignment.

## 5. What a specialist can and cannot do

| Can | Cannot |
| --- | --- |
| View and update own assigned requests and tasks | View another specialist's assignments |
| Start/end own sessions during active access | Create a session before authorisation or after expiry/revocation |
| Create an organisation for the assigned owner | Create more than one organisation per owner |
| Mark checklist items and request launch readiness | Force `READY_FOR_LAUNCH` with incomplete checklist |
| Request owner approvals and upload onboarding documents | Read customer passwords, hashes, gateway secrets or session tokens |
| Open financial data only with `financial_access` | Impersonate any user or call tenant business APIs (`/api/organisation`, `/api/invoices`, `/api/employees`, `/api/documents` return 403) |
| Open employee records only with `employee_access` | Change owner roles or permissions |

## 6. API reference (`/api/impl/*`, permission `implementation.access`)

| Method and path | Session needed | Purpose |
| --- | --- | --- |
| `GET /api/impl/overview` | No | My assignments, open requests, stats |
| `POST /api/impl/requests/:id/claim` | No | Claim an open request |
| `GET /api/impl/assignments/:id` | No | Assignment detail (no customer business data) |
| `POST /api/impl/assignments/:id/session` | No | Start a visible, time-limited session |
| `POST /api/impl/sessions/:id/end` | No | End own session |
| `POST /api/impl/assignments/:id/organisation` | Yes | Create the customer's organisation for the owner |
| `GET /api/impl/assignments/:id/setup` | Yes | Scoped setup snapshot + counts + flags |
| `PATCH /api/impl/tasks/:id` | Yes | Update task status/note and write history |
| `POST /api/impl/tasks/:id/comment` | Yes | Comment as specialist |
| `PATCH /api/impl/assignments/:id/checklist/:key?done=&evidence=` | Yes | Toggle a checklist item |
| `POST /api/impl/assignments/:id/approvals` | Yes | Request owner approval |
| `POST /api/impl/assignments/:id/documents` | Yes | Upload a document to the customer Document Centre |
| `POST /api/impl/assignments/:id/ready-for-launch` | Yes | Gated by all 18 checklist items |
| `POST /api/impl/assignments/:id/release` | No | Release an assignment (revokes and ends sessions) |

Error codes: `NOT_AUTHORISED` (not yet authorised), `ACCESS_REVOKED`, `ACCESS_EXPIRED`, `NO_SESSION`, `NOT_FOUND` (not your assignment), `CHECKLIST_INCOMPLETE`.

## 7. Audit events

| Event | When |
| --- | --- |
| `ONBOARDING_SPECIALIST_ASSIGNED` | Claim |
| `ONBOARDING_SESSION_STARTED` / `ONBOARDING_SESSION_ENDED` | Session start/end |
| `ONBOARDING_ORGANISATION_CREATED` | Organisation created for owner |
| `SPECIALIST_SETUP_VIEWED` | Every setup snapshot view (records flags) |
| `ONBOARDING_TASK_UPDATED`, `ONBOARDING_TASK_COMMENTED` | Task workflow |
| `ONBOARDING_CHECKLIST_UPDATED` | Checklist toggle |
| `ONBOARDING_APPROVAL_REQUESTED`, `ONBOARDING_APPROVAL_DECIDED` | Approvals |
| `ONBOARDING_DOCUMENT_UPLOADED` | Document shared |
| `ONBOARDING_READY_FOR_LAUNCH` | Launch readiness |
| `ONBOARDING_ASSIGNMENT_RELEASED` | Specialist releases |
| `ONBOARDING_ACCESS_AUTHORISED`, `ONBOARDING_ACCESS_REVOKED`, `ONBOARDING_LAUNCHED`, `ONBOARDING_FEEDBACK_SUBMITTED` | Owner actions |

Audit rows use the customer `tenant_id` when it exists, so the owner sees them in **Activity log**.

## 8. Code map

| Area | Files |
| --- | --- |
| Role, permissions, demo specialist | `server/seed.ts` |
| Onboarding workflow helpers | `server/services/onboarding.ts` |
| Owner onboarding API | `server/routes/onboarding.ts` |
| Specialist API | `server/routes/impl.ts` |
| Organisation creation service | `server/services/organisation.ts` |
| Specialist page | `web/src/pages/ImplementationPage.tsx` |
| Owner tracker page | `web/src/pages/OnboardingTrackerPage.tsx` |
| Setup choice + request form | `web/src/pages/OnboardingPage.tsx` |

## 9. Known limitations

- Specialists are created through seed for the demo. A production admin screen to create specialist accounts is not part of this upgrade; create the user and assign `role_implementation_specialist` on the `karobix-platform` tenant.
- Only in-app notification rows are created; no email or SMS is sent.
- One active assignment per request. A specialist cannot hand over directly to another specialist; the owner or specialist releases the request first.
- Sessions expire by server checks, not by a background timer. The display refreshes when the page loads.

## 10. Test results

Tests 16–19 in `server/tests/upgrade.test.ts` verify: blocked access before authorisation, owner-only authorisation with expiry, session visibility to the owner, organisation creation under the owner, revoke, re-authorisation with data flags, no ordinary tenant permissions, no password material in responses, task/comment/history flow, checklist gating, approval, feedback, launch and post-launch lockout. All 20 upgrade tests and all 15 existing acceptance tests pass.
