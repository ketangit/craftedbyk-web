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
};

const cart: CartView = { items: [productLine, customLine], itemCount: 3, subtotalCents: 8100 };

describe("cart helpers", () => {
  it("finds a product line by product id", () => {
    expect(findLine(cart, { productId: 1, quantity: 1 })).toBe(productLine);
    expect(findLine(cart, { productId: 2, quantity: 1 })).toBeUndefined();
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

  it("adds to the existing quantity, because PUT sets it", () => {
    expect(withAddedQuantity(cart, { productId: 1, quantity: 1 }).quantity).toBe(3);
    expect(withAddedQuantity(cart, { productId: 9, quantity: 1 }).quantity).toBe(1);
  });

  it("caps the quantity at the API limit", () => {
    const full: CartView = { ...cart, items: [{ ...productLine, quantity: MAX_QUANTITY }] };
    expect(withAddedQuantity(full, { productId: 1, quantity: 5 }).quantity).toBe(MAX_QUANTITY);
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
