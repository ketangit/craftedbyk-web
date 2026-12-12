import { DEFAULT_PARAMS, type PuzzleParams } from "./types";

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
 * Builds designer params from a query string (`/designer?seed=2468&ncols=19&pieceWidth=12&…`).
 * Unknown or invalid values keep the defaults.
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
 * The ref ID from the query of a `/ref` URL: `?<id>` (the QR code form) or `?id=<id>`.
 * `search` may start with `?`.
 */
export function refIdFromSearch(search: string): string {
  const q = search.startsWith("?") ? search.slice(1) : search;
  if (q.startsWith("id=")) return new URLSearchParams(q).get("id") ?? "";
  return q.split("&")[0];
}

export type OpsInput =
  | { kind: "order"; orderRef: string }
  | { kind: "ref"; refId: string }
  | { kind: "designer"; params: PuzzleParams };

const ORDER_REF = /^[A-Za-z0-9_-]{22}$/;
/** Ref ID v2 shape (the API checks the rest; the browser cannot read it). */
const REF_ID = /^[A-Za-z0-9_-]{40,200}$/;

/**
 * Reads what the laser operator types or scans: an order number, a ref ID, a `/ref?…` link, or a
 * `/designer?…` deep link (absolute or relative). Null if it is none of these. The API reads a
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
      const refId = refIdFromSearch(url.search);
      return REF_ID.test(refId) ? { kind: "ref", refId } : null;
    }
    if (path === "/designer" && url.searchParams.has("seed")) {
      return { kind: "designer", params: paramsFromQuery(url.search) };
    }
    return null;
  }

  // A bare ID: an order number has 22 characters, a ref ID 40 or more.
  if (ORDER_REF.test(text)) return { kind: "order", orderRef: text };
  if (REF_ID.test(text)) return { kind: "ref", refId: text };
  return null;
}
