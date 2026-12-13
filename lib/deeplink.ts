import {
  DEFAULT_CHOICE,
  DEFAULT_PARAMS,
  MAX_SEED,
  SIZES,
  difficultiesFor,
  type Difficulty,
  type PresetShape,
  type PresetSize,
  type PuzzleChoice,
  type PuzzleParams,
} from "./types";

const PRESET_SHAPES: readonly PresetShape[] = ["SQUARE", "RECTANGLE", "COASTER"];
const DIFFICULTY_VALUES: readonly Difficulty[] = ["EASY", "HARD", "EXPERT"];

/** Keys of the old raw-parameter designer links. */
const RAW_KEYS = ["ncols", "nrows", "tileRadius", "pieceWidth", "frame", "frameCorner", "minPieceSize", "maxPieceSize", "panelShape", "panelDiameter"];

/**
 * Makes a valid choice: a size that the shape has (else its first size), a difficulty that the
 * shape has (else the nearest one) and a whole seed from 0 to MAX_SEED.
 */
export function normalizeChoice(c: PuzzleChoice): PuzzleChoice {
  const sizes = SIZES[c.shape].map((s) => s.size);
  const size = sizes.includes(c.size) ? c.size : sizes[sizes.length - 1];
  const levels = difficultiesFor(c.shape);
  const difficulty = levels.includes(c.difficulty) ? c.difficulty : levels[levels.length - 1];
  const seed = Number.isFinite(c.seed) ? Math.min(Math.max(Math.trunc(c.seed), 0), MAX_SEED) : DEFAULT_CHOICE.seed;
  return { shape: c.shape, size, difficulty, seed };
}

/**
 * Reads a designer deep link: `/designer?shape=square&size=large&difficulty=hard&seed=4242`.
 * Values are not case sensitive. A missing or unknown value takes the default.
 */
export function choiceFromQuery(search: string): PuzzleChoice {
  const q = new URLSearchParams(search);
  const upper = (key: string) => q.get(key)?.toUpperCase() ?? "";
  const shape = PRESET_SHAPES.find((s) => s === upper("shape")) ?? DEFAULT_CHOICE.shape;
  const size = (upper("size") || null) as PresetSize | null;
  const difficulty = DIFFICULTY_VALUES.find((d) => d === upper("difficulty")) ?? DEFAULT_CHOICE.difficulty;
  const seed = q.has("seed") ? Number(q.get("seed")) : DEFAULT_CHOICE.seed;
  return normalizeChoice({ shape, size: size ?? DEFAULT_CHOICE.size, difficulty, seed });
}

/** The deep link of a choice, for example `/designer?shape=coaster&difficulty=expert&seed=7`. */
export function designerLink(c: PuzzleChoice): string {
  const q = new URLSearchParams({ shape: c.shape.toLowerCase() });
  if (c.size) q.set("size", c.size.toLowerCase());
  q.set("difficulty", c.difficulty.toLowerCase());
  q.set("seed", String(c.seed));
  return `/designer?${q.toString()}`;
}

const NUMERIC_KEYS = [
  "seed",
  "ncols",
  "nrows",
  "tileRadius",
  "frame",
  "frameCorner",
  "minPieceSize",
  "maxPieceSize",
  "panelDiameter",
] as const;

/**
 * Builds raw params from an old designer link (`/designer?seed=2468&ncols=19&pieceWidth=12&…`).
 * Only the /ops page reads these links now. Unknown or invalid values keep the defaults.
 */
export function paramsFromQuery(search: string): PuzzleParams {
  const q = new URLSearchParams(search);
  const p: PuzzleParams = { ...DEFAULT_PARAMS };
  for (const key of NUMERIC_KEYS) {
    const v = Number(q.get(key));
    if (q.has(key) && Number.isFinite(v)) p[key] = v;
  }
  // pieceWidth (one tile/bump, mm) = 2 × tileRadius, same alias as the API.
  const pw = Number(q.get("pieceWidth"));
  if (q.has("pieceWidth") && Number.isFinite(pw) && pw > 0) p.tileRadius = pw / 2;
  const shape = q.get("shape");
  if (shape === "CIRCULAR" || shape === "OCTAGONAL" || shape === "SQUARE") p.shape = shape;
  const panel = q.get("panelShape");
  if (panel === "SQUARE" || panel === "CIRCLE") p.panelShape = panel;
  return p;
}

/**
 * The ref ID of a `/ref` URL. The QR link `/r/<id>` redirects to `/ref#<id>`: Cloudflare Pages
 * fills a placeholder in the path or the fragment, but not in the query. A link with `?<id>` or
 * `?id=<id>` also works. A ref ID is upper case, so a lower-case copy is changed to upper case.
 */
export function refIdFromLocation(search: string, hash: string): string {
  const fragment = (hash.startsWith("#") ? hash.slice(1) : hash).trim();
  return fragment ? fragment.toUpperCase() : refIdFromSearch(search);
}

/** The ref ID from the query of a `/ref` URL: `?<id>` or `?id=<id>`. `search` may start with `?`. */
export function refIdFromSearch(search: string): string {
  const q = search.startsWith("?") ? search.slice(1) : search;
  if (q.startsWith("id=")) return (new URLSearchParams(q).get("id") ?? "").toUpperCase();
  return q.split("&")[0].toUpperCase();
}

export type OpsInput =
  | { kind: "order"; orderRef: string }
  | { kind: "ref"; refId: string }
  | { kind: "designer"; params: PuzzleParams }
  | { kind: "preset"; choice: PuzzleChoice };

const ORDER_REF = /^[A-Za-z0-9_-]{22}$/;
/** Ref ID shape: 26 base32 characters (the API checks the rest; the browser cannot read it). */
const REF_ID = /^[A-Z2-7]{26}$/;

/**
 * Reads what the laser operator types or scans: an order number, a ref ID, the QR link
 * `HTTPS://CRAFTEDBYK.COM/R/<id>`, a `/ref?…` link, or a `/designer?…` deep link (absolute or
 * relative). Null if it is none of these. The API reads a
 * ref ID (`GET /api/ops/ref/{id}`).
 */
export function parseOpsInput(raw: string): OpsInput | null {
  const text = raw.trim();
  if (!text) return null;

  if (text.includes("/") || text.includes("?")) {
    let url: URL;
    try {
      url = new URL(text, "https://craftedbyk.com");
    } catch {
      return null;
    }
    const path = url.pathname.replace(/\/+$/, "").replace(/\.html$/, "");
    if (path === "/ref") {
      const refId = refIdFromLocation(url.search, url.hash);
      return REF_ID.test(refId) ? { kind: "ref", refId } : null;
    }
    const qr = /^\/r\/([^/]+)$/i.exec(path);
    if (qr) {
      const refId = qr[1].toUpperCase();
      return REF_ID.test(refId) ? { kind: "ref", refId } : null;
    }
    if (path === "/designer" && url.searchParams.has("seed")) {
      // An old link has raw generator parameters; a new link has a preset.
      if (RAW_KEYS.some((k) => url.searchParams.has(k))) {
        return { kind: "designer", params: paramsFromQuery(url.search) };
      }
      return { kind: "preset", choice: choiceFromQuery(url.search) };
    }
    return null;
  }

  // A bare ID: an order number has 22 characters, a ref ID 26 (upper case).
  if (ORDER_REF.test(text)) return { kind: "order", orderRef: text };
  if (REF_ID.test(text.toUpperCase())) return { kind: "ref", refId: text.toUpperCase() };
  return null;
}
