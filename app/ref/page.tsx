"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import PuzzlePreview from "@/components/PuzzlePreview";
import { downloadBlob, generatePuzzle } from "@/lib/api";
import { refIdFromSearch } from "@/lib/deeplink";
import { circleGeometry } from "@/lib/geometry";
import { assignPieceColors } from "@/lib/palette";
import { svgToPng } from "@/lib/png";
import { decodeRef } from "@/lib/refcode";
import type { GenerateResponse, PuzzleParams } from "@/lib/types";

type State =
  | { status: "loading" }
  | { status: "invalid" }
  | { status: "error"; message: string }
  | { status: "ready"; id: string; params: PuzzleParams; result: GenerateResponse };

/**
 * `/ref?<id>`: the page that the QR code on the back of a puzzle opens. The ID holds all the
 * generator parameters (lib/refcode.ts), so the page regenerates the puzzle and shows it as a PNG.
 * No database.
 */
export default function RefPage() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [png, setPng] = useState<{ blob: Blob; url: string } | null>(null);
  const [pngError, setPngError] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    Promise.resolve(refIdFromSearch(window.location.search))
      .then(async (id) => {
        const params = decodeRef(id);
        if (!params) {
          if (live) setState({ status: "invalid" });
          return;
        }
        const result = await generatePuzzle(params);
        if (live) setState({ status: "ready", id, params, result });
      })
      .catch((e: Error) => {
        if (live) setState({ status: "error", message: e.message });
      });
    return () => {
      live = false;
    };
  }, []);

  const ready = state.status === "ready" ? state : null;
  const circle = useMemo(() => (ready ? circleGeometry(ready.params) : null), [ready]);
  const pieceColors = useMemo(
    () => (ready ? assignPieceColors(ready.result.piecePaths) : []),
    [ready],
  );

  // The hidden preview is in the DOM after this render; turn it into a PNG.
  useEffect(() => {
    if (!ready) return;
    const svg = previewRef.current?.querySelector("svg");
    if (!svg) return;
    let url: string | null = null;
    let live = true;
    svgToPng(svg)
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setPng({ blob, url });
      })
      .catch((e: Error) => {
        if (live) setPngError(e.message);
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ready, pieceColors]);

  return (
    <div className="mx-auto max-w-[760px]">
      <h1>Your puzzle</h1>

      {state.status === "loading" && <p className="muted">Making the picture of your puzzle…</p>}

      {state.status === "invalid" && (
        <div className="alert-error" role="alert">
          This puzzle link isn&apos;t valid. Scan the QR code on the back of the puzzle again, or
          check that the full link was copied.
        </div>
      )}

      {state.status === "error" && (
        <div className="alert-error" role="alert">
          {state.message}
        </div>
      )}

      {ready && (
        <>
          <p className="muted">
            {ready.result.pieceCount} pieces ·{" "}
            {ready.params.panelShape === "CIRCLE"
              ? `Ø${Math.round(ready.result.widthMm)} mm round`
              : `${Math.round(ready.result.widthMm)} × ${Math.round(ready.result.heightMm)} mm`}
          </p>
          <p className="muted">
            This is the finished picture. Use it as a guide when you solve the puzzle.
          </p>

          {/* The source of the PNG. Not shown: the PNG below is the picture. */}
          <div ref={previewRef} hidden>
            <PuzzlePreview
              widthMm={ready.result.widthMm}
              heightMm={ready.result.heightMm}
              piecePaths={ready.result.piecePaths}
              framePath={ready.result.framePath}
              viewBox={circle?.viewBox}
              clipPathD={circle?.clipPathD}
              pieceColors={pieceColors}
            />
          </div>

          <div className="preview-frame">
            {png ? (
              // eslint-disable-next-line @next/next/no-img-element -- a blob: PNG made in the browser
              <img
                src={png.url}
                alt={`Picture of the finished puzzle with ${ready.result.pieceCount} pieces`}
                className="block h-auto w-full"
              />
            ) : (
              <div className="preview-placeholder">{pngError ?? "Drawing…"}</div>
            )}
          </div>

          <div className="row mt-4">
            <button
              className="button"
              disabled={!png}
              onClick={() => png && downloadBlob(png.blob, `craftedbyk-puzzle-${ready.id}.png`)}
            >
              Save image
            </button>
            <Link href="/designer" className="button button-secondary">
              Design your own
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
