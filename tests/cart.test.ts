import { describe, expect, it } from "vitest";
import {
  MAX_QUANTITY,
  clampQuantity,
  findLine,
  formatPrice,
  sameSpec,
  withAddedQuantity,
} from "@/lib/cart";
import { DEFAULT_PARAMS, type CartLine, type CartView } from "@/lib/types";

const productLine: CartLine = {
  key: "a".repeat(32),
  kind: "product",
  productId: 1,
  name: "Dragon Classic",
  material: "BIRCH_PLY",
  quantity: 2,
  unitPriceCents: 4900,
  customSpec: null,
  pieceCount: 120,
};

const customLine: CartLine = {
  key: "b".repeat(32),
  kind: "custom",
  productId: null,
  name: "Custom puzzle",
  material: "WALNUT",
  quantity: 1,
  unitPriceCents: 7300,
  customSpec: { ...DEFAULT_PARAMS, seed: 99 },
  pieceCount: 80,
};

const cart: CartView = { items: [productLine, customLine], itemCount: 3, subtotalCents: 17100 };

describe("cart helpers", () => {
  it("finds a product line by product id", () => {
    expect(findLine(cart, { productId: 1, quantity: 1 })).toBe(productLine);
    expect(findLine(cart, { productId: 2, quantity: 1 })).toBeUndefined();
  });

  it("finds a custom line by spec and material", () => {
    const spec = { ...DEFAULT_PARAMS, seed: 99 };
    expect(findLine(cart, { customSpec: spec, material: "WALNUT", quantity: 1 })).toBe(customLine);
    expect(findLine(cart, { customSpec: spec, material: "BIRCH_PLY", quantity: 1 })).toBeUndefined();
    expect(
      findLine(cart, { customSpec: { ...spec, ncols: 21 }, material: "WALNUT", quantity: 1 }),
    ).toBeUndefined();
  });

  it("ignores fields that don't change the puzzle", () => {
    expect(sameSpec(DEFAULT_PARAMS, { ...DEFAULT_PARAMS, nonDeterministic: true })).toBe(true);
    expect(sameSpec(DEFAULT_PARAMS, { ...DEFAULT_PARAMS, panelShape: "CIRCLE" })).toBe(false);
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
