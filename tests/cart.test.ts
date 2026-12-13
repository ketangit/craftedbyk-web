import { describe, expect, it } from "vitest";
import {
  MAX_QUANTITY,
  clampQuantity,
  findLine,
  formatPrice,
  sameChoice,
  withAddedQuantity,
} from "@/lib/cart";
import { DEFAULT_CHOICE, type CartLine, type CartView } from "@/lib/types";

const productLine: CartLine = {
  key: "a".repeat(32),
  kind: "product",
  productId: 1,
  name: "Dragon Classic",
  material: "BIRCH_PLY_COLORED",
  quantity: 2,
  unitPriceCents: 3500,
  customPuzzle: null,
  pieceCount: 36,
  unitsPerItem: 1,
  refId: null,
};

const coaster = { shape: "COASTER", size: null, difficulty: "EXPERT", seed: 99 } as const;

const customLine: CartLine = {
  key: "b".repeat(32),
  kind: "custom",
  productId: null,
  name: "Coaster set of 2, 120mm round, Expert, 19 pieces",
  material: "BIRCH_PLY",
  quantity: 1,
  unitPriceCents: 1100,
  customPuzzle: { ...coaster, nonDeterministic: false },
  pieceCount: 19,
  unitsPerItem: 2,
  refId: null,
};

const cart: CartView = { items: [productLine, customLine], itemCount: 3, subtotalCents: 8100 };

describe("cart helpers", () => {
  it("never finds a product line: each unit is a new line with its own seed", () => {
    expect(findLine(cart, { productId: 1, quantity: 1 })).toBeUndefined();
  });

  it("finds a custom line by choice and material", () => {
    expect(findLine(cart, { customPuzzle: coaster, material: "BIRCH_PLY", quantity: 1 })).toBe(customLine);
    expect(
      findLine(cart, { customPuzzle: coaster, material: "BIRCH_PLY_COLORED", quantity: 1 }),
    ).toBeUndefined();
    expect(
      findLine(cart, { customPuzzle: { ...coaster, seed: 100 }, material: "BIRCH_PLY", quantity: 1 }),
    ).toBeUndefined();
  });

  it("compares the preset, the difficulty and the seed", () => {
    expect(sameChoice(DEFAULT_CHOICE, { ...DEFAULT_CHOICE })).toBe(true);
    expect(sameChoice(DEFAULT_CHOICE, { ...DEFAULT_CHOICE, difficulty: "EASY" })).toBe(false);
    expect(sameChoice(DEFAULT_CHOICE, { ...DEFAULT_CHOICE, size: "SMALL" })).toBe(false);
    expect(sameChoice(DEFAULT_CHOICE, { ...DEFAULT_CHOICE, seed: 1 })).toBe(false);
  });

  it("adds to the existing quantity of a custom line, because PUT sets it", () => {
    const request = { customPuzzle: coaster, material: "BIRCH_PLY", quantity: 1 } as const;
    expect(withAddedQuantity(cart, request).quantity).toBe(2);
    expect(withAddedQuantity(cart, { ...request, material: "BIRCH_PLY_COLORED" }).quantity).toBe(1);
  });

  it("sends a product request unchanged, because PUT adds units", () => {
    expect(withAddedQuantity(cart, { productId: 1, quantity: 1 }).quantity).toBe(1);
  });

  it("caps the quantity at the API limit", () => {
    const full: CartView = { ...cart, items: [{ ...customLine, quantity: MAX_QUANTITY }] };
    const request = { customPuzzle: coaster, material: "BIRCH_PLY", quantity: 5 } as const;
    expect(withAddedQuantity(full, request).quantity).toBe(MAX_QUANTITY);
  });

  it("clamps typed quantities", () => {
    expect(clampQuantity(3.7)).toBe(3);
    expect(clampQuantity(-2)).toBe(0);
    expect(clampQuantity(999)).toBe(MAX_QUANTITY);
    expect(clampQuantity(Number.NaN)).toBe(0);
  });

  it("formats prices in USD", () => {
    expect(formatPrice(4900)).toBe("$49.00");
    expect(formatPrice(123456)).toBe("$1,234.56");
  });
});
