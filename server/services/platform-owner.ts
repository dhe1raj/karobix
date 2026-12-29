import { randomBytes } from "node:crypto";
import { get, run } from "../db";
import { logAudit } from "../lib/audit";
import { hashToken } from "../lib/auth";
import { mailConfigured, sendPasswordResetEmail, type MailResult } from "../lib/mailer";
import { publicDemoInstance } from "../lib/instance";
import { now, uid } from "../lib/util";
import { publicAppBaseUrl } from "./provisioning";

/** Initial KAROBIX Platform Owner email. Override with PLATFORM_OWNER_EMAIL. Never a password. */
export const DEFAULT_PLATFORM_OWNER_EMAIL = "dasaridheerajdheeraj@gmail.com";

export function platformOwnerEmail(env: Record<string, string | undefined> = process.env): string {
  return (env.PLATFORM_OWNER_EMAIL ?? "").trim().toLowerCase() || DEFAULT_PLATFORM_OWNER_EMAIL;
}

export function activationTtlHours(env: Record<string, string | undefined> = process.env): number {
  const raw = Number((env.PLATFORM_OWNER_ACTIVATION_TTL_HOURS ?? "24").trim());
  if (!Number.isFinite(raw)) return 24;
  return Math.min(168, Math.max(1, Math.trunc(raw)));
}

/**
 * Create a single-use activation / password setup token. Only the hash is stored.
 * The raw token is returned to the caller and must be delivered by email or shown once to an operator.
 */
export async function issueActivationToken(
  userId: string,
  opts: { ttlHours?: number; requestedIp?: string | null } = {},
): Promise<{ token: string; url: string; expiresAt: string }> {
  const ts = now();
  const ttlHours = Math.min(168, Math.max(1, Math.trunc(opts.ttlHours ?? activationTtlHours())));
  const expiresAt = new Date(Date.now() + ttlHours * 3600000).toISOString();
  const token = randomBytes(48).toString("hex");
  await run(`UPDATE password_reset_tokens SET status = 'REVOKED' WHERE user_id = ? AND status = 'PENDING'`, userId);
  await run(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, status, expires_at, requested_ip, created_at) VALUES (?,?,?,?,?,?,?)`,
    uid(), userId, hashToken(token), "PENDING", expiresAt, opts.requestedIp ?? null, ts,
  );
  return { token, url: `${publicAppBaseUrl()}/reset-password/${token}`, expiresAt };
}

export async function sendActivationEmail(input: {
  userId: string;
  email: string;
  name: string;
  url: string;
  expiresAt: string;
}): Promise<MailResult> {
  if (!mailConfigured()) return { sent: false, configured: false, error: "Email delivery is not configured" };
  return await sendPasswordResetEmail({
    to: input.email,
    recipientName: input.name,
    resetUrl: input.url,
    expiresAt: input.expiresAt,
  });
}

/**
 * Ensure the initial Platform Owner account exists with the platform_owner role.
 * - Existing account: ensure global admin flags, never touch the password.
 * - New account: create with an unguessable random password hash and email a single-use
 *   activation link (only when SMTP is configured). The plain password is never known or stored.
 * Safe to call on every startup; idempotent.
 */
export async function ensurePlatformOwner(): Promise<{
  created: boolean;
  promoted: boolean;
  email: string;
  userId: string;
  activationEmailSent: boolean;
  mailConfigured: boolean;
}> {
  const mailReady = mailConfigured();
  const email = platformOwnerEmail();
  const existing = await get<any>(`SELECT id, is_platform_admin, platform_role, is_active, name FROM users WHERE lower(email) = ?`, email);
  if (existing) {
    const needsPromotion = !existing.is_platform_admin || existing.platform_role !== "platform_owner" || !existing.is_active;
    if (needsPromotion) {
      await run(`UPDATE users SET is_platform_admin = 1, platform_role = 'platform_owner', is_active = 1 WHERE id = ?`, existing.id);
      await logAudit({
        tenantId: null, userId: null, userName: "system",
        eventType: "PLATFORM_OWNER_ACCOUNT_ENSURED", entityType: "user", entityId: existing.id,
        metadata: { email, promoted: true },
      });
    }
    return { created: false, promoted: needsPromotion, email, userId: existing.id, activationEmailSent: false, mailConfigured: mailReady };
  }

  // Public demo instances never hold the commercial platform owner account.
  if (publicDemoInstance()) {
    return { created: false, promoted: false, email, userId: "", activationEmailSent: false, mailConfigured: mailReady };
  }

  const userId = uid();
  const ts = now();
  // Random 48-byte secret. Nobody knows this password, so the account can only be entered
  // through the single-use activation link delivered to the owner's mailbox.
  const unguessable = await Bun.password.hash(randomBytes(48).toString("hex"), { algorithm: "argon2id" });
  await run(
    `INSERT INTO users (id, email, name, password_hash, is_platform_admin, platform_role, is_active, created_at) VALUES (?,?,?,?,?,?,?,?)`,
    userId, email, "Platform Owner", unguessable, 1, "platform_owner", 1, ts,
  );
  const token = await issueActivationToken(userId, { ttlHours: activationTtlHours() });
  // Automatic activation email is sent only by a production deployment. Local and test servers
  // create the account without sending mail; operators use scripts/provision-platform-owner.ts --new-link.
  const sendNow = mailReady && process.env.NODE_ENV === "production";
  let mail: MailResult = { sent: false, configured: mailReady, error: sendNow ? undefined : mailReady ? "Automatic startup email is limited to production" : "Email delivery is not configured" };
  if (sendNow) {
    mail = await sendActivationEmail({ userId, email, name: "Platform Owner", url: token.url, expiresAt: token.expiresAt });
  }
  await logAudit({
    tenantId: null, userId: null, userName: "system",
    eventType: "PLATFORM_OWNER_CREATED", entityType: "user", entityId: userId,
    metadata: {
      email, platformRole: "platform_owner",
      activationLinkIssued: true, activationEmailSent: mail.sent,
      activationEmailConfigured: mail.configured,
      reason: mail.sent ? undefined : mail.error,
    },
  });
  return { created: true, promoted: false, email, userId, activationEmailSent: mail.sent, mailConfigured: mailReady };
}
