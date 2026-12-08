import type { CartItemRequest, CartLine, CartView, PuzzleParams } from "./types";

/**
 * Pure cart helpers (unit-tested). The cart itself lives on the server (GET/PUT/PATCH/DELETE
 * /api/cart…), keyed to the session cookie; the API computes line keys and prices.
 */

/** The API's per-line quantity cap (CartItemRequest @Max(50)). */
export const MAX_QUANTITY = 50;

/** The spec fields that make two custom puzzles the same puzzle. */
const SPEC_FIELDS = [
  "seed",
  "ncols",
  "nrows",
  "tileRadius",
  "frame",
  "frameCorner",
  "minPieceSize",
  "maxPieceSize",
  "shape",
  "panelShape",
  "panelDiameter",
] as const satisfies ReadonlyArray<keyof PuzzleParams>;

export function sameSpec(a: PuzzleParams, b: PuzzleParams): boolean {
  return SPEC_FIELDS.every((f) => a[f] === b[f]);
}

/** The cart line that `request` would update, if the cart already has it. */
export function findLine(cart: CartView, request: CartItemRequest): CartLine | undefined {
  if ("productId" in request) {
    return cart.items.find((l) => l.kind === "product" && l.productId === request.productId);
  }
  return cart.items.find(
    (l) =>
      l.kind === "custom" &&
      l.material === request.material &&
      l.customSpec !== null &&
      sameSpec(l.customSpec, request.customSpec),
  );
}

/**
 * PUT sets a line's quantity, so "add to cart" sends the existing quantity plus the new one,
 * capped at MAX_QUANTITY.
 */
export function withAddedQuantity(cart: CartView, request: CartItemRequest): CartItemRequest {
  const existing = findLine(cart, request)?.quantity ?? 0;
  return { ...request, quantity: Math.min(existing + request.quantity, MAX_QUANTITY) };
}

/** Clamps a quantity typed by the user: whole numbers 0 to MAX_QUANTITY (0 removes the line). */
export function clampQuantity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(Math.trunc(value), 0), MAX_QUANTITY);
}

export function formatPrice(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}
