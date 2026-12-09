import { describe, expect, it } from "vitest";
import vectors from "./fixtures/refcode-vectors.json";
import { decodeRef, encodeRef, refUrl } from "@/lib/refcode";
import { DEFAULT_PARAMS, type PuzzleParams } from "@/lib/types";

/** Ref ID format v1. The vectors are shared with craftedbyk-api and must never change. */
describe("ref ID v1", () => {
  it("encodes and decodes the shared vectors exactly", () => {
    expect(vectors.vectors.length).toBeGreaterThanOrEqual(9);
    for (const v of vectors.vectors) {
      const params = v.params as PuzzleParams;
      expect(encodeRef(params), v.name).toBe(v.id);
      expect(decodeRef(v.id), v.name).toEqual(params);
    }
  });

  it("pins the designer defaults (a printed QR code must keep working)", () => {
    expect(refUrl(DEFAULT_PARAMS)).toBe("https://craftedbyk.com/ref?AQCkQhQU2ATYBJAD-FUEMjze");
  });

  it("round-trips random valid params", () => {
    let s = 12345;
    const rand = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32);
    const shapes = ["CIRCULAR", "OCTAGONAL", "SQUARE"] as const;
    for (let i = 0; i < 500; i++) {
      const ncols = 2 + Math.floor(rand() * 249);
      const nrows = 2 + Math.floor(rand() * 249);
      const min = 2 + Math.floor(rand() * 10);
      const seed =
        i % 3 === 0 ? Math.floor(rand() * 1e8) : i % 3 === 1 ? rand() * 1e6 - 5e5 : -Math.floor(rand() * 1000);
      const p: PuzzleParams = {
        seed,
        nonDeterministic: false,
        ncols,
        nrows,
        tileRadius: i % 4 === 0 ? 0.01 + rand() * 20 : (1 + Math.floor(rand() * 40)) / 2,
        frame: Math.floor(rand() * 41) / 2,
        frameCorner: Math.floor(rand() * 21) / 2,
        minPieceSize: min,
        maxPieceSize: min + Math.floor(rand() * (ncols * nrows - min + 1)),
        shape: shapes[Math.floor(rand() * 3)],
        panelShape: rand() < 0.5 ? "CIRCLE" : "SQUARE",
        panelDiameter: 10 + Math.floor(rand() * 1990),
      };
      expect(decodeRef(encodeRef(p))).toEqual(p);
    }
  });

  it("does not encode a non-deterministic spec", () => {
    expect(() => encodeRef({ ...DEFAULT_PARAMS, nonDeterministic: true })).toThrow();
  });

  it("rejects damaged, truncated and malformed IDs", () => {
    const id = encodeRef(DEFAULT_PARAMS);
    const swapped = id.slice(0, 5) + (id[5] === "A" ? "B" : "A") + id.slice(6);
    expect(decodeRef(swapped)).toBeNull();
    expect(decodeRef(id.slice(0, -3))).toBeNull();
    for (const bad of ["", "short", "has space in it", id.replace("-", "+"), "==", null, undefined]) {
      expect(decodeRef(bad)).toBeNull();
    }
  });
});
