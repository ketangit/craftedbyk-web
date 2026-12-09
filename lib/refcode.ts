import type { PanelShape, PuzzleParams, TileShape } from "./types";

/**
 * Stateless puzzle reference ID for `https://craftedbyk.com/ref?<id>`: the ID *is* the generator
 * parameters, so no database is needed. Format v1 is FROZEN: QR codes engraved on puzzles must keep
 * working. A new layout needs a new version byte. `RefCode.java` in craftedbyk-api is the second
 * implementation; both pass the same vectors (`refcode-vectors.json`).
 *
 * byte 0   version = 1
 * byte 1   flags: bits 0-1 tile shape (0 CIRCULAR, 1 OCTAGONAL, 2 SQUARE)
 *                 bit 2    panel shape (0 SQUARE, 1 CIRCLE)
 *                 bit 3    seed is float64 (else zigzag varint)
 *                 bit 4    mm fields are float64 (else varint of 0.01 mm)
 *                 bits 5-7 zero
 * seed; ncols, nrows (varint); tileRadius, frame, frameCorner, panelDiameter (mm);
 * minPieceSize, maxPieceSize (varint); 2-byte checksum (low 16 bits of FNV-1a 32, big-endian).
 *
 * Varints are unsigned LEB128 of at most 5 bytes (values below 2^32). Float64 is IEEE 754
 * big-endian. The result is base64url without padding. The seed is the resolved seed: a decoded
 * ID is always deterministic.
 */

export const REF_VERSION = 1;

const SHAPES: readonly TileShape[] = ["CIRCULAR", "OCTAGONAL", "SQUARE"];
const ID_FORMAT = /^[A-Za-z0-9_-]{8,96}$/;
const INT32_LIMIT = 2 ** 31;
const UINT32_LIMIT = 2 ** 32;

function isSmallInteger(v: number): boolean {
  return Number.isInteger(v) && Math.abs(v) < INT32_LIMIT && !Object.is(v, -0);
}

/** `v` in units of 0.01 mm, or -1 if that does not represent `v` exactly. */
function centi(v: number): number {
  if (!(v >= 0) || v * 100 >= UINT32_LIMIT) return -1;
  const r = Math.round(v * 100);
  return r / 100 === v ? r : -1;
}

function checksum(bytes: ArrayLike<number>, length: number): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return h & 0xffff;
}

function writeVarint(out: number[], v: number): void {
  if (!Number.isInteger(v) || v < 0 || v >= UINT32_LIMIT) throw new RangeError("varint out of range");
  while (v >= 0x80) {
    out.push((v % 0x80) | 0x80);
    v = Math.floor(v / 0x80);
  }
  out.push(v);
}

function writeFloat64(out: number[], v: number): void {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, v, false);
  for (let i = 0; i < 8; i++) out.push(view.getUint8(i));
}

function toBase64Url(bytes: number[]): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(id: string): Uint8Array | null {
  // Canonical only: the last character must not carry bits that the decoded bytes drop.
  if (id.length % 4 === 1) return null;
  let bin: string;
  try {
    bin = atob(id.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return toBase64Url(Array.from(bytes)) === id ? bytes : null;
}

/** Encodes the parameters of a generated puzzle. Pass the resolved seed (`seedUsed`). */
export function encodeRef(p: PuzzleParams): string {
  if (p.nonDeterministic) throw new Error("encode the resolved seed, not a non-deterministic spec");
  const mm = [p.tileRadius, p.frame, p.frameCorner, p.panelDiameter];
  const seedFloat = !isSmallInteger(p.seed);
  const mmFloat = mm.some((v) => centi(v) < 0);
  let flags = SHAPES.indexOf(p.shape);
  if (flags < 0) throw new Error(`unknown tile shape ${p.shape}`);
  if (p.panelShape === "CIRCLE") flags |= 1 << 2;
  if (seedFloat) flags |= 1 << 3;
  if (mmFloat) flags |= 1 << 4;

  const out: number[] = [REF_VERSION, flags];
  if (seedFloat) writeFloat64(out, p.seed);
  else writeVarint(out, p.seed >= 0 ? 2 * p.seed : -2 * p.seed - 1);
  writeVarint(out, p.ncols);
  writeVarint(out, p.nrows);
  for (const v of mm) {
    if (mmFloat) writeFloat64(out, v);
    else writeVarint(out, centi(v));
  }
  writeVarint(out, p.minPieceSize);
  writeVarint(out, p.maxPieceSize);
  const sum = checksum(out, out.length);
  out.push(sum >>> 8, sum & 0xff);
  return toBase64Url(out);
}

/** Decodes an ID. Null if the format, version, checksum or a value range is not valid. */
export function decodeRef(id: string | null | undefined): PuzzleParams | null {
  if (!id || !ID_FORMAT.test(id)) return null;
  const b = fromBase64Url(id);
  if (!b || b.length < 4) return null;
  const body = b.length - 2;
  if (checksum(b, body) !== ((b[body] << 8) | b[body + 1])) return null;
  if (b[0] !== REF_VERSION) return null;
  const flags = b[1];
  if ((flags & 0b1110_0000) !== 0 || (flags & 0b11) > 2) return null;

  let pos = 2;
  const varint = (): number => {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      if (pos >= body) throw new RangeError("truncated");
      const x = b[pos++];
      v += (x & 0x7f) * 2 ** (7 * i);
      if ((x & 0x80) === 0) {
        if (v >= UINT32_LIMIT || (i > 0 && x === 0)) throw new RangeError("non-canonical varint");
        return v;
      }
    }
    throw new RangeError("varint too long");
  };
  const float64 = (): number => {
    if (body - pos < 8) throw new RangeError("truncated");
    const v = new DataView(b.buffer, b.byteOffset + pos, 8).getFloat64(0, false);
    pos += 8;
    return v;
  };

  try {
    let seed: number;
    if (flags & (1 << 3)) {
      seed = float64();
    } else {
      const z = varint();
      seed = z % 2 === 0 ? z / 2 : -(z + 1) / 2;
    }
    const ncols = varint();
    const nrows = varint();
    const mmFloat = (flags & (1 << 4)) !== 0;
    const mm = [0, 0, 0, 0].map(() => (mmFloat ? float64() : varint() / 100));
    const minPieceSize = varint();
    const maxPieceSize = varint();
    if (pos !== body || !Number.isFinite(seed) || mm.some((v) => !Number.isFinite(v))) return null;
    const [tileRadius, frame, frameCorner, panelDiameter] = mm;
    const panelShape: PanelShape = flags & (1 << 2) ? "CIRCLE" : "SQUARE";
    // The same limits as PuzzleSpec in the API.
    if (ncols < 2 || ncols > 250 || nrows < 2 || nrows > 250) return null;
    if (!(tileRadius > 0 && tileRadius <= 1000)) return null;
    if (!(frame >= 0 && frame <= 1000) || !(frameCorner >= 0 && frameCorner <= 1000)) return null;
    if (minPieceSize < 2 || maxPieceSize < minPieceSize || maxPieceSize > ncols * nrows) return null;
    if (!(panelDiameter > 0 && panelDiameter <= 2000)) return null;
    return {
      seed,
      nonDeterministic: false,
      ncols,
      nrows,
      tileRadius,
      frame,
      frameCorner,
      minPieceSize,
      maxPieceSize,
      shape: SHAPES[flags & 0b11],
      panelShape,
      panelDiameter,
    };
  } catch {
    return null;
  }
}

/** The public link that the QR code on the back of a puzzle opens. */
export const REF_BASE_URL = "https://craftedbyk.com/ref?";

export function refUrl(p: PuzzleParams): string {
  return REF_BASE_URL + encodeRef(p);
}
