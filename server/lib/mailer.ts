import { connect as netConnect, type Socket } from "node:net";
import { connect as tlsConnect, type TLSSocket } from "node:tls";

/**
 * Small dependency-free SMTP client for transactional invitation email.
 *
 * Configuration (server-side env only, never VITE_*):
 *   SMTP_HOST, SMTP_PORT (default 465), SMTP_SECURE ("true" for implicit TLS, "false" for
 *   STARTTLS/plain), SMTP_USER, SMTP_PASS, MAIL_FROM (default "KAROBIX <hello@karobix.in>").
 *
 * When SMTP is not configured, senders return { sent:false, configured:false } instead of
 * pretending that a message was accepted. Credentials and raw server replies are never logged.
 */
export interface MailConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface MailResult {
  sent: boolean;
  configured: boolean;
  error?: string;
}

export function readMailConfig(env: Record<string, string | undefined> = process.env): MailConfig | null {
  const host = (env.SMTP_HOST ?? "").trim();
  const from = (env.MAIL_FROM ?? "KAROBIX <hello@karobix.in>").trim();
  if (!host) return null;
  const portRaw = Number((env.SMTP_PORT ?? "465").trim());
  const port = Number.isFinite(portRaw) && portRaw > 0 && portRaw < 65536 ? Math.trunc(portRaw) : 465;
  const secureRaw = (env.SMTP_SECURE ?? (port === 465 ? "true" : "false")).trim().toLowerCase();
  const secure = secureRaw === "true" || secureRaw === "1";
  return { host, port, secure, user: (env.SMTP_USER ?? "").trim(), pass: env.SMTP_PASS ?? "", from };
}

export function mailConfigured(env: Record<string, string | undefined> = process.env): boolean {
  const cfg = readMailConfig(env);
  if (!cfg) return false;
  // Remote relays normally need authentication. Local test relays may run without it.
  const local = ["127.0.0.1", "localhost", "::1"].includes(cfg.host.toLowerCase());
  return local || (!!cfg.user && !!cfg.pass);
}

function addressOf(from: string): string {
  const match = /<([^>]+)>/.exec(from);
  return (match ? match[1] : from).trim();
}

function sanitizeError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/(pass(?:word)?|auth)[^\s]*/gi, "$1=[redacted]").slice(0, 200);
}

class SmtpReplyReader {
  private buffer = "";
  private waiters: Array<() => void> = [];
  private failure: Error | null = null;

  attach(socket: Socket | TLSSocket) {
    socket.on("data", (chunk: Buffer) => {
      this.buffer += chunk.toString("utf8");
      this.wake();
    });
    socket.on("error", (err: Error) => {
      this.failure = err;
      this.wake();
    });
    socket.on("close", () => {
      if (!this.failure) this.failure = new Error("SMTP connection closed");
      this.wake();
    });
  }

  private wake() {
    const list = this.waiters.splice(0);
    for (const w of list) w();
  }

  async reply(timeoutMs = 15_000): Promise<{ code: number; text: string }> {
    const deadline = Date.now() + timeoutMs;
    while (true) {
      const lines = this.buffer.split("\r\n");
      // Multi-line replies: "250-..." continues until "250 ...".
      let complete = false;
      const collected: string[] = [];
      let code = 0;
      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i];
        const match = /^(\d{3})([ -])(.*)$/.exec(line);
        if (!match) {
          collected.push(line);
          continue;
        }
        collected.push(match[3]);
        code = Number(match[1]);
        if (match[2] === " ") {
          complete = true;
          this.buffer = lines.slice(i + 1).join("\r\n");
          break;
        }
      }
      if (complete) return { code, text: collected.join(" ") };
      if (this.failure) throw this.failure;
      if (Date.now() > deadline) throw new Error("SMTP reply timeout");
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 250);
      });
    }
  }
}

function encodeHeader(value: string): string {
  // Plain ASCII subjects/addresses stay readable; non-ASCII is RFC 2047 base64 encoded.
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function dotStuff(body: string): string {
  return body.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendMail(message: MailMessage, env: Record<string, string | undefined> = process.env): Promise<MailResult> {
  const cfg = readMailConfig(env);
  if (!cfg) return { sent: false, configured: false, error: "Email delivery is not configured on this server." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.to) || /[\r\n]/.test(message.to)) {
    return { sent: false, configured: true, error: "Invalid recipient email address." };
  }
  if (/[\r\n]/.test(message.subject)) return { sent: false, configured: true, error: "Invalid subject." };

  let socket: Socket | TLSSocket | null = null;
  const reader = new SmtpReplyReader();
  const write = (line: string) => {
    socket!.write(line + "\r\n");
  };
  const expect = async (codes: number[], step: string) => {
    const res = await reader.reply();
    if (!codes.includes(res.code)) throw new Error(`SMTP ${step} rejected (${res.code})`);
    return res;
  };

  try {
    socket = cfg.secure
      ? await new Promise<TLSSocket>((resolve, reject) => {
          const s = tlsConnect({ host: cfg.host, port: cfg.port, servername: cfg.host }, () => resolve(s));
          s.setTimeout(20_000, () => reject(new Error("SMTP connection timeout")));
          s.once("error", reject);
        })
      : await new Promise<Socket>((resolve, reject) => {
          const s = netConnect({ host: cfg.host, port: cfg.port }, () => resolve(s));
          s.setTimeout(20_000, () => reject(new Error("SMTP connection timeout")));
          s.once("error", reject);
        });
    socket.setTimeout(0);
    reader.attach(socket);
    await expect([220], "greeting");
    const ehloHost = "karobix.local";
    write(`EHLO ${ehloHost}`);
    let ehlo = await expect([250], "EHLO");

    if (!cfg.secure && /STARTTLS/i.test(ehlo.text)) {
      write("STARTTLS");
      await expect([220], "STARTTLS");
      const plain = socket;
      socket = await new Promise<TLSSocket>((resolve, reject) => {
        const s = tlsConnect({ socket: plain, servername: cfg.host }, () => resolve(s));
        s.once("error", reject);
      });
      reader.attach(socket);
      write(`EHLO ${ehloHost}`);
      ehlo = await expect([250], "EHLO after STARTTLS");
    }

    if (cfg.user && cfg.pass) {
      if (!/AUTH/i.test(ehlo.text)) throw new Error("SMTP server does not advertise AUTH");
      write("AUTH LOGIN");
      await expect([334], "AUTH LOGIN");
      write(Buffer.from(cfg.user, "utf8").toString("base64"));
      await expect([334], "AUTH username");
      write(Buffer.from(cfg.pass, "utf8").toString("base64"));
      await expect([235], "AUTH password");
    }

    write(`MAIL FROM:<${addressOf(cfg.from)}>`);
    await expect([250], "MAIL FROM");
    write(`RCPT TO:<${message.to}>`);
    await expect([250, 251], "RCPT TO");
    write("DATA");
    await expect([354], "DATA");

    const boundary = `karobix-${Date.now().toString(36)}`;
    const headers = [
      `From: ${cfg.from}`,
      `To: <${message.to}>`,
      `Subject: ${encodeHeader(message.subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${boundary}@karobix.in>`,
      "MIME-Version: 1.0",
    ];
    let body: string;
    if (message.html) {
      headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
      body = [
        `--${boundary}`,
        "Content-Type: text/plain; charset=utf-8",
        "Content-Transfer-Encoding: 8bit",
        "",
        message.text,
        `--${boundary}`,
        "Content-Type: text/html; charset=utf-8",
        "Content-Transfer-Encoding: 8bit",
        "",
        message.html,
        `--${boundary}--`,
        "",
      ].join("\r\n");
    } else {
      headers.push("Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: 8bit");
      body = message.text;
    }
    socket.write(dotStuff(headers.join("\r\n") + "\r\n\r\n" + body) + "\r\n.\r\n");
    await expect([250], "message");
    write("QUIT");
    try {
      await reader.reply(2000);
    } catch {}
    return { sent: true, configured: true };
  } catch (err) {
    return { sent: false, configured: true, error: sanitizeError(err) };
  } finally {
    try {
      socket?.destroy();
    } catch {}
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] as string));
}

export interface InvitationEmailInput {
  to: string;
  recipientName: string;
  organisationName: string;
  roleLabel?: string;
  inviteUrl: string;
  expiresAt: string;
  isOwner?: boolean;
}

export async function sendInvitationEmail(input: InvitationEmailInput, env: Record<string, string | undefined> = process.env): Promise<MailResult> {
  const subject = input.isOwner
    ? `Activate your ${input.organisationName} workspace on KAROBIX`
    : `${input.recipientName}, you are invited to join ${input.organisationName} on KAROBIX`;
  const expiry = String(input.expiresAt).slice(0, 16).replace("T", " ") + " UTC";
  const text = [
    `Hello ${input.recipientName},`,
    "",
    input.isOwner
      ? `KAROBIX has created the workspace for ${input.organisationName}. Set your password to activate your owner account.`
      : `${input.organisationName} has invited you to join as ${input.roleLabel ?? "staff"}. Set your password to create your login.`,
    "",
    `Open this secure, single-use link: ${input.inviteUrl}`,
    "",
    `The link expires on ${expiry}. If it expires, ask KAROBIX (hello@karobix.in) for a new invitation.`,
    "",
    "If you were not expecting this invitation, you can ignore this email.",
    "",
    "KAROBIX · hello@karobix.in · +91 6305863738",
  ].join("\n");
  const html = [
    `<p>Hello ${escapeHtml(input.recipientName)},</p>`,
    `<p>${escapeHtml(input.isOwner ? `KAROBIX has created the workspace for ${input.organisationName}. Set your password to activate your owner account.` : `${input.organisationName} has invited you to join as ${input.roleLabel ?? "staff"}. Set your password to create your login.`)}</p>`,
    `<p><a href="${escapeHtml(input.inviteUrl)}">Open your secure invitation</a></p>`,
    `<p>The link is single-use and expires on ${escapeHtml(expiry)}. If it expires, ask KAROBIX (hello@karobix.in) for a new invitation.</p>`,
    `<p>If you were not expecting this invitation, you can ignore this email.</p>`,
    `<p>KAROBIX · hello@karobix.in · +91 6305863738</p>`,
  ].join("");
  return await sendMail({ to: input.to, subject, text, html }, env);
}

export interface PasswordResetEmailInput {
  to: string;
  recipientName: string;
  resetUrl: string;
  expiresAt: string;
}

export async function sendPasswordResetEmail(input: PasswordResetEmailInput, env: Record<string, string | undefined> = process.env): Promise<MailResult> {
  const subject = "Reset your KAROBIX password";
  const expiry = String(input.expiresAt).slice(0, 16).replace("T", " ") + " UTC";
  const text = [
    `Hello ${input.recipientName},`,
    "",
    "We received a request to reset the password for your KAROBIX account.",
    "",
    `Open this secure, single-use link to choose a new password: ${input.resetUrl}`,
    "",
    `The link expires on ${expiry}. Using it signs out all existing sessions for your account.`,
    "",
    "If you did not request this, you can ignore this email. Your password will not change.",
    "",
    "KAROBIX · hello@karobix.in · +91 6305863738",
  ].join("\n");
  const html = [
    `<p>Hello ${escapeHtml(input.recipientName)},</p>`,
    "<p>We received a request to reset the password for your KAROBIX account.</p>",
    `<p><a href="${escapeHtml(input.resetUrl)}">Choose a new password</a></p>`,
    `<p>The link is single-use and expires on ${escapeHtml(expiry)}. Using it signs out all existing sessions for your account.</p>`,
    "<p>If you did not request this, you can ignore this email. Your password will not change.</p>",
    "<p>KAROBIX · hello@karobix.in · +91 6305863738</p>",
  ].join("");
  return await sendMail({ to: input.to, subject, text, html }, env);
}
