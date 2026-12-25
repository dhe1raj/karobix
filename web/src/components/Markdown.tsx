import type { ReactNode } from "react";

function inline(text: string, key: number): ReactNode {
  // Handles **bold**, `code` and [text](url) without a third-party library.
  const parts: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = regex.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) parts.push(<strong key={`${key}-${i++}`} className="font-semibold text-ink-900">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) parts.push(<code key={`${key}-${i++}`} className="rounded bg-canvas px-1 py-0.5 text-[0.85em] text-ink-800">{tok.slice(1, -1)}</code>);
    else {
      const mm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok);
      const href = mm?.[2] ?? "#";
      const safe = /^(https?:|\/)/.test(href) ? href : "#";
      parts.push(<a key={`${key}-${i++}`} href={safe} className="font-medium text-brand-700 underline" target={safe.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{mm?.[1]}</a>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <span key={key}>{parts}</span>;
}

/** Small, safe markdown renderer for help articles and KAROBIX docs. */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^```/.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      blocks.push(<pre key={key++} className="overflow-x-auto rounded-[10px] bg-ink-900 p-3 text-xs text-slate-100"><code>{buf.join("\n")}</code></pre>);
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const cls = level === 1 ? "text-xl font-bold text-ink-900" : level === 2 ? "mt-4 text-base font-bold text-ink-900" : "mt-3 text-sm font-semibold text-ink-900";
      blocks.push(<div key={key++} className={cls}>{inline(h[2], key)}</div>);
      i++;
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={key++} className="overflow-x-auto rounded-[10px] border border-line">
          <table className="w-full text-left text-xs">
            <thead className="bg-canvas text-[11px] uppercase tracking-wide text-muted"><tr>{head.map((c, ci) => <th key={ci} className="px-3 py-2 font-semibold">{c}</th>)}</tr></thead>
            <tbody>{rows.map((r, ri) => <tr key={ri} className="border-t border-line">{r.map((c, ci) => <td key={ci} className="px-3 py-2 text-ink-700">{inline(c, key + ci)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items: string[] = [];
      const re = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*]\s+(.*)$/;
      while (i < lines.length && re.test(lines[i])) items.push(re.exec(lines[i])![1]), i++;
      const Tag = ordered ? "ol" : "ul";
      blocks.push(<Tag key={key++} className={ordered ? "list-decimal space-y-1 pl-5 text-sm text-ink-700" : "list-disc space-y-1 pl-5 text-sm text-ink-700"}>{items.map((it, ii) => <li key={ii}>{inline(it, ii)}</li>)}</Tag>);
      continue;
    }
    if (/^>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push(<blockquote key={key++} className="border-l-4 border-brand-300 bg-brand-50/50 px-3 py-2 text-sm text-ink-700">{inline(buf.join(" "), key)}</blockquote>);
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|>\s?|\s*[-*]\s+|\s*\d+\.\s+|\s*\|)/.test(lines[i])) buf.push(lines[i++]);
    blocks.push(<p key={key++} className="text-sm leading-relaxed text-ink-700">{inline(buf.join(" "), key)}</p>);
  }
  return <div className={className ?? "space-y-2.5"}>{blocks}</div>;
}
