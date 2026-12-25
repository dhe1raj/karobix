/**
 * KAROBIX zero-cost encrypted backup packager.
 *
 * Usage:
 *   KAROBIX_BACKUP_PASSPHRASE="<secret>" bun run scripts/supabase-backup-encrypt.ts <backupDir> [--out-dir backup/encrypted]
 *
 * Takes an existing plaintext logical backup directory (from scripts/supabase-backup-export.ts), creates a
 * compressed tar stream in a temp folder, encrypts it with AES-256-GCM (scrypt-derived key, 1 MiB chunks),
 * writes `<name>.tar.gz.enc`, `<name>.tar.gz.enc.sha256` and `<name>.meta.json`, verifies a full decrypt
 * round-trip, then removes its temp files. The passphrase is never printed or written to metadata.
 *
 * The passphrase must be supplied in the environment or local ignored .env as KAROBIX_BACKUP_PASSPHRASE.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve } from "node:path";

const MAGIC = Buffer.from("KXBKUP01", "ascii");
const CHUNK_SIZE = 1024 * 1024;
const KDF = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function sha256File(path: string): Promise<string> {
  return new Promise((res, rej) => {
    const h = createHash("sha256");
    createReadStream(path)
      .on("data", (d) => h.update(d))
      .on("end", () => res(h.digest("hex")))
      .on("error", rej);
  });
}

function passphrase(): string {
  const p = (process.env.KAROBIX_BACKUP_PASSPHRASE ?? "").trim();
  if (p.length < 16) throw new Error("KAROBIX_BACKUP_PASSPHRASE is missing or too short (minimum 16 characters; a 64-hex random value is recommended).");
  return p;
}

function makeNonce(base: Buffer, counter: number): Buffer {
  const n = Buffer.from(base);
  n.writeUInt32BE((base.readUInt32BE(8) ^ counter) >>> 0, 8);
  return n;
}

function makeAad(salt: Buffer, counter: number, final: boolean): Buffer {
  const a = Buffer.alloc(MAGIC.length + salt.length + 4 + 1);
  MAGIC.copy(a, 0);
  salt.copy(a, MAGIC.length);
  a.writeUInt32BE(counter >>> 0, MAGIC.length + salt.length);
  a.writeUInt8(final ? 1 : 0, MAGIC.length + salt.length + 4);
  return a;
}

async function encryptFile(srcPath: string, destPath: string, pass: string): Promise<{ bytes: number; chunks: number; saltHex: string }> {
  const total = statSync(srcPath).size;
  const salt = randomBytes(16);
  const nonceBase = randomBytes(12);
  const key = scryptSync(pass, salt, 32, KDF);
  const out = createWriteStream(destPath, { mode: 0o600 });
  const write = (b: Buffer) => new Promise<void>((res, rej) => out.write(b, (err) => (err ? rej(err) : res())));
  const header = Buffer.alloc(MAGIC.length + salt.length + nonceBase.length + 4 + 8);
  let off = 0;
  MAGIC.copy(header, off); off += MAGIC.length;
  salt.copy(header, off); off += salt.length;
  nonceBase.copy(header, off); off += nonceBase.length;
  header.writeUInt32BE(CHUNK_SIZE, off); off += 4;
  header.writeBigUInt64BE(BigInt(total), off);
  await write(header);
  const fd = await Bun.file(srcPath).stream().getReader();
  let pending = Buffer.alloc(0);
  let counter = 0;
  let written = 0;
  let finalSent = false;
  const processChunk = async (chunk: Buffer, final: boolean) => {
    const iv = makeNonce(nonceBase, counter);
    const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
    cipher.setAAD(makeAad(salt, counter, final));
    const ct = Buffer.concat([cipher.update(chunk), cipher.final()]);
    const tag = cipher.getAuthTag();
    const len = Buffer.alloc(4);
    len.writeUInt32BE(ct.length);
    await write(Buffer.concat([len, ct, tag]));
    written += chunk.length;
    counter++;
  };
  while (true) {
    const { done, value } = await fd.read();
    if (value) pending = pending.length ? Buffer.concat([pending, Buffer.from(value)]) : Buffer.from(value);
    while (pending.length >= CHUNK_SIZE) {
      await processChunk(pending.subarray(0, CHUNK_SIZE), pending.length === CHUNK_SIZE && done && written + CHUNK_SIZE >= total);
      pending = pending.subarray(CHUNK_SIZE);
    }
    if (done) break;
  }
  if (pending.length > 0 || total === 0) {
    await processChunk(pending, true);
    finalSent = true;
  }
  await new Promise<void>((res, rej) => out.end((err?: Error | null) => (err ? rej(err) : res())));
  if (!finalSent && written === 0) {
    // Empty file: emit one authenticated empty chunk.
    const append = createWriteStream(destPath, { flags: "a", mode: 0o600 });
    const iv = makeNonce(nonceBase, 0);
    const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
    cipher.setAAD(makeAad(salt, 0, true));
    const ct = cipher.final();
    const tag = cipher.getAuthTag();
    const len = Buffer.alloc(4); len.writeUInt32BE(ct.length);
    await new Promise<void>((res, rej) => append.write(Buffer.concat([len, ct, tag]), (e) => (e ? rej(e) : res())));
    await new Promise<void>((res, rej) => append.end((e?: Error | null) => (e ? rej(e) : res())));
    counter = 1;
  }
  return { bytes: statSync(destPath).size, chunks: counter, saltHex: salt.toString("hex") };
}

export async function decryptFile(srcPath: string, destPath: string, pass: string): Promise<{ bytes: number; chunks: number }> {
  const totalArchive = statSync(srcPath).size;
  const inFd = await Bun.file(srcPath).stream().getReader();
  let buf = Buffer.alloc(0);
  async function need(n: number) {
    while (buf.length < n) {
      const { done, value } = await inFd.read();
      if (done) throw new Error("Unexpected end of encrypted backup.");
      if (value) buf = Buffer.concat([buf, Buffer.from(value)]);
    }
  }
  await need(MAGIC.length + 16 + 12 + 4 + 8);
  if (!buf.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Invalid encrypted backup header.");
  let off = MAGIC.length;
  const salt = Buffer.from(buf.subarray(off, off + 16)); off += 16;
  const nonceBase = Buffer.from(buf.subarray(off, off + 12)); off += 12;
  const chunkSize = buf.readUInt32BE(off); off += 4;
  const originalSize = Number(buf.readBigUInt64BE(off)); off += 8;
  buf = buf.subarray(off);
  if (!chunkSize || chunkSize > 16 * 1024 * 1024) throw new Error("Unsupported encrypted backup chunk size.");
  const key = scryptSync(pass, salt, 32, KDF);
  const out = createWriteStream(destPath, { mode: 0o600 });
  const write = (b: Buffer) => new Promise<void>((res, rej) => out.write(b, (err) => (err ? rej(err) : res())));
  let counter = 0;
  let written = 0;
  let sawFinal = false;
  while (written < originalSize || !sawFinal) {
    await need(4);
    const ctLen = buf.readUInt32BE(0); buf = buf.subarray(4);
    if (ctLen > chunkSize) throw new Error("Invalid encrypted chunk length.");
    await need(ctLen + 16);
    const ct = Buffer.from(buf.subarray(0, ctLen));
    const tag = Buffer.from(buf.subarray(ctLen, ctLen + 16));
    buf = buf.subarray(ctLen + 16);
    const expectedLen = Math.min(chunkSize, originalSize - written);
    if (ctLen !== expectedLen) throw new Error("Encrypted chunk length does not match declared plaintext size.");
    const final = written + ctLen >= originalSize;
    const iv = makeNonce(nonceBase, counter);
    const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
    decipher.setAAD(makeAad(salt, counter, final));
    decipher.setAuthTag(tag);
    let pt: Buffer;
    try {
      pt = Buffer.concat([decipher.update(ct), decipher.final()]);
    } catch {
      throw new Error("Backup decryption failed: wrong passphrase or tampered archive.");
    }
    await write(pt);
    written += pt.length;
    counter++;
    if (final) { sawFinal = true; break; }
    if (counter > originalSize / chunkSize + 2) throw new Error("Encrypted backup chunk count exceeds expected size.");
  }
  if (buf.length > 0) throw new Error("Trailing bytes after final encrypted chunk.");
  await new Promise<void>((res, rej) => out.end((err?: Error | null) => (err ? rej(err) : res())));
  if (written !== originalSize) throw new Error(`Decrypted size ${written} does not match declared ${originalSize}.`);
  // Touch to confirm output exists.
  if (totalArchive <= 0) throw new Error("Empty archive.");
  return { bytes: written, chunks: counter };
}

function spawnOk(cmd: string[], cwd: string): void {
  const r = Bun.spawnSync(cmd, { cwd, stdout: "ignore", stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`${cmd[0]} failed (${r.exitCode}): ${(r.stderr?.toString() || "").slice(0, 400)}`);
}

async function main() {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out-dir");
  const outDirArg = outIdx >= 0 ? args[outIdx + 1] : "backup/encrypted";
  const dirArg = args.find((a, i) => !a.startsWith("--") && (outIdx < 0 || i !== outIdx + 1));
  if (!dirArg) throw new Error("Usage: bun run scripts/supabase-backup-encrypt.ts <backupDir> [--out-dir backup/encrypted]");
  const root = process.cwd();
  const backupDir = resolve(root, dirArg);
  if (!existsSync(join(backupDir, "manifest.json")) || !existsSync(join(backupDir, "SHA256SUMS.txt"))) {
    throw new Error("Backup directory must contain manifest.json and SHA256SUMS.txt");
  }
  const pass = passphrase();
  const outDir = resolve(root, outDirArg);
  mkdirSync(outDir, { recursive: true, mode: 0o700 });
  const name = basename(backupDir).replace(/[^a-zA-Z0-9._-]/g, "-");
  const archivePath = join(outDir, `${name}.tar.gz.enc`);
  if (existsSync(archivePath)) throw new Error(`Encrypted archive already exists: ${relative(root, archivePath)}`);
  const tempDir = mkdtempSync(join(tmpdir(), "karobix-backup-encrypt-"));
  try {
    const tarPath = join(tempDir, "backup.tar.gz");
    spawnOk(["tar", "-czf", "backup.tar.gz", "-C", backupDir, "."], tempDir);
    const tarHash = await sha256File(tarPath);
    const tarBytes = statSync(tarPath).size;
    const enc = await encryptFile(tarPath, archivePath, pass);
    const archiveSha = await sha256File(archivePath);
    // Round-trip verification of the encrypted archive before it is accepted as a backup.
    const checkPath = join(tempDir, "roundtrip.tar.gz");
    const dec = await decryptFile(archivePath, checkPath, pass);
    const roundHash = await sha256File(checkPath);
    if (roundHash !== tarHash || dec.bytes !== tarBytes) throw new Error("Encrypted backup round-trip verification failed.");
    const meta = {
      format: "karobix-backup-encrypted-v1",
      createdAt: new Date().toISOString(),
      sourceBackup: name,
      archive: basename(archivePath),
      archiveSha256: archiveSha,
      plaintextTarSha256: tarHash,
      plaintextTarBytes: tarBytes,
      encryptedBytes: enc.bytes,
      chunks: enc.chunks,
      cipher: "AES-256-GCM",
      kdf: "scrypt",
      kdfParams: { N: KDF.N, r: KDF.r, p: KDF.p },
      chunkSize: CHUNK_SIZE,
      roundTripVerified: true,
      note: "The passphrase is not stored in this file. Keep KAROBIX_BACKUP_PASSPHRASE safe and separate from backups.",
    };
    writeFileSync(join(outDir, `${name}.meta.json`), JSON.stringify(meta, null, 2) + "\n", { mode: 0o600 });
    writeFileSync(join(outDir, `${name}.tar.gz.enc.sha256`), `${archiveSha}  ${basename(archivePath)}\n`, { mode: 0o600 });
    console.log("ENCRYPT_SUMMARY " + JSON.stringify({
      ok: true,
      archive: relative(root, archivePath).replace(/\\/g, "/"),
      archiveSha256: archiveSha,
      encryptedBytes: enc.bytes,
      plaintextTarBytes: tarBytes,
      roundTripVerified: true,
      meta: relative(root, join(outDir, `${name}.meta.json`)).replace(/\\/g, "/"),
    }, null, 2));
  } finally {
    try { rmSync(tempDir, { recursive: true, force: true }); } catch {}
  }
}

if (import.meta.main) {
  try {
    // Bun auto-loads .env for the process; if the passphrase is not set, print a safe error only.
    await main();
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]");
    console.error("ENCRYPT_FAILED: " + msg);
    process.exitCode = 1;
  }
}
