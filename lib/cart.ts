import type { CartItemRequest, CartLine, CartView, PuzzleChoice } from "./types";

/**
 * Pure cart helpers (unit-tested). The cart itself lives on the server (GET/PUT/PATCH/DELETE
 * /api/cart…), keyed to the session cookie; the API computes line keys and prices.
 */

/** The API's per-line quantity cap (CartItemRequest @Max(50)). */
export const MAX_QUANTITY = 50;

/** Two custom puzzles are the same puzzle when the preset, the difficulty and the seed are equal. */
export function sameChoice(a: PuzzleChoice, b: PuzzleChoice): boolean {
  return (
    a.shape === b.shape &&
    (a.size ?? null) === (b.size ?? null) &&
    a.difficulty === b.difficulty &&
    a.seed === b.seed
  );
}

/**
 * The cart line that `request` would update, if the cart already has it. A catalog product never
 * updates a line: each unit is a new line with its own seed.
 */
export function findLine(cart: CartView, request: CartItemRequest): CartLine | undefined {
  if ("productId" in request) return undefined;
  return cart.items.find(
    (l) =>
      l.kind === "custom" &&
      l.material === request.material &&
      l.customPuzzle !== null &&
      sameChoice(l.customPuzzle, request.customPuzzle),
  );
}

/**
 * For a custom puzzle, PUT sets a line's quantity, so "add to cart" sends the existing quantity
 * plus the new one, capped at MAX_QUANTITY. For a catalog product, PUT adds units, so the request
 * goes unchanged.
 */
export function withAddedQuantity(cart: CartView, request: CartItemRequest): CartItemRequest {
  if ("productId" in request) return request;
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
