import type { PuzzleParams } from "./types";

export interface CircleGeometry {
  cx: number;
  cy: number;
  outerR: number;
  innerR: number;
  viewBox: string;
  clipPathD: string;
}

/**
 * Geometry of a circular ("coaster") panel, from the params that the shown result was generated
 * with, so it always matches the frame path that the API returned. The grid is centred on the disc.
 * The outer circle (diameter) is the coaster edge. The inner circle (outer − frame) is the puzzle
 * area that the pieces are clipped to. Null for a square tray.
 */
export function circleGeometry(p: PuzzleParams): CircleGeometry | null {
  if (p.panelShape !== "CIRCLE") return null;
  const outerR = p.panelDiameter / 2;
  const innerR = Math.max(0, outerR - p.frame);
  const cx = p.frame + p.ncols * p.tileRadius;
  const cy = p.frame + p.nrows * p.tileRadius;
  const circlePath = (r: number) =>
    `M${cx - r},${cy} A ${r} ${r} 0 0,1 ${cx + r} ${cy} A ${r} ${r} 0 0,1 ${cx - r} ${cy} Z`;
  return {
    cx,
    cy,
    outerR,
    innerR,
    viewBox: `${cx - outerR} ${cy - outerR} ${p.panelDiameter} ${p.panelDiameter}`,
    clipPathD: circlePath(innerR),
  };
}
