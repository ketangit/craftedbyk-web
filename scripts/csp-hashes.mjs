// Post-build step for the static export (`npm run build` runs it after `next build`).
//
// Next.js writes its bootstrap and RSC payload as inline <script> elements. Rather than allow
// 'unsafe-inline', this hashes the inline scripts of each page in out/**/*.html and writes one
// Content-Security-Policy for each page into out/_headers (from the template line with the
// placeholder __INLINE_SCRIPT_HASHES__). It fails the build if the placeholder is missing, if an
// inline event handler (onclick=...) appears, or if a header line exceeds Cloudflare Pages'
// 2,000-character limit.
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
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

/** URL path that Cloudflare Pages serves an exported HTML file at, or null for the 404 pages. */
export function pagePath(relativeFile) {
  const file = relativeFile.split("\\").join("/");
  if (file === "404.html" || file === "_not-found.html") return null;
  if (file === "index.html") return "/";
  if (file.endsWith("/index.html")) return `/${file.slice(0, -"index.html".length)}`;
  return `/${file.slice(0, -".html".length)}`;
}

/**
 * Writes one CSP for each page, so that the header stays under the Pages line limit as pages are
 * added. The `/*` rule keeps the template CSP with the hashes of the 404 page (the fallback for
 * every other path). Each page gets its own rule that detaches that CSP (`! Content-Security-Policy`)
 * and sets the CSP with only its own hashes. Pages joins two values of one header with a comma,
 * which would make two policies, so the detach is necessary.
 */
export function renderHeaders(headers, pageHashes, fallbackHashes) {
  const count = headers.split(PLACEHOLDER).length - 1;
  if (count !== 1) throw new Error(`expected ${PLACEHOLDER} exactly once, found ${count}`);
  const template = headers.split("\n").find((line) => line.includes(PLACEHOLDER));
  if (!template.trim().startsWith("Content-Security-Policy:")) {
    throw new Error(`${PLACEHOLDER} must be in the Content-Security-Policy line`);
  }
  const fill = (hashes) => [...hashes].sort().join(" ");
  let result = headers.replace(PLACEHOLDER, fill(fallbackHashes)).trimEnd() + "\n";
  result += "\n# One CSP for each page (scripts/csp-hashes.mjs): only the inline scripts of that page.\n";
  for (const [path, hashes] of [...pageHashes].sort(([a], [b]) => a.localeCompare(b))) {
    result += `${path}\n  ! Content-Security-Policy\n  ${template.trim().replace(PLACEHOLDER, fill(hashes))}\n`;
  }
  const long = result.split("\n").find((line) => line.length > MAX_LINE);
  if (long) {
    throw new Error(`a header line is ${long.length} characters (Pages limit ${MAX_LINE})`);
  }
  return result;
}

export async function main(out = OUT) {
  const pageHashes = new Map();
  const fallbackHashes = new Set();
  for await (const file of htmlFiles(out)) {
    const html = await readFile(file, "utf8");
    const handler = html.match(/<[^>]+\son[a-z]+\s*=/i);
    if (handler) throw new Error(`${file}: inline event handler (${handler[0].slice(0, 60)}…)`);
    const hashes = new Set(inlineScripts(html).map(sha256Source));
    const path = pagePath(relative(out, file));
    if (path === null) hashes.forEach((h) => fallbackHashes.add(h));
    else pageHashes.set(path, hashes);
  }
  if (pageHashes.size === 0 || [...pageHashes.values()].every((h) => h.size === 0)) {
    throw new Error(`no inline scripts found under ${out}: wrong directory?`);
  }

  const headersPath = join(out, "_headers");
  let result;
  try {
    result = renderHeaders(await readFile(headersPath, "utf8"), pageHashes, fallbackHashes);
  } catch (e) {
    throw new Error(`${headersPath}: ${e.message}`);
  }
  await writeFile(headersPath, result);
  const longest = Math.max(...result.split("\n").map((l) => l.length));
  console.log(`CSP: ${pageHashes.size} pages, longest header line ${longest} chars`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
