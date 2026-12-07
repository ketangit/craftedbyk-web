// Post-build step for the static export (`npm run build` runs it after `next build`).
//
// Next 16 writes per-segment RSC prefetch payloads as nested files (shop/__next.shop/__PAGE__.txt)
// but its client requests the dotted name (shop/__next.shop.__PAGE__.txt). A static host can't
// rewrite that, so every link prefetch 404s and navigation falls back to the full page payload.
// This writes the dotted copy next to each nested file. It changes nothing when the names
// already match, so it is safe to keep after Next fixes the export.
import { copyFile, readdir, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else yield path;
  }
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** out/shop/__next.shop/__PAGE__.txt -> out/shop/__next.shop.__PAGE__.txt (or null). */
export function dottedName(out, file) {
  const parts = relative(out, file).split(sep);
  const first = parts.findIndex((p) => p.startsWith("__next."));
  if (first === -1 || first === parts.length - 1 || !file.endsWith(".txt")) return null;
  return join(out, ...parts.slice(0, first), parts.slice(first).join("."));
}

export async function main(out = process.argv[2] ?? "out") {
  let written = 0;
  for await (const file of files(out)) {
    const target = dottedName(out, file);
    if (target && !(await exists(target))) {
      await copyFile(file, target);
      written++;
    }
  }
  console.log(`RSC segments: wrote ${written} dotted copies`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
