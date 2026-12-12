import { describe, expect, it } from "vitest";
import { paramsFromQuery, parseOpsInput, refIdFromSearch } from "@/lib/deeplink";
import { DEFAULT_PARAMS } from "@/lib/types";

/** A ref ID v2 made by the API with its public local test key. */
const ID = "AgF9K1Vuz6s7MMBmlhF7old3VUn1qZpALDBDMidcfG4h6-hKJi_Zi3ZJiGfTPsA";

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
    "reads the ref ID in %s (the API reads the parameters)",
    (text) => {
      expect(parseOpsInput(text)).toEqual({ kind: "ref", refId: ID });
    },
  );

  it("reads a designer deep link", () => {
    const parsed = parseOpsInput("https://craftedbyk.com/designer?seed=99&ncols=10");
    expect(parsed).toEqual({
      kind: "designer",
      params: { ...DEFAULT_PARAMS, seed: 99, ncols: 10 },
    });
  });

  it.each(["", "hello", "https://craftedbyk.com/shop", "/ref?broken", "/designer?ncols=3", "x".repeat(30)])(
    "rejects %s",
    (text) => {
      expect(parseOpsInput(text)).toBeNull();
    },
  );
});
