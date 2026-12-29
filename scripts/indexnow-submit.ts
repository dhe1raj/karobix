/**
 * Submit changed public URLs to IndexNow (Bing, Yandex and other participating engines).
 *
 * Usage:
 *   bun run scripts/indexnow-submit.ts https://karobix.in/restaurant-pos-software/ ...
 *   bun run scripts/indexnow-submit.ts --all      # reads https://karobix.in/sitemap.xml
 *
 * The key file must be hosted at https://karobix.in/<key>.txt. Without an explicit key argument,
 * the script finds the hex key file in web/public and verifies that it is live before submitting.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const HOST = "karobix.in";
const ORIGIN = `https://${HOST}`;
const ENDPOINT = "https://api.indexnow.org/indexnow";

function findLocalKey(): string | null {
  try {
    const dir = resolve(process.cwd(), "web/public");
    for (const file of readdirSync(dir)) {
      const name = file.replace(/\.txt$/, "");
      if (!file.endsWith(".txt") || !/^[a-f0-9]{32,128}$/i.test(name)) continue;
      const body = readFileSync(resolve(dir, file), "utf8").trim();
      if (body === name) return name;
    }
  } catch {
    // Fall through to environment variable.
  }
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  const key = (process.env.INDEXNOW_KEY || findLocalKey() || "").trim();
  if (!/^[a-f0-9]{32,128}$/i.test(key)) {
    console.error("No valid IndexNow key found. Set INDEXNOW_KEY or add web/public/<key>.txt.");
    process.exit(1);
  }
  let urls: string[] = args.filter((a) => /^https:\/\//i.test(a));
  if (args.includes("--all") || urls.length === 0) {
    const res = await fetch(`${ORIGIN}/sitemap.xml`);
    if (!res.ok) throw new Error(`Could not read sitemap.xml (${res.status})`);
    const xml = await res.text();
    urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1].trim());
  }
  urls = Array.from(new Set(urls.filter((u) => u.startsWith(`${ORIGIN}/`))));
  if (!urls.length) {
    console.log("No public URLs to submit.");
    return;
  }
  const keyLocation = `${ORIGIN}/${key}.txt`;
  const keyRes = await fetch(keyLocation);
  const keyBody = keyRes.ok ? (await keyRes.text()).trim() : "";
  if (!keyRes.ok || keyBody !== key) {
    throw new Error(`IndexNow key file is not live at ${keyLocation} (status ${keyRes.status})`);
  }
  for (let i = 0; i < urls.length; i += 10000) {
    const chunk = urls.slice(i, i + 10000);
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: HOST, key, keyLocation, urlList: chunk }),
    });
    console.log(`IndexNow ${res.status} for ${chunk.length} URL(s)`);
    if (!(res.status === 200 || res.status === 202)) {
      console.error(await res.text());
      process.exit(1);
    }
  }
  console.log(`Submitted ${urls.length} URL(s) to IndexNow.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
