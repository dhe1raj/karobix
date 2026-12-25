# KAROBIX White-Glove Onboarding Playbook

This playbook explains how a customer asks KAROBIX to set up their business, how the owner stays in control, and how progress and launch are tracked.

Related guides: [KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md](KAROBIX_IMPLEMENTATION_TEAM_MANUAL.md) · [KAROBIX_OCR_GUIDE.md](KAROBIX_OCR_GUIDE.md) · [KAROBIX_DOCUMENT_SECURITY.md](KAROBIX_DOCUMENT_SECURITY.md) · [KAROBIX_USER_MANUAL.md](KAROBIX_USER_MANUAL.md)

## 1. Two setup paths on `/onboarding`

After sign-up, a new owner sees two choices:

1. **Set up myself** — the existing three-step wizard (business profile → location and tax → first branch). It creates the organisation immediately with the owner as owner.
2. **Let KAROBIX set up everything for me** — sends a white-glove request. The organisation is **not** created yet. A KAROBIX Implementation Specialist claims the request, the owner authorises time-limited access, and the specialist creates the workspace under the owner's account.

A signed-in owner can always open `/onboarding-tracker` (also in the sidebar under **Setup & help → Onboarding tracker**).

## 2. Roles and ownership

- `implementation_specialist` is a dedicated platform role ("KAROBIX Implementation Specialist", scope `platform`). It has only `implementation.access` and `help.view`.
- The specialist works on a **separate platform tenant** (`karobix-platform`) and has no business permissions in any customer workspace.
- Customer ownership never changes. When the specialist creates the organisation, it is created **for the owner's user account** with the `owner` role. The owner's existing session is linked to the new workspace.
- Demo account (when `DEMO_MODE=true`): `specialist@demo.onepos.app` / `Demo@1234` (Meera Krishnan).

## 3. Owner journey

1. **Request.** On `/onboarding` choose "Let KAROBIX set up everything for me" and submit business name, contact, city, category, best time to call and notes. This creates `onboarding_requests` (`status = REQUESTED`), 22 tasks across 10 phases, and the 18-item launch checklist.
2. **Specialist assigned.** A specialist claims the request. The assignment starts as `PENDING_OWNER_AUTHORISATION`. The owner sees the specialist's name and email in the tracker.
3. **Authorise access.** The owner chooses:
   - **days** (1–30, default 7);
   - **financial data** allowed or hidden;
   - **employee data** allowed or hidden.
   Nothing is accessible before this step.
4. **Track.** The owner sees every active and past specialist session (start, end, IP), all 22 tasks by phase, comments, approvals, checklist progress and shared documents.
5. **Revoke or renew.** The owner can revoke access at any time with an optional reason. Active sessions end immediately. The owner can authorise again later with a new duration and scope.
6. **Ready for launch.** When all 18 checklist items are done, the request can move to `READY_FOR_LAUNCH`.
7. **Feedback and go-live.** The owner submits a 1–5 rating and comment, then chooses **Go live now**. The request becomes `LAUNCHED`, the assignment becomes `COMPLETED`, and all sessions end.

## 4. Request statuses

`REQUESTED` → `ASSIGNED` → `IN_PROGRESS` → `READY_FOR_LAUNCH` → `LAUNCHED` (or `CANCELLED` from the owner).

`READY_FOR_LAUNCH` is allowed only when all 18 checklist items are done. The server checks this in both the owner and specialist endpoints and returns `409 CHECKLIST_INCOMPLETE` with the list of missing items.

## 5. Assignment statuses

`PENDING_OWNER_AUTHORISATION` → `ACTIVE` → (`EXPIRED` | `REVOKED` | `COMPLETED`). A revoked or expired assignment can be authorised again by the owner while it is not `COMPLETED`.

## 6. Task workflow (10 phases, 22 tasks)

| Phase | Title | Tasks |
| --- | --- | --- |
| 1 | Discover | Kick-off call and goals; Collect menu, staff and stock files (owner task) |
| 2 | Organisation | Create organisation and first branch; Confirm profile and invoice prefix |
| 3 | Tax & billing | Confirm GST rates and tax components; Review payment methods and service charge |
| 4 | Menu | Import and verify menu; Map kitchen stations |
| 5 | Inventory | Create suppliers; Import opening stock; Review recipes |
| 6 | People | Import employees; Send staff invitations and verify roles |
| 7 | Floor & devices | Create dining areas and tables; Register POS and KDS devices |
| 8 | Payments | Configure payment methods and test modes; Confirm opening cash float (owner task) |
| 9 | Data review | Review import drafts and approvals; Verify opening balances |
| 10 | Launch | Complete the 18-point launch checklist; Owner and manager training (owner task); Go live and handover |

Statuses: `NOT_STARTED`, `IN_PROGRESS`, `WAITING_FOR_OWNER`, `WAITING_FOR_SUPPORT`, `NEEDS_REVIEW`, `COMPLETED`, `BLOCKED`.

- The **specialist** updates all tasks (status + optional note) during an active session.
- The **owner** can update only tasks marked **Owner task** and can comment on any task.
- Both sides can comment on any task.
- Every status change appends a row to `onboarding_task_history` with actor, role, from-status, to-status and note.

## 7. Launch checklist (18 items)

1. Business profile verified
2. First branch address and hours confirmed
3. GSTIN and tax rates confirmed
4. Invoice prefix and numbering confirmed
5. Menu categories created
6. Menu items and prices reviewed
7. Kitchen stations mapped
8. Dining areas and tables created
9. POS and kitchen devices registered
10. Payment methods configured
11. Suppliers added
12. Opening stock entered
13. Recipes linked for key items
14. Employee list imported
15. Staff roles assigned and invitations sent
16. Owner and manager training completed
17. Test bill generated and paid
18. Handover complete and specialist access revoked

The specialist toggles items only during an active session. Marking an item done requires an evidence note (3–300 characters) saying what was checked and where; the server rejects `done=true` without evidence with `400 EVIDENCE_REQUIRED`. The owner sees completion, who marked it, when, and the evidence note. `READY_FOR_LAUNCH` is also refused if any checked item has no evidence.

## 8. Approvals

The specialist can request an approval (`kind`: scope change, price change, data change, go live, other; title; description). The owner approves or rejects with an optional note from the tracker. Pending and decided approvals are stored in `onboarding_approvals`.

## 9. Shared documents

- After the organisation exists, the owner can upload files to the request (`POST /api/onboarding-requests/:id/documents`).
- The specialist can upload during an active session (`POST /api/impl/assignments/:id/documents`).
- Files go to the customer's Document Centre (`category = onboarding`) with SHA-256 duplicate detection and access logging. Links are listed in `onboarding_documents` and shown in the tracker.

## 10. API reference (owner)

| Method and path | Purpose |
| --- | --- |
| `POST /api/onboarding-requests` | Create a white-glove request (signed-in owner; one open request per user) |
| `GET /api/onboarding-requests/mine` | Latest request with assignment, sessions, tasks, checklist, comments, approvals, documents, feedback, progress |
| `GET /api/onboarding-requests/:id` | Same detail for a specific own request |
| `POST /api/onboarding-requests/:id/authorise` | `{ days, financialAccess, employeeAccess }` — explicit, time-limited, scoped access |
| `POST /api/onboarding-requests/:id/revoke` | `{ reason }` — end access and active sessions |
| `PATCH /api/onboarding-tasks/:id` | Owner task status `{ status, note }` — owner tasks only |
| `POST /api/onboarding-tasks/:id/comment` | `{ body }` |
| `POST /api/onboarding-approvals/:id/decide` | `{ decision: APPROVED \| REJECTED, note }` |
| `POST /api/onboarding-requests/:id/documents` | Multipart file upload (needs an organisation) |
| `POST /api/onboarding-requests/:id/ready-for-launch` | Gated by all 18 checklist items |
| `POST /api/onboarding-requests/:id/feedback` | `{ rating: 1..5, comment }` |
| `POST /api/onboarding-requests/:id/launch` | Requires `READY_FOR_LAUNCH` |
| `POST /api/onboarding-requests/:id/cancel` | Cancel an open request and close specialist access |

## 11. Database tables (migration 001)

`onboarding_requests`, `onboarding_assignments`, `onboarding_tasks`, `onboarding_task_history`, `onboarding_task_comments`, `onboarding_documents`, `onboarding_approvals`, `onboarding_sessions`, `onboarding_feedback`, `onboarding_checklist`.

## 12. Known limitations

- Notifications appear in-app only. Email and WhatsApp alerts are not sent yet; invitation links and status changes must be shared by the owner or specialist.
- One specialist per request at a time. Re-assignment happens after the owner revokes or the specialist releases the request.
- Expired access is enforced by server checks on every request and is also reflected in the tracker. A background scheduler is not used.
- Owner-required task status is limited to the owner; the owner cannot complete specialist tasks.
- An owner who already has an organisation can request white-glove help, but the specialist cannot create a second organisation for them (`TENANT_EXISTS`); the existing workspace is linked by the request's `tenant_id`.

## 13. Test results

Acceptance tests 16–19 in `server/tests/upgrade.test.ts` cover the request, claim, blocked access before authorisation, time-limited authorisation, visible sessions, organisation creation, revoke and re-authorise, data flags, permissions, task workflow, comments, history, 18-item gating, approvals, feedback and launch. All pass (20/20 in the upgrade suite).
