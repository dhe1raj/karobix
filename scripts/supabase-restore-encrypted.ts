/**
 * KAROBIX encrypted backup verification and isolated restore drill.
 *
 * Usage:
 *   KAROBIX_BACKUP_PASSPHRASE="<secret>" bun run scripts/supabase-restore-encrypted.ts <archive.tar.gz.enc>
 *
 * Steps:
 *  1. Verify the archive SHA-256 sidecar (if present).
 *  2. Decrypt the encrypted archive to a temp folder and extract the backup tree there.
 *  3. Run scripts/supabase-restore-drill.ts against the extracted copy (PGlite + isolated temp Storage).
 *  4. Copy the restore-drill report next to the encrypted archive and remove all temp files.
 * Never connects to or modifies any live Supabase project. Does not print the passphrase.
 */
import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { decryptFile } from "./supabase-backup-encrypt";

function sha256File(path: string): Promise<string> {
  return new Promise((res, rej) => {
    const h = createHash("sha256");
    createReadStream(path)
      .on("data", (d) => h.update(d))
      .on("end", () => res(h.digest("hex")))
      .on("error", rej);
  });
}

async function main() {
  const arg = process.argv[2];
  if (!arg) throw new Error("Usage: bun run scripts/supabase-restore-encrypted.ts <archive.tar.gz.enc>");
  const root = process.cwd();
  const archivePath = resolve(root, arg);
  if (!existsSync(archivePath)) throw new Error(`Archive not found: ${arg}`);
  const pass = (process.env.KAROBIX_BACKUP_PASSPHRASE ?? "").trim();
  if (pass.length < 16) throw new Error("KAROBIX_BACKUP_PASSPHRASE is missing or too short.");
  const name = basename(archivePath);
  const sidecar = `${archivePath}.sha256`;
  let expected = "";
  if (existsSync(sidecar)) expected = readFileSync(sidecar, "utf8").trim().split(/\s+/)[0] || "";
  const actual = await sha256File(archivePath);
  if (expected && expected !== actual) throw new Error("Encrypted archive SHA-256 does not match its sidecar.");
  console.log(`Encrypted archive checksum: ${expected ? "OK" : "no sidecar"} (${statSync(archivePath).size} bytes)`);

  const tempDir = mkdtempSync(join(tmpdir(), "karobix-backup-restore-"));
  try {
    const tarPath = join(tempDir, "backup.tar.gz");
    await decryptFile(archivePath, tarPath, pass);
    const extractDir = join(tempDir, "extracted");
    mkdirSync(extractDir, { recursive: true });
    const x = Bun.spawnSync(["tar", "-xzf", "backup.tar.gz", "-C", "extracted"], { cwd: tempDir, stdout: "ignore", stderr: "pipe" });
    if (x.exitCode !== 0) throw new Error(`tar extract failed (${x.exitCode}): ${(x.stderr?.toString() || "").slice(0, 400)}`);
    if (!existsSync(join(extractDir, "manifest.json")) || !existsSync(join(extractDir, "SHA256SUMS.txt"))) {
      throw new Error("Decrypted archive does not contain a valid KAROBIX backup (manifest.json / SHA256SUMS.txt missing).");
    }
    const run = Bun.spawnSync(["bun", "run", "scripts/supabase-restore-drill.ts", extractDir], { cwd: root, stdout: "pipe", stderr: "pipe" });
    const out = run.stdout?.toString() || "";
    const err = run.stderr?.toString() || "";
    const summaryLine = out.split(/\r?\n/).find((l) => l.startsWith("RESTORE_DRILL_SUMMARY ")) || "";
    const reportSrc = join(extractDir, "restore-drill-report.json");
    if (!existsSync(reportSrc)) throw new Error(`Restore drill did not produce a report (exit ${run.exitCode}). ${err.slice(0, 300)}`);
    const report = JSON.parse(readFileSync(reportSrc, "utf8"));
    const allChecks = Object.values(report.checks || {});
    const passed = run.exitCode === 0 && report.passed === true && allChecks.length > 0 && allChecks.every(Boolean);
    const reportDest = join(dirname(archivePath), `${name.replace(/\.enc$/, "")}.restore-drill-report.json`);
    copyFileSync(reportSrc, reportDest);
    const verify = {
      verifiedAt: new Date().toISOString(),
      archive: relative(root, archivePath).replace(/\\/g, "/"),
      archiveSha256: actual,
      sidecarChecked: !!expected,
      decryption: "passed",
      restoreDrillPassed: passed,
      restoreDrillExitCode: run.exitCode,
      checks: report.checks,
      restoredRows: report.rowsInserted,
      restoredStorageObjects: report.storageRestore?.restoredObjects,
      schemaDifferences: report.schema?.differences,
      reportPath: relative(root, reportDest).replace(/\\/g, "/"),
      target: report.target,
      note: "Restore was performed in temporary PGlite + isolated local temp storage; no live Supabase project was touched.",
    };
    writeFileSync(join(dirname(archivePath), `${name.replace(/\.enc$/, "")}.restore-verification.json`), JSON.stringify(verify, null, 2) + "\n", { mode: 0o600 });
    console.log("ENCRYPTED_RESTORE_SUMMARY " + JSON.stringify({
      ok: passed,
      archive: verify.archive,
      archiveSha256: actual,
      restoreDrillPassed: passed,
      rowsRestored: report.rowsInserted,
      storageObjects: report.storageRestore?.restoredObjects,
      checks: report.checks,
      report: verify.reportPath,
    }, null, 2));
    if (!passed) {
      if (summaryLine) console.log(summaryLine);
      if (err) console.error(err.slice(0, 800));
      process.exitCode = 2;
    }
  } finally {
    try { rmSync(tempDir, { recursive: true, force: true }); } catch {}
  }
}

try {
  await main();
} catch (e) {
  const msg = (e instanceof Error ? e.message : String(e)).replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]");
  console.error("ENCRYPTED_RESTORE_FAILED: " + msg);
  process.exitCode = 1;
}
