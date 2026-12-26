# KAROBIX — Email Delivery Setup (Hostinger mailbox)

KAROBIX sends owner invitations, staff invitations, password-reset links and platform test emails
through the existing Hostinger mailbox `hello@karobix.in` using SMTP. No other email provider
is needed.

The server reads these values from environment variables. Never commit `SMTP_PASS`, never put
it in a `VITE_*` variable, and never paste it into tickets, chat or videos.

## 1. Get the mailbox password (hPanel)

1. Sign in to Hostinger hPanel and open **Emails** (`https://hpanel.hostinger.com/emails`).
2. Find the email plan for `karobix.in` and click **Manage**.
3. Open **Mailboxes** and check that `hello@karobix.in` exists.
   - If it exists: reset its password if you do not know it. If two-factor authentication is
     on, create an **app password** instead and use that as `SMTP_PASS`.
   - If it does not exist: click **Add mailboxes**, enter `hello`, choose **Myself**, set a
     password and click **Create**.
4. To confirm the server details, open **Connect Apps & Devices** for the domain:

   | Setting | Value |
   | --- | --- |
   | SMTP host | `smtp.hostinger.com` |
   | Port / security | `465` with SSL/TLS (`SMTP_SECURE=true`) |
   | Fallback | `587` with STARTTLS (`SMTP_SECURE=false`) |
   | Username | `hello@karobix.in` (the full email address) |
   | Password | The mailbox password or app password |

Do not change MX, SPF, DKIM or other DNS records to set this up. The mailbox already exists
with KAROBIX DNS.

## 2. Add environment variables to the `app.karobix.in` app

Use the Hostinger Node.js app for **app.karobix.in** only. The public demo does not run platform
administration and must not send invitation emails.

1. Open hPanel → **Websites** → `app.karobix.in` → **Manage**.
2. Open **Environment variables** in the left sidebar.
3. Add or update these keys (or paste the lines with **Paste** / **Import .env**):

   ```
   SMTP_HOST=smtp.hostinger.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=hello@karobix.in
   SMTP_PASS=<the mailbox password or app password>
   MAIL_FROM=KAROBIX <hello@karobix.in>
   INVITATION_TTL_HOURS=72
   PASSWORD_RESET_TTL_MINUTES=30
   ```

4. Save and wait for the confirmation message.
5. Restart the app: click the **three-dot menu (⋮) next to Redeploy** and choose **Restart**
   (or click the **Running** badge and choose **Restart**). Server-side variables apply only
   after a restart.
6. If `smtp.hostinger.com:465` cannot connect from the host, change to the fallback:
   `SMTP_PORT=587` and `SMTP_SECURE=false`, save and restart again.

## 3. Verify real delivery from platform admin

1. Open `https://app.karobix.in/login` and sign in as a platform administrator.
2. Open **Platform → Provisioning**.
3. Check the badge above the restaurant list reads **Email delivery configured**. If it still
   reads **Email delivery not configured**, the variables were not saved or the app was not
   restarted.
4. In the **Runtime identity** panel, **Mail delivery** must read **Configured**.
5. Click **Test email**, enter a mailbox you control and click **Send test email**.
6. Read the result honestly:
   - **The mail server accepted the test email for delivery to …** means SMTP accepted the
     message. Server acceptance does not guarantee inbox delivery. Check the inbox and spam
     folder for the message titled **KAROBIX email delivery test**.
   - **Email delivery is not configured on this server** means the SMTP variables are missing.
   - **The test email was not sent: …** shows the sanitized SMTP error, for example a rejected
     password or a connection timeout. No raw credentials or full server replies are returned.
7. Each test is limited to 5 sends per 10 minutes for each platform administrator and is
   written to the platform audit trail as `PLATFORM_TEST_EMAIL_SENT` or
   `PLATFORM_TEST_EMAIL_NOT_SENT`.
8. After the test email arrives, provision a test restaurant (or resend an owner invitation)
   to a controlled mailbox and confirm that the invitation email arrives, the link opens
   `/invite/<token>`, and the owner can activate the account.
9. Open `/forgot-password`, enter the same controlled mailbox and confirm that the reset email
   arrives with a link to `/reset-password/<token>`. After a password reset, old sessions are
   revoked and the link cannot be used again. `PASSWORD_RESET_TTL_MINUTES` is optional
   (default 30, range 10-120).

## 4. What not to do

- Do not place `SMTP_*` variables on the demo app.
- Do not use a `VITE_` prefix for any SMTP key.
- Do not fake the test result or mark an invitation as sent when SMTP returned an error.
- Do not commit the mailbox password. Rotate it in hPanel, update `SMTP_PASS`, restart.

## 5. Local checks (no real email)

`bun test server/tests/provisioning.test.ts` starts a local fake SMTP server and verifies
invitation delivery, password-reset delivery (single use, expiry, resend revocation, session
revocation), the platform test-email action, rate limiting and the honest "not configured"
state without sending real email.
