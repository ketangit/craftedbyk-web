import type {
  CartItemRequest,
  CartView,
  CustomerDetails,
  GenerateResponse,
  OpsGeometry,
  OpsMe,
  OpsOrder,
  OpsRef,
  OrderConfirmation,
  PreviewWidth,
  Product,
  PuzzleChoice,
  PuzzleParams,
  RefInfo,
} from "./types";

/**
 * Same-origin in production: the gateway Worker serves craftedbyk.com/api/*. `next dev` sets
 * NEXT_PUBLIC_API_BASE=http://localhost:8080 (.env.development), a different origin, so cookies
 * then need `credentials: "include"` (the API's `local` profile allows that origin).
 */
const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";
const CREDENTIALS: RequestCredentials = API_BASE ? "include" : "same-origin";

export const XSRF_COOKIE = "__Host-XSRF-TOKEN";
export const XSRF_HEADER = "X-XSRF-TOKEN";
export const TURNSTILE_HEADER = "X-Turnstile-Token";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** An API error: `code` is the API's `{"error": "..."}` value (for example `csrf`, `cart_empty`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const MESSAGES: Record<string, string> = {
  csrf: "Your session expired. Please try again.",
  turnstile_failed: "The bot check failed or expired. Please complete it again.",
  rate_limited: "Too many requests. Please wait a moment and try again.",
  cart_empty: "Your cart is empty.",
  session_required: "Your session expired. Please add the items to your cart again.",
  origin_not_allowed: "This request isn't allowed from this page.",
  unknown_product: "That product is no longer available.",
  order_not_found: "No order has that number. Orders are kept in memory until Milestone 2: use the puzzle link instead.",
  seed_required: "This puzzle has no fixed seed.",
  forbidden: "You are not signed in as an operator.",
  ops_sign_in: "Your operator sign-in ended. Sign in again.",
  invalid_ref: "This puzzle link isn't valid.",
  ref_not_found: "This ref ID isn't valid.",
  unknown_preset: "That shape and size isn't available.",
  difficulty_not_available: "That difficulty isn't available for this shape.",
  invalid_seed: "The seed code must be a whole number.",
  unknown_material: "That material isn't available.",
  no_pieces: "These settings make no pieces.",
};

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

let refreshing: Promise<void> | null = null;

/**
 * GET /api/session makes the API set the __Host-XSRF-TOKEN cookie (it creates no session).
 * Concurrent callers share one in-flight request.
 */
function refreshCsrf(): Promise<void> {
  refreshing ??= fetch(`${API_BASE}/api/session`, { credentials: CREDENTIALS, cache: "no-store" })
    .then(() => undefined)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function csrfToken(): Promise<string | null> {
  let token = readCookie(XSRF_COOKIE);
  if (!token) {
    await refreshCsrf();
    token = readCookie(XSRF_COOKIE);
  }
  return token;
}

async function errorCode(res: Response): Promise<string | null> {
  try {
    const body: unknown = await res.clone().json();
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
      return body.error;
    }
  } catch {
    /* not JSON */
  }
  return null;
}

/**
 * The one way to call the API. Sends cookies, and on every non-GET request the CSRF header
 * (double-submit: the value of the __Host-XSRF-TOKEN cookie). A `403 {"error":"csrf"}` gets one
 * refresh (GET /api/session) and one retry. The CSRF check runs before Turnstile, so a retried
 * request's Turnstile token hasn't been spent.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const unsafe = !SAFE_METHODS.has(method);

  const send = async (): Promise<Response> => {
    const headers = new Headers(init.headers);
    if (unsafe) {
      const token = await csrfToken();
      if (token) headers.set(XSRF_HEADER, token);
    }
    return fetch(`${API_BASE}${path}`, {
      ...init,
      method,
      headers,
      credentials: CREDENTIALS,
      cache: "no-store",
    });
  };

  const res = await send();
  if (unsafe && res.status === 403 && (await errorCode(res)) === "csrf") {
    await refreshCsrf();
    return send();
  }
  return res;
}

async function ensureOk(res: Response): Promise<Response> {
  if (res.ok) return res;
  const code = await errorCode(res);
  const message = (code && MESSAGES[code]) ?? code ?? `Request failed (${res.status})`;
  throw new ApiError(res.status, code, message);
}

async function json<T>(res: Response): Promise<T> {
  return (await (await ensureOk(res)).json()) as T;
}

function jsonBody(body: unknown, extra: Record<string, string> = {}): RequestInit {
  return {
    headers: { "Content-Type": "application/json", ...extra },
    body: JSON.stringify(body),
  };
}

// Puzzles

/** Generates a preset puzzle. The API refuses raw generator parameters here. */
export async function generatePuzzle(choice: PuzzleChoice): Promise<GenerateResponse> {
  return json(await apiFetch("/api/puzzle/generate", { method: "POST", ...jsonBody(choice) }));
}

/** URL of the watermarked preview PNG. The API and the gateway cache it for a year. */
export function previewUrl(refId: string, width: PreviewWidth): string {
  return `${API_BASE}/api/puzzle/preview/${encodeURIComponent(refId)}.png?w=${width}`;
}

/** The watermarked PNG as a file, for "Save image". */
export async function previewBlob(refId: string): Promise<Blob> {
  const res = await apiFetch(`/api/puzzle/preview/${encodeURIComponent(refId)}.png?w=1200`);
  return (await ensureOk(res)).blob();
}

export async function getRefInfo(refId: string): Promise<RefInfo> {
  return json(await apiFetch(`/api/puzzle/ref/${encodeURIComponent(refId)}`));
}

// Laser operator (/ops). The API's Google sign-in protects these paths (cookie __Host-ck_ops).

/** True if the API refused an operator request because there is no valid operator session. */
export function isOpsSignIn(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401 && err.code === "ops_sign_in";
}

/** The sign-in starts with a full-page navigation: the API redirects to Google and back to /ops. */
export function opsLoginUrl(): string {
  return `${API_BASE}/api/ops/login`;
}

/** The signed-in operator, or null if there is no valid operator session. */
export async function getOpsMe(): Promise<OpsMe | null> {
  try {
    return await json<OpsMe>(await apiFetch("/api/ops/me"));
  } catch (err) {
    if (isOpsSignIn(err)) return null;
    throw err;
  }
}

/** Deletes the operator session cookie. */
export async function opsLogout(): Promise<void> {
  const res = await apiFetch("/api/ops/logout", { method: "POST" });
  if (res.status === 401) return; // already signed out
  await ensureOk(res);
}

export async function getOpsRef(refId: string): Promise<OpsRef> {
  return json(await apiFetch(`/api/ops/ref/${encodeURIComponent(refId)}`));
}

/** Piece and frame paths, and the ref ID, for the operator preview. */
export async function opsGeometry(params: PuzzleParams): Promise<OpsGeometry> {
  return json(await apiFetch("/api/ops/puzzle/geometry", { method: "POST", ...jsonBody(params) }));
}

export async function getOpsOrder(ref: string): Promise<OpsOrder> {
  return json(await apiFetch(`/api/ops/orders/${encodeURIComponent(ref)}`));
}

/** One LightBurn-ready SVG: colored pieces, the mirrored QR code of the /ref link, cut lines. */
export async function opsPuzzleSvg(params: PuzzleParams): Promise<Blob> {
  const res = await apiFetch("/api/ops/puzzle.svg", { method: "POST", ...jsonBody(params) });
  return (await ensureOk(res)).blob();
}

// Catalog

export async function fetchProducts(): Promise<Product[]> {
  return json(await apiFetch("/api/products"));
}

export async function fetchProduct(id: number): Promise<Product> {
  return json(await apiFetch(`/api/products/${encodeURIComponent(String(id))}`));
}

// Cart (server-side, keyed to the __Host-ck_session cookie)

export async function getCart(): Promise<CartView> {
  return json(await apiFetch("/api/cart"));
}

/** Sets the line's quantity (creates the line, and the session, if needed). */
export async function putCartItem(item: CartItemRequest): Promise<CartView> {
  return json(await apiFetch("/api/cart/items", { method: "PUT", ...jsonBody(item) }));
}

export async function setCartQuantity(key: string, quantity: number): Promise<CartView> {
  return json(
    await apiFetch(`/api/cart/items/${encodeURIComponent(key)}`, {
      method: "PATCH",
      ...jsonBody({ quantity }),
    }),
  );
}

export async function removeCartItem(key: string): Promise<CartView> {
  return json(
    await apiFetch(`/api/cart/items/${encodeURIComponent(key)}`, { method: "DELETE" }),
  );
}

export async function clearCart(): Promise<CartView> {
  return json(await apiFetch("/api/cart", { method: "DELETE" }));
}

// Orders

/** Orders the session's cart. Needs a fresh Turnstile token. The API rotates the session. */
export async function createOrder(
  customer: CustomerDetails,
  turnstileToken: string,
): Promise<OrderConfirmation> {
  return json(
    await apiFetch("/api/orders", {
      method: "POST",
      ...jsonBody(customer, { [TURNSTILE_HEADER]: turnstileToken }),
    }),
  );
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
