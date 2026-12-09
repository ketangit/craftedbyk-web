import { describe, expect, it } from "vitest";
import { paramsFromQuery, parseOpsInput, refIdFromSearch } from "@/lib/deeplink";
import { encodeRef } from "@/lib/refcode";
import { DEFAULT_PARAMS } from "@/lib/types";

const ID = encodeRef({ ...DEFAULT_PARAMS, seed: 2468, panelShape: "CIRCLE" });

describe("refIdFromSearch", () => {
  it("reads the QR form and the id= form", () => {
    expect(refIdFromSearch(`?${ID}`)).toBe(ID);
    expect(refIdFromSearch(`?id=${ID}`)).toBe(ID);
    expect(refIdFromSearch(`${ID}&utm=x`)).toBe(ID);
    expect(refIdFromSearch("")).toBe("");
  });
});

describe("paramsFromQuery", () => {
  it("keeps the defaults for unknown values and reads pieceWidth", () => {
    const p = paramsFromQuery("seed=7&pieceWidth=10&shape=NOPE&panelShape=CIRCLE");
    expect(p).toEqual({ ...DEFAULT_PARAMS, seed: 7, tileRadius: 5, panelShape: "CIRCLE" });
  });
});

describe("parseOpsInput", () => {
  it("reads an order number", () => {
    expect(parseOpsInput("  AbCdEfGhIjKlMnOpQrStUv ")).toEqual({
      kind: "order",
      orderRef: "AbCdEfGhIjKlMnOpQrStUv",
    });
  });

  it.each([ID, `https://craftedbyk.com/ref?${ID}`, `/ref?id=${ID}`, `/ref.html?${ID}`])(
    "reads the puzzle link %s",
    (text) => {
      const parsed = parseOpsInput(text);
      expect(parsed?.kind).toBe("puzzle");
      expect(parsed?.kind === "puzzle" && parsed.params.seed).toBe(2468);
    },
  );

  it("reads a designer deep link", () => {
    const parsed = parseOpsInput("https://craftedbyk.com/designer?seed=99&ncols=10");
    expect(parsed).toEqual({
      kind: "puzzle",
      source: "designer",
      params: { ...DEFAULT_PARAMS, seed: 99, ncols: 10 },
    });
  });

  it.each(["", "hello", "https://craftedbyk.com/shop", "/ref?broken", "/designer?ncols=3"])(
    "rejects %s",
    (text) => {
      expect(parseOpsInput(text)).toBeNull();
    },
  );
});
