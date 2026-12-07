// Post-build step for the static export (`npm run build` runs it after `next build`).
//
// Next.js writes its bootstrap and RSC payload as inline <script> elements. Rather than allow
// 'unsafe-inline', this hashes every inline script in out/**/*.html and writes the hashes into the
// Content-Security-Policy in out/_headers (placeholder __INLINE_SCRIPT_HASHES__). It fails the
// build if the placeholder is missing, if an inline event handler (onclick=...) appears, or if a
// header line exceeds Cloudflare Pages' 2,000-character limit.
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const OUT = process.argv[2] ?? "out";
const PLACEHOLDER = "__INLINE_SCRIPT_HASHES__";
const MAX_LINE = 2000;

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name.endsWith(".html")) yield path;
  }
}

/** Inline scripts: <script> elements without a src attribute. */
export function inlineScripts(html) {
  const scripts = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    if (!/\ssrc\s*=/i.test(m[1]) && m[2].length > 0) scripts.push(m[2]);
  }
  return scripts;
}

export function sha256Source(text) {
  return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
}

export async function main(out = OUT) {
  const hashes = new Set();
  let pages = 0;
  for await (const file of htmlFiles(out)) {
    const html = await readFile(file, "utf8");
    pages++;
    const handler = html.match(/<[^>]+\son[a-z]+\s*=/i);
    if (handler) throw new Error(`${file}: inline event handler (${handler[0].slice(0, 60)}…)`);
    for (const script of inlineScripts(html)) hashes.add(sha256Source(script));
  }

  const headersPath = join(out, "_headers");
  const headers = await readFile(headersPath, "utf8");
  const count = headers.split(PLACEHOLDER).length - 1;
  if (count !== 1) {
    throw new Error(`${headersPath}: expected ${PLACEHOLDER} exactly once, found ${count}`);
  }
  if (hashes.size === 0) throw new Error(`no inline scripts found under ${out}: wrong directory?`);
  const result = headers.replace(PLACEHOLDER, [...hashes].sort().join(" "));

  const long = result.split("\n").find((line) => line.length > MAX_LINE);
  if (long) {
    throw new Error(
      `${headersPath}: a header line is ${long.length} characters (Pages limit ${MAX_LINE}). ` +
        "Split the CSP per page.",
    );
  }
  await writeFile(headersPath, result);
  const csp = result.split("\n").find((l) => l.includes("Content-Security-Policy"));
  console.log(`CSP: ${hashes.size} inline script hashes from ${pages} pages (${csp.trim().length} chars)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
