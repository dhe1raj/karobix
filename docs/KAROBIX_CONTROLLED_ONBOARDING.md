# KAROBIX — Controlled Restaurant Onboarding

KAROBIX does not offer public restaurant sign-up. KAROBIX staff create each restaurant
workspace and invite its owner. This keeps onboarding controlled, secure and personal.

## Journey

1. The restaurant contacts KAROBIX (`hello@karobix.in` / `+91 6305863738`).
2. A platform administrator signs in and opens **Platform → Provisioning**.
3. **Provision restaurant** records:
   - owner name and email,
   - restaurant name, address and GSTIN,
   - first branch, invoice prefix, default GST rate and plan,
   - service modes: **Table service** and/or **Counter / walk-up**,
   - optional service charge,
   - optional **initial menu** (CSV lines `Category, Name, Price, Tax %, Veg`, up to 200 items).
4. KAROBIX creates the isolated workspace (status: onboarding) and a single-use owner
   invitation. The token is stored only as a SHA-256 hash and expires after 72 hours by default.
   When initial menu lines are supplied, categories, products, station mappings and price
   history are created in the same transaction as the workspace.
5. If SMTP is configured, the invitation email is sent from `MAIL_FROM`. The platform screen
   reports whether the mail server accepted the message. If SMTP is not configured, the screen
   says so and shows the secure link to share privately. KAROBIX never claims delivery when
   none happened.
6. The owner opens `/invite/<token>`, sets a password and activates the workspace as **Owner**.
7. The owner reviews the seeded menu, then configures tables, staff and settings (and can add
   more menu items or use Smart Import). Staff invitations use the same
   secure-link mechanism with the role chosen by the owner or manager. Users can recover a
   forgotten password from `/forgot-password`; reset links use the same SMTP configuration,
   expire (default 30 minutes), are single-use and revoke existing sessions.
8. KAROBIX tracks the invitation (pending, accepted, expired, revoked), adds branches, changes
   service modes, suspends or reactivates the workspace, and marks onboarding complete.
   Suspending cuts live sessions immediately and blocks login until reactivation.

## Platform administrator actions

| Action | API | Audit event |
| --- | --- | --- |
| List restaurants and invitation state | `GET /api/platform/tenants` | — |
| Provision restaurant and invite owner | `POST /api/platform/tenants` | `ORGANISATION_PROVISIONED` |
| Resend or send owner invitation | `POST /api/platform/tenants/:id/invitations/resend` | `OWNER_INVITATION_RESENT` |
| Revoke owner invitation | `POST /api/platform/tenants/:id/invitations/revoke` | `OWNER_INVITATION_REVOKED` |
| Suspend / reactivate / reopen onboarding | `POST /api/platform/tenants/:id/status` | `TENANT_SUSPENDED` / `TENANT_ACTIVATED` |
| Mark onboarding complete | `POST /api/platform/tenants/:id/complete-onboarding` | `ONBOARDING_MARKED_COMPLETE` |
| Add a branch | `POST /api/platform/tenants/:id/branches` | `BRANCH_CREATED_BY_PLATFORM` |
| Change service modes | `PATCH /api/platform/tenants/:id/settings` | `TENANT_SETTINGS_UPDATED_BY_PLATFORM` |
| Runtime identity report | `GET /api/platform/diagnostics` | `PLATFORM_DIAGNOSTICS_VIEWED` |
| Send a delivery test email | `POST /api/platform/test-email` | `PLATFORM_TEST_EMAIL_SENT` / `PLATFORM_TEST_EMAIL_NOT_SENT` |

All routes require a signed-in platform administrator and are disabled on the public demo.
Platform administrators have no restaurant role and cannot open a restaurant's operational pages.

## Service modes

- **Table service** — waiter/table ordering. Table orders are rejected when this mode is off.
- **Counter / walk-up** — walk-up and takeaway orders without a table. Orders without a table are
  rejected when this mode is off.
- Both modes on = mixed service (the default for existing restaurants).
- **Guest QR self-ordering is not implemented.** It is not shown as an option and the API rejects
  `QR` in service modes.

A dedicated cashier is optional. Billing is permission-based: the owner, manager or an invited
cashier can generate bills and record payments.

## Email configuration (server-side only)

```
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=hello@karobix.in
SMTP_PASS=<mailbox password — never commit or log>
MAIL_FROM=KAROBIX <hello@karobix.in>
INVITATION_TTL_HOURS=72
PASSWORD_RESET_TTL_MINUTES=30
```

When these values are absent, the platform and employee screens show “Email delivery is not
configured” and provide the secure link for manual sharing. Actual live delivery must be
tested after the mailbox credentials are set.

For the exact Hostinger steps, environment variables, restart and verification flow, read
[`KAROBIX_EMAIL_DELIVERY_SETUP.md`](./KAROBIX_EMAIL_DELIVERY_SETUP.md). Platform administrators
can send one labelled test message from **Platform → Provisioning → Test email**. The action is
platform-only, limited to 5 sends per 10 minutes per administrator, audited, and reports the
real configured/sent state without claiming inbox delivery.

## Security properties

- Public `/api/auth/register` and `/api/onboarding` return `403 SIGNUP_DISABLED`.
- Owner and staff invitations are random 256-bit tokens, stored hashed, single-use, short-lived,
  revoked on resend, and rejected when expired, used, revoked, or when the tenant is suspended.
- Every invitation lookup and acceptance returns generic messages for invalid tokens.
- Suspended tenants: sessions are revoked, protected APIs return `401/403`, and login returns
  `403 TENANT_SUSPENDED`.
- Runtime diagnostics never return credentials, connection strings, tokens or keys.

## Limitations

- Live SMTP delivery is not yet verified on production until Hostinger mailbox credentials are
  set in server environment variables. The mailer was tested against a local SMTP test server.
- Platform administrators can enter an optional initial menu (CSV lines, up to 200 items) during
  provisioning; menu changes after handover are done by the owner (Menu page, Smart Import) or
  by the KAROBIX implementation team with owner authorisation. Platform administrators do not
  browse tenant orders, bills or other operational data.
- Guest QR ordering and live payment-gateway settlement are not implemented and are not offered.
