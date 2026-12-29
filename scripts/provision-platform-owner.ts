/**
 * Provision (or re-issue an activation link for) the KAROBIX Platform Owner account.
 *
 * Usage:
 *   bun run scripts/provision-platform-owner.ts                # ensure account; email link when SMTP is configured
 *   bun run scripts/provision-platform-owner.ts --new-link     # issue a fresh one-time activation link
 *   bun run scripts/provision-platform-owner.ts --print-link   # also print the link once to this terminal
 *
 * The script never sets or prints a password. The account is entered only through the
 * single-use link, where the owner chooses their own password.
 */
import { get, initSchema } from "../server/db";
import { seedBase } from "../server/seed";
import { activationTtlHours, ensurePlatformOwner, issueActivationToken, platformOwnerEmail, sendActivationEmail } from "../server/services/platform-owner";

async function main() {
  await initSchema();
  await seedBase();
  const withNewLink = process.argv.includes("--new-link");
  const printLink = process.argv.includes("--print-link");
  const email = platformOwnerEmail();
  const ensured = await ensurePlatformOwner();

  if (!ensured.userId) {
    console.error("Platform owner provisioning is skipped on the public demo instance.");
    process.exit(1);
  }

  const user = await get<any>(`SELECT id, email, name, platform_role, is_platform_admin, is_active, mfa_enabled FROM users WHERE id = ?`, ensured.userId);
  console.log(`Platform Owner account: ${user.email} (role ${user.platform_role ?? "none"}, active ${!!user.is_active})`);
  console.log(ensured.created ? "Account was created now." : "Account already existed; password was not changed.");

  if (withNewLink) {
    const token = await issueActivationToken(user.id, { ttlHours: activationTtlHours() });
    const mail = await sendActivationEmail({ userId: user.id, email: user.email, name: user.name, url: token.url, expiresAt: token.expiresAt });
    console.log(`Activation email configured: ${mail.configured}; sent: ${mail.sent}${mail.error ? `; reason: ${mail.error}` : ""}`);
    console.log(`Link expires: ${token.expiresAt}`);
    if (printLink) console.log(`One-time activation link (keep private): ${token.url}`);
    if (!mail.sent && !printLink) console.log("Re-run with --print-link to display the link once, or configure SMTP and use the Forgot password page.");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("Platform owner provisioning failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
