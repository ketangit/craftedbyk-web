import { describe, expect, it } from "vitest";
import {
  choiceFromQuery,
  designerLink,
  normalizeChoice,
  paramsFromQuery,
  parseOpsInput,
  refIdFromLocation,
  refIdFromSearch,
} from "@/lib/deeplink";
import { DEFAULT_CHOICE, DEFAULT_PARAMS } from "@/lib/types";

/** A ref ID made by the API with its public local test key (Square Small, Easy, seed 7). */
const ID = "YWXJPD4CMJ3LDBKNAICP347RRE";

describe("refIdFromLocation", () => {
  it("reads the fragment that /r/<id> redirects to, else the query", () => {
    expect(refIdFromLocation("", `#${ID}`)).toBe(ID);
    expect(refIdFromLocation("", `#${ID.toLowerCase()}`)).toBe(ID);
    expect(refIdFromLocation(`?id=${ID}`, "")).toBe(ID);
    expect(refIdFromLocation("?id=OTHER", `#${ID}`)).toBe(ID);
    expect(refIdFromLocation("", "")).toBe("");
  });
});

describe("refIdFromSearch", () => {
  it("reads the QR form and the id= form", () => {
    expect(refIdFromSearch(`?${ID}`)).toBe(ID);
    expect(refIdFromSearch(`?id=${ID}`)).toBe(ID);
    expect(refIdFromSearch(`${ID}&utm=x`)).toBe(ID);
    expect(refIdFromSearch(`?${ID.toLowerCase()}`)).toBe(ID);
    expect(refIdFromSearch("")).toBe("");
  });
});

describe("choiceFromQuery", () => {
  it("reads a preset link, not case sensitive", () => {
    expect(choiceFromQuery("shape=rectangle&size=Medium&difficulty=EXPERT&seed=77")).toEqual({
      shape: "RECTANGLE",
      size: "MEDIUM",
      difficulty: "EXPERT",
      seed: 77,
    });
  });

  it("uses the defaults for missing or unknown values", () => {
    expect(choiceFromQuery("")).toEqual(DEFAULT_CHOICE);
    expect(choiceFromQuery("shape=hexagon&difficulty=insane&seed=abc")).toEqual(DEFAULT_CHOICE);
  });

  it("gives the coaster no size and only Expert", () => {
    expect(choiceFromQuery("shape=coaster&size=large&difficulty=easy&seed=5")).toEqual({
      shape: "COASTER",
      size: null,
      difficulty: "EXPERT",
      seed: 5,
    });
  });

  it("makes a link that reads back to the same choice", () => {
    const c = { shape: "SQUARE", size: "SMALL", difficulty: "EASY", seed: 123 } as const;
    expect(designerLink(c)).toBe("/designer?shape=square&size=small&difficulty=easy&seed=123");
    expect(choiceFromQuery(designerLink(c).split("?")[1])).toEqual(c);
  });
});

describe("normalizeChoice", () => {
  it("moves to a size that the shape has", () => {
    expect(normalizeChoice({ ...DEFAULT_CHOICE, shape: "RECTANGLE", size: "SMALL" }).size).toBe("LARGE");
    expect(normalizeChoice({ ...DEFAULT_CHOICE, shape: "SQUARE", size: null }).size).toBe("LARGE");
  });

  it("keeps the seed a whole number from 0 to 99,999,999", () => {
    expect(normalizeChoice({ ...DEFAULT_CHOICE, seed: 12.9 }).seed).toBe(12);
    expect(normalizeChoice({ ...DEFAULT_CHOICE, seed: -4 }).seed).toBe(0);
    expect(normalizeChoice({ ...DEFAULT_CHOICE, seed: 1e12 }).seed).toBe(99_999_999);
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

  it.each([
    ID,
    ID.toLowerCase(),
    `HTTPS://CRAFTEDBYK.COM/R/${ID}`,
    `https://craftedbyk.com/r/${ID}`,
    `/r/${ID.toLowerCase()}`,
    `https://craftedbyk.com/ref?${ID}`,
    `/ref?id=${ID}`,
    `/ref.html?${ID}`,
    `https://craftedbyk.com/ref#${ID}`,
  ])(
    "reads the ref ID in %s (the API reads the parameters)",
    (text) => {
      expect(parseOpsInput(text)).toEqual({ kind: "ref", refId: ID });
    },
  );

  it("reads an old designer link with raw parameters", () => {
    const parsed = parseOpsInput("https://craftedbyk.com/designer?seed=99&ncols=10");
    expect(parsed).toEqual({
      kind: "designer",
      params: { ...DEFAULT_PARAMS, seed: 99, ncols: 10 },
    });
  });

  it("reads a preset designer link", () => {
    expect(parseOpsInput("/designer?shape=coaster&seed=8")).toEqual({
      kind: "preset",
      choice: { shape: "COASTER", size: null, difficulty: "EXPERT", seed: 8 },
    });
  });

  it.each([
    "",
    "hello",
    "https://craftedbyk.com/shop",
    "/ref?broken",
    "/r/broken",
    `/r/${ID}/x`,
    "/designer?ncols=3",
    "x".repeat(30),
    "AgF9K1Vuz6s7MMBmlhF7old3VUn1qZpALDBDMidcfG4h6-hKJi_Zi3ZJiGfTPsA",
  ])(
    "rejects %s",
    (text) => {
      expect(parseOpsInput(text)).toBeNull();
    },
  );
});
