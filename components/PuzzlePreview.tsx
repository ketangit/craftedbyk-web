"use client";

import React from "react";

interface Props {
  widthMm: number;
  heightMm: number;
  piecePaths: string[];
  framePath: string;
  /**
   * The colour of each piece, from the API (`POST /api/ops/puzzle/geometry`). The palette is only
   * in the API. Without colours the preview shows plain outlines.
   */
  pieceColors?: string[];
  /** The frame colour from the API (Bark Brown). Without it the frame is an outline. */
  frameColor?: string;
  /** Override the default `0 0 width height` viewBox (used for centred discs). */
  viewBox?: string;
  /**
   * Clip the pieces to this path (the inner edge of a circular panel's frame
   * ring). When set, the pieces are masked to it and it is stroked as the inner
   * frame edge. Omit for the square tray.
   */
  clipPathD?: string;
}

/** Renders the generated puzzle as an inline scalable SVG. */
export default function PuzzlePreview({
  widthMm,
  heightMm,
  piecePaths,
  framePath,
  pieceColors,
  frameColor,
  viewBox,
  clipPathD,
}: Props) {
  const strokeW = Math.max(widthMm, heightMm) / 400;
  const edge = frameColor ?? "currentColor";
  const clipId = React.useId();
  const pieces = piecePaths.map((d, i) => (
    <path
      key={i}
      d={d}
      fill={pieceColors?.[i] ?? "none"}
      stroke={edge}
      strokeWidth={strokeW}
    />
  ));
  return (
    <svg
      viewBox={viewBox ?? `0 0 ${widthMm} ${heightMm}`}
      role="img"
      aria-label={`Puzzle preview with ${piecePaths.length} pieces`}
      className="block h-auto w-full"
    >
      {clipPathD && (
        <defs>
          <clipPath id={clipId}>
            <path d={clipPathD} />
          </clipPath>
        </defs>
      )}
      {/* Frame / backing in the frame colour from the API. */}
      <path d={framePath} fill={frameColor ?? "none"} stroke={edge} strokeWidth={strokeW * 2} />
      {clipPathD ? <g clipPath={`url(#${clipId})`}>{pieces}</g> : pieces}
      {/* Inner frame edge (circular panel only). */}
      {clipPathD && <path d={clipPathD} fill="none" stroke={edge} strokeWidth={strokeW * 2} />}
    </svg>
  );
}
