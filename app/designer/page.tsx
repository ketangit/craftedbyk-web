"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/CartContext";
import PreviewToggle from "@/components/PreviewToggle";
import PuzzlePreview from "@/components/PuzzlePreview";
import Turnstile, { type TurnstileHandle } from "@/components/Turnstile";
import { downloadBlob, exportPuzzle, generatePuzzle } from "@/lib/api";
import { formatPrice } from "@/lib/cart";
import { assignPieceColors } from "@/lib/palette";
import {
  DEFAULT_PARAMS,
  MATERIAL_LABELS,
  type ExportMode,
  type GenerateResponse,
  type Material,
  type PuzzleParams,
} from "@/lib/types";

const Puzzle3D = dynamic(() => import("@/components/Puzzle3D"), { ssr: false });

const EXPORTS: Array<{ mode: ExportMode; label: string; hint: string }> = [
  {
    mode: "NON_OVERLAP",
    label: "SVG · laser (non-overlapping)",
    hint: "Each edge cut once: feed it straight to the laser cutter.",
  },
  {
    mode: "NON_OVERLAP_SINGLE_PATH",
    label: "SVG · laser, single path",
    hint: "The same cuts as one path element; plays nicer with Trotec controllers.",
  },
  {
    mode: "OVERLAP",
    label: "SVG · CNC (contoured pieces)",
    hint: "Every piece individually contoured, for milling or replacement pieces.",
  },
  {
    mode: "COLORED",
    label: "SVG · colored solution sheet",
    hint: "Filled pieces for the box cover or as the solution.",
  },
];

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

/** Builds designer params from a query string; unknown/invalid values keep defaults. */
function paramsFromQuery(search: string): PuzzleParams {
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

export default function DesignerPage() {
  return (
    <Suspense fallback={<p className="muted">Loading the designer…</p>}>
      <Designer />
    </Suspense>
  );
}

function Designer() {
  // Deep link (e.g. the QR code engraved on a puzzle's bottom panel):
  // /designer?seed=2468&ncols=19&nrows=19&pieceWidth=12&frame=9&...
  // useSearchParams makes this part client-rendered in the static export, so the initial state
  // can come straight from the URL.
  const search = useSearchParams();
  const [initial] = useState(() => paramsFromQuery(search.toString()));
  const [params, setParams] = useState<PuzzleParams>(initial);
  const [genParams, setGenParams] = useState<PuzzleParams>(initial);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [busy, setBusy] = useState(true); // the deep-link generation starts on mount
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [material, setMaterial] = useState<Material>("BIRCH_PLY");
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState<ExportMode | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const cart = useCart();
  const generationRef = useRef(0);

  const set = <K extends keyof PuzzleParams>(key: K, value: PuzzleParams[K]) =>
    setParams((p) => ({ ...p, [key]: value }));

  const generate = useCallback(async (p: PuzzleParams) => {
    const ticket = ++generationRef.current;
    setBusy(true);
    setError(null);
    try {
      const res = await generatePuzzle(p);
      if (ticket === generationRef.current) {
        setResult(res);
        setGenParams(p);
      }
    } catch (e) {
      if (ticket === generationRef.current) setError((e as Error).message);
    } finally {
      if (ticket === generationRef.current) setBusy(false);
    }
  }, []);

  // First generation, for the deep-linked (or default) params. State is only set in the
  // callbacks, and a newer "Generate" click (a higher ticket) wins.
  useEffect(() => {
    const ticket = ++generationRef.current;
    generatePuzzle(initial)
      .then((res) => {
        if (ticket !== generationRef.current) return;
        setResult(res);
        setGenParams(initial);
      })
      .catch((e: Error) => {
        if (ticket === generationRef.current) setError(e.message);
      })
      .finally(() => {
        if (ticket === generationRef.current) setBusy(false);
      });
  }, [initial]);

  /** Pinned params reproducing exactly what is previewed (ND seed resolved). */
  const pinnedParams = (): PuzzleParams | null =>
    result ? { ...params, seed: result.seedUsed, nonDeterministic: false } : null;

  /** Each export spends the current Turnstile token; the widget then solves a fresh one. */
  const download = async (mode: ExportMode) => {
    const pinned = pinnedParams();
    if (!pinned || !turnstileToken) return;
    setExporting(mode);
    setError(null);
    try {
      const blob = await exportPuzzle(pinned, mode, turnstileToken);
      downloadBlob(blob, `jigsaw-${mode.toLowerCase()}-seed${Math.round(pinned.seed)}.svg`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      turnstile.current?.reset();
      setExporting(null);
    }
  };

  /** The API names the line and prices it; the client sends only the pinned spec and material. */
  const addToCart = async () => {
    const pinned = pinnedParams();
    if (!pinned) return;
    setAdding(true);
    setError(null);
    try {
      await cart.add({ customSpec: pinned, material, quantity: 1 });
      setAdded(true);
      setTimeout(() => setAdded(false), 1800);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const isCircle = params.panelShape === "CIRCLE";
  const widthMm = isCircle ? params.panelDiameter : params.ncols * 2 * params.tileRadius + 2 * params.frame;
  const heightMm = isCircle ? params.panelDiameter : params.nrows * 2 * params.tileRadius + 2 * params.frame;

  // Geometry for the circular panel, derived from the params the *result* was
  // generated with (so it always matches the framePath the backend returned).
  // The grid is centred on the disc; the outer circle (diameter) is the coaster
  // edge and the inner circle (outer − frame) is the puzzle area the pieces are
  // clipped to. Memoised so the 3D clip object stays referentially stable.
  const circle = useMemo(() => {
    if (genParams.panelShape !== "CIRCLE") return null;
    const outerR = genParams.panelDiameter / 2;
    const innerR = Math.max(0, outerR - genParams.frame);
    const cx = genParams.frame + genParams.ncols * genParams.tileRadius;
    const cy = genParams.frame + genParams.nrows * genParams.tileRadius;
    const circlePath = (r: number) =>
      `M${cx - r},${cy} A ${r} ${r} 0 0,1 ${cx + r} ${cy} A ${r} ${r} 0 0,1 ${cx - r} ${cy} Z`;
    return {
      cx,
      cy,
      outerR,
      innerR,
      viewBox: `${cx - outerR} ${cy - outerR} ${genParams.panelDiameter} ${genParams.panelDiameter}`,
      clipPathD: circlePath(innerR),
    };
  }, [genParams]);

  // Bright per-piece colours, assigned so no two touching pieces match.
  const pieceColors = useMemo(
    () => (result ? assignPieceColors(result.piecePaths) : []),
    [result],
  );

  return (
    <>
      <h1>Puzzle designer</h1>
      <p className="muted">
        The full puzzle generator, with live pricing, a 3D preview and ordering.
      </p>
      <div className="designer-layout">
        <div className="card controls">
          <label>
            Seed
            <input
              type="number"
              value={params.seed}
              disabled={params.nonDeterministic}
              onChange={(e) => set("seed", Number(e.target.value) || 0)}
            />
            <input
              type="range"
              min={0}
              max={9999}
              value={Math.min(params.seed, 9999)}
              disabled={params.nonDeterministic}
              onChange={(e) => set("seed", Number(e.target.value))}
              aria-label="Seed slider"
            />
          </label>

          <label className="checkbox">
            <input
              type="checkbox"
              checked={params.nonDeterministic}
              onChange={(e) => set("nonDeterministic", e.target.checked)}
            />
            Non-deterministic randomness
          </label>
          {params.nonDeterministic && (
            <p className="muted m-0">
              A fresh seed is drawn from OS entropy on every generation, so each result is unique.
              The drawn seed is shown afterwards so your exact puzzle can still be exported and
              ordered.
            </p>
          )}

          <label>
            Panel shape
            <select
              value={params.panelShape}
              onChange={(e) => set("panelShape", e.target.value as PuzzleParams["panelShape"])}
            >
              <option value="SQUARE">Square tray</option>
              <option value="CIRCLE">Round coaster</option>
            </select>
          </label>

          {isCircle && (
            <label>
              Coaster diameter (mm)
              <input
                type="number"
                step={1}
                min={10}
                max={2000}
                value={params.panelDiameter}
                onChange={(e) => set("panelDiameter", Number(e.target.value) || 110)}
              />
            </label>
          )}

          <label>
            Tile shape
            <select
              value={params.shape}
              onChange={(e) => set("shape", e.target.value as PuzzleParams["shape"])}
            >
              <option value="CIRCULAR">Circular</option>
              <option value="OCTAGONAL">Octagonal</option>
              <option value="SQUARE">Square</option>
            </select>
          </label>

          <label>
            Columns: {params.ncols}
            <input type="range" min={2} max={250} value={params.ncols}
              onChange={(e) => set("ncols", Number(e.target.value))} />
          </label>
          <label>
            Rows: {params.nrows}
            <input type="range" min={2} max={250} value={params.nrows}
              onChange={(e) => set("nrows", Number(e.target.value))} />
          </label>
          <label>
            Piece width (mm)
            {/* One puzzle tile/bump is 2 × tileRadius wide; the UI edits the
                width in mm and stores the radius internally. */}
            <input type="number" step={1} min={2} value={params.tileRadius * 2}
              onChange={(e) => set("tileRadius", (Number(e.target.value) || 2) / 2)} />
          </label>
          <label>
            Frame size (mm)
            <input type="number" step={0.5} min={0} value={params.frame}
              onChange={(e) => set("frame", Number(e.target.value) || 0)} />
          </label>
          <label>
            Frame corner radius (mm)
            <input
              type="number"
              step={0.5}
              min={0}
              value={params.frameCorner}
              disabled={isCircle}
              onChange={(e) => set("frameCorner", Number(e.target.value) || 0)}
            />
          </label>
          <label>
            Min piece size (tiles)
            <input type="number" min={2} value={params.minPieceSize}
              onChange={(e) => set("minPieceSize", Number(e.target.value) || 2)} />
          </label>
          <label>
            Max piece size (tiles)
            <input type="number" min={2} value={params.maxPieceSize}
              onChange={(e) => set("maxPieceSize", Number(e.target.value) || 2)} />
          </label>

          <p className="muted m-0">
            {isCircle
              ? `Finished size: Ø${Math.round(widthMm)} mm round`
              : `Finished size: ${Math.round(widthMm)} × ${Math.round(heightMm)} mm`}
          </p>
          {isCircle && (
            <p className="muted m-0">
              The grid is centred on the disc and trimmed to the edge; the frame size sets the
              width of the border ring. Size the grid (columns × rows × tile radius) so it fills
              the diameter you want.
            </p>
          )}

          <button className="button" onClick={() => generate(params)} disabled={busy}>
            {busy ? "Generating…" : "Generate jigsaw"}
          </button>
        </div>

        <div>
          <div className="row mb-2.5 justify-between">
            <div className="muted">
              {result && (
                <>
                  {result.pieceCount} pieces · seed {Math.round(result.seedUsed)}
                </>
              )}
            </div>
            <PreviewToggle view={view} onChange={setView} />
          </div>

          {error && <div className="alert-error mb-2.5" role="alert">{error}</div>}

          <div className="preview-frame">
            {!result && (
              <div className="preview-placeholder">
                {busy ? "Generating…" : "Press Generate"}
              </div>
            )}
            {result && view === "2d" && (
              <PuzzlePreview
                widthMm={result.widthMm}
                heightMm={result.heightMm}
                piecePaths={result.piecePaths}
                framePath={result.framePath}
                viewBox={circle?.viewBox}
                clipPathD={circle?.clipPathD}
                pieceColors={pieceColors}
              />
            )}
            {result && view === "3d" && (
              <Puzzle3D
                widthMm={result.widthMm}
                heightMm={result.heightMm}
                piecePaths={result.piecePaths}
                material={material}
                thickness={material === "WALNUT" ? 4 : 3}
                clip={circle ? { cx: circle.cx, cy: circle.cy, outerR: circle.outerR, innerR: circle.innerR } : undefined}
                pieceColors={pieceColors}
              />
            )}
          </div>

          {result && (
            <>
              <div className="card mt-4">
                <h3>Order this puzzle</h3>
                <div className="row">
                  <select
                    value={material}
                    onChange={(e) => setMaterial(e.target.value as Material)}
                    aria-label="Material"
                    className="input w-auto"
                  >
                    {(Object.keys(MATERIAL_LABELS) as Material[]).map((m) => (
                      <option key={m} value={m}>
                        {MATERIAL_LABELS[m]} — {formatPrice(result.priceCentsByMaterial[m])}
                      </option>
                    ))}
                  </select>
                  <button className="button" onClick={addToCart} disabled={adding}>
                    {added
                      ? "Added ✓"
                      : adding
                        ? "Adding…"
                        : `Add to cart · ${formatPrice(result.priceCentsByMaterial[material])}`}
                  </button>
                </div>
              </div>

              <div className="card mt-4">
                <h3>Download cut files</h3>
                <div className="grid gap-3">
                  {EXPORTS.map((e) => (
                    <div className="row justify-between" key={e.mode}>
                      <div className="min-w-[220px] flex-1">
                        <strong className="text-[0.92rem] font-semibold">{e.label}</strong>
                        <div className="muted">{e.hint}</div>
                      </div>
                      <button
                        className="button button-secondary"
                        onClick={() => download(e.mode)}
                        disabled={!turnstileToken || exporting !== null}
                      >
                        {exporting === e.mode ? "Preparing…" : "Download"}
                      </button>
                    </div>
                  ))}
                  <Turnstile ref={turnstile} action="export" onToken={setTurnstileToken} />
                  {!turnstileToken && (
                    <p className="muted m-0">Downloads unlock once the bot check above is complete.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
