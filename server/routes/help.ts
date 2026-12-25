import { Hono } from "hono";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { all, get } from "../db";
import { authed, type AppEnv } from "../lib/auth";
import { fail } from "../lib/util";

const helpRoutes = new Hono<AppEnv>();

interface HelpEntry {
  slug: string;
  title: string;
  summary: string;
  category: string;
  roles: string[];
  contextKeys: string[];
  body: string;
  source: "article" | "docs";
}

let docsCache: { at: number; entries: HelpEntry[] } | null = null;

function docsDir(): string {
  return resolve(process.cwd(), "docs");
}

function loadDocEntries(): HelpEntry[] {
  const dir = docsDir();
  if (!existsSync(dir)) return [];
  const now = Date.now();
  if (docsCache && now - docsCache.at < 15000) return docsCache.entries;
  const entries: HelpEntry[] = [];
  for (const file of readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".md")).sort()) {
    try {
      const raw = readFileSync(join(dir, file), "utf8");
      const titleLine = /^#\s+(.+)$/m.exec(raw)?.[1]?.trim() ?? file.replace(/\.md$/i, "").replace(/_/g, " ");
      const slug = `doc-${file.replace(/\.md$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      const paragraphs = raw.split(/\n\s*\n/).map((p) => p.replace(/^#+\s*/gm, "").replace(/[*`>|#-]/g, " ").replace(/\s+/g, " ").trim()).filter((p) => p.length > 30);
      const summary = paragraphs.find((p) => !/^table of contents/i.test(p))?.slice(0, 180) ?? "KAROBIX guide";
      entries.push({ slug, title: titleLine.replace(/^KAROBIX\s*[-:-]\s*/i, "").slice(0, 120), summary, category: "KAROBIX guides", roles: [], contextKeys: [], body: raw, source: "docs" });
    } catch {}
  }
  docsCache = { at: now, entries };
  return entries;
}

async function loadArticles(): Promise<HelpEntry[]> {
  return (await all<any>(`SELECT * FROM help_articles ORDER BY sort_order, title`)).map((a) => ({
    slug: a.slug, title: a.title, summary: a.summary, category: a.category,
    roles: JSON.parse(a.roles_json || "[]"), contextKeys: JSON.parse(a.context_keys_json || "[]"), body: a.body_md, source: "article" as const,
  }));
}

async function allEntries(): Promise<HelpEntry[]> {
  return [...await loadArticles(), ...loadDocEntries()];
}

function matches(e: HelpEntry, q: string): boolean {
  if (!q) return true;
  const hay = `${e.title} ${e.summary} ${e.category} ${e.body}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((term) => hay.includes(term));
}

helpRoutes.get("/api/help/articles", authed, async (c) => {
  const q = (c.req.query("q") ?? "").trim();
  const context = (c.req.query("context") ?? "").trim();
  const role = c.get("auth")!.roleCode ?? "";
  const source = c.req.query("source");
  let entries = await allEntries();
  if (source) entries = entries.filter((e) => e.source === source);
  if (context) entries = entries.filter((e) => e.contextKeys.includes(context));
  if (q) entries = entries.filter((e) => matches(e, q));
  // Role relevance: articles without a role list apply to everyone. Articles that list roles rank first when the role matches.
  const items = entries
    .map((e) => ({
      slug: e.slug, title: e.title, summary: e.summary, category: e.category, source: e.source, contextKeys: e.contextKeys,
      relevance: e.roles.length === 0 ? 0 : e.roles.includes(role) ? 2 : 1,
    }))
    .sort((a, b) => b.relevance - a.relevance || a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
  const categories = [...new Set(items.map((i) => i.category))];
  return c.json({ ok: true, items, categories, query: q, context: context || null });
});

helpRoutes.get("/api/help/articles/:slug", authed, async (c) => {
  const entry = (await allEntries()).find((e) => e.slug === c.req.param("slug"));
  if (!entry) fail(404, "Help article not found", "NOT_FOUND");
  return c.json({ ok: true, article: { ...entry } });
});

/** Context help for a page: returns the best articles for a context key (e.g. "menu", "imports", "billing"). */
helpRoutes.get("/api/help/context/:key", authed, async (c) => {
  const key = c.req.param("key");
  const role = c.get("auth")!.roleCode ?? "";
  const entries = (await allEntries()).filter((e) => e.contextKeys.includes(key));
  const items = entries.sort((a, b) => {
    const ar = a.roles.length === 0 ? 0 : a.roles.includes(role) ? 2 : 1;
    const br = b.roles.length === 0 ? 0 : b.roles.includes(role) ? 2 : 1;
    // More specific context articles (fewer linked contexts) rank first.
    return br - ar || a.contextKeys.length - b.contextKeys.length;
  });
  if (!items.length) fail(404, "No help topic is linked to this page yet", "NOT_FOUND");
  return c.json({ ok: true, key, article: { ...items[0] }, related: items.slice(1, 5).map((e) => ({ slug: e.slug, title: e.title })) });
});

export default helpRoutes;
