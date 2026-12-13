import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiFetch,
  createOrder,
  getOpsOrder,
  getOpsRef,
  getRefInfo,
  opsGeometry,
  opsPuzzleSvg,
  previewUrl,
  generatePuzzle,
  getCart,
  putCartItem,
  readCookie,
} from "@/lib/api";
import { DEFAULT_CHOICE, DEFAULT_PARAMS, type CustomerDetails } from "@/lib/types";

const CUSTOMER: CustomerDetails = {
  customerName: "Ada",
  email: "ada@example.com",
  addressLine: "1 Way",
  city: "London",
  postalCode: "N1",
  country: "GB",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function setCookie(value: string | null) {
  document.cookie =
    value === null
      ? "__Host-XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; secure"
      : `__Host-XSRF-TOKEN=${value}; path=/; secure`;
}

type Call = { url: string; init: RequestInit; headers: Headers };

/** Mocks fetch with a queue of responses (or functions producing them) and records calls. */
function mockFetch(...responses: Array<Response | (() => Response)>) {
  const calls: Call[] = [];
  const spy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init = {}) => {
      calls.push({
        url: String(input),
        init,
        headers: new Headers(init.headers),
      });
      const next = responses.shift();
      if (!next) throw new Error(`unexpected fetch ${String(input)}`);
      return typeof next === "function" ? next() : next;
    });
  return { calls, spy };
}

beforeEach(() => setCookie("token-1"));

afterEach(() => {
  vi.restoreAllMocks();
  setCookie(null);
});

describe("apiFetch", () => {
  it("sends cookies same-origin and no CSRF header on GET", async () => {
    const { calls } = mockFetch(json([]));
    await apiFetch("/api/products");
    expect(calls[0].url).toBe("/api/products");
    expect(calls[0].init.credentials).toBe("same-origin");
    expect(calls[0].headers.has("X-XSRF-TOKEN")).toBe(false);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])(
    "sends the CSRF cookie value as a header on %s",
    async (method) => {
      const { calls } = mockFetch(json({}));
      await apiFetch("/api/cart", { method });
      expect(calls[0].headers.get("X-XSRF-TOKEN")).toBe("token-1");
      expect(calls[0].init.credentials).toBe("same-origin");
    },
  );

  it("fetches /api/session first when there is no CSRF cookie yet", async () => {
    setCookie(null);
    const { calls } = mockFetch(() => {
      setCookie("fresh");
      return new Response(null, { status: 204 });
    }, json({}));
    await apiFetch("/api/cart/items", { method: "PUT" });
    expect(calls.map((c) => c.url)).toEqual([
      "/api/session",
      "/api/cart/items",
    ]);
    expect(calls[1].headers.get("X-XSRF-TOKEN")).toBe("fresh");
  });

  it("shares one /api/session call between concurrent requests", async () => {
    setCookie(null);
    const calls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      calls.push(url);
      if (url === "/api/session") {
        await new Promise((r) => setTimeout(r, 5));
        setCookie("shared");
        return new Response(null, { status: 204 });
      }
      return json({});
    });
    await Promise.all(
      [1, 2, 3].map(() => apiFetch("/api/puzzle/generate", { method: "POST" })),
    );
    expect(calls.filter((u) => u === "/api/session")).toHaveLength(1);
    expect(calls.filter((u) => u === "/api/puzzle/generate")).toHaveLength(3);
  });

  it("on 403 csrf refreshes the token once and retries", async () => {
    const { calls } = mockFetch(
      json({ error: "csrf" }, 403),
      () => {
        setCookie("token-2");
        return new Response(null, { status: 204 });
      },
      json({ ok: true }),
    );
    const res = await apiFetch("/api/orders", {
      method: "POST",
      headers: { "X-Turnstile-Token": "t" },
    });
    expect(res.status).toBe(200);
    expect(calls.map((c) => c.url)).toEqual([
      "/api/orders",
      "/api/session",
      "/api/orders",
    ]);
    expect(calls[2].headers.get("X-XSRF-TOKEN")).toBe("token-2");
    expect(calls[2].headers.get("X-Turnstile-Token")).toBe("t");
  });

  it("retries at most once", async () => {
    const { calls } = mockFetch(
      json({ error: "csrf" }, 403),
      new Response(null, { status: 204 }),
      json({ error: "csrf" }, 403),
    );
    const res = await apiFetch("/api/cart", { method: "DELETE" });
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(3);
  });

  it("doesn't retry other 403s", async () => {
    const { calls } = mockFetch(json({ error: "turnstile_failed" }, 403));
    const res = await apiFetch("/api/orders", { method: "POST" });
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(1);
  });
});

describe("api client", () => {
  it("POSTs the preset choice as JSON, with no generator parameters", async () => {
    const { calls } = mockFetch(json({ seedUsed: 42, refId: "x" }));
    await generatePuzzle(DEFAULT_CHOICE);
    expect(calls[0].url).toBe("/api/puzzle/generate");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(calls[0].init.body as string)).toEqual(DEFAULT_CHOICE);
  });

  it("builds the preview URL and reads ref info with GET", async () => {
    expect(previewUrl("Ab_-9", 480)).toBe(
      "/api/puzzle/preview/Ab_-9.png?w=480",
    );
    const { calls } = mockFetch(
      json({
        pieceCount: 5,
        widthMm: 108,
        heightMm: 108,
        panelShape: "SQUARE",
      }),
    );
    expect((await getRefInfo("Ab_-9")).pieceCount).toBe(5);
    expect(calls[0].url).toBe("/api/puzzle/ref/Ab_-9");
    expect(calls[0].init.method).toBe("GET");
  });

  it("maps invalid_ref to a message", async () => {
    mockFetch(json({ error: "invalid_ref" }, 400));
    const err = await getRefInfo("bad").catch((e: unknown) => e);
    expect((err as ApiError).code).toBe("invalid_ref");
    expect((err as ApiError).message).toMatch(/isn't valid/);
  });

  it("calls the operator ref and geometry endpoints", async () => {
    const { calls } = mockFetch(
      json({
        refId: "r",
        refUrl: "https://craftedbyk.com/ref?r",
        params: DEFAULT_PARAMS,
      }),
      json({
        refId: "r",
        refUrl: "u",
        widthMm: 1,
        heightMm: 1,
        pieceCount: 1,
        piecePaths: [],
        framePath: "",
      }),
    );
    expect((await getOpsRef("r")).params.ncols).toBe(DEFAULT_PARAMS.ncols);
    expect((await opsGeometry(DEFAULT_PARAMS)).refId).toBe("r");
    expect(calls[0].url).toBe("/api/ops/ref/r");
    expect(calls[1].url).toBe("/api/ops/puzzle/geometry");
    expect(calls[1].init.method).toBe("POST");
  });

  it("maps API error codes to messages and keeps the code", async () => {
    mockFetch(json({ error: "rate_limited" }, 429));
    const err = await generatePuzzle(DEFAULT_CHOICE).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe("rate_limited");
    expect((err as ApiError).status).toBe(429);
    expect((err as ApiError).message).toMatch(/too many requests/i);
  });

  it("surfaces unknown error strings as they are", async () => {
    mockFetch(json({ error: "quantity must be less than or equal to 50" }, 400));
    await expect(generatePuzzle(DEFAULT_CHOICE)).rejects.toThrow(
      "quantity must be less than or equal to 50",
    );
  });

  it("maps the preset errors to messages", async () => {
    mockFetch(json({ error: "difficulty_not_available" }, 400));
    await expect(generatePuzzle(DEFAULT_CHOICE)).rejects.toThrow(/difficulty isn't available/);
  });

  it("places an order with only the customer details and a Turnstile token", async () => {
    const { calls } = mockFetch(
      json({
        orderRef: "ref-7",
        status: "PENDING_PAYMENT",
        totalCents: 9800,
        itemCount: 1,
      }),
    );
    const confirmation = await createOrder(CUSTOMER, "turnstile-token");
    expect(confirmation.orderRef).toBe("ref-7");
    expect(calls[0].url).toBe("/api/orders");
    expect(calls[0].headers.get("X-Turnstile-Token")).toBe("turnstile-token");
    expect(calls[0].headers.get("X-XSRF-TOKEN")).toBe("token-1");
    const body = JSON.parse(calls[0].init.body as string);
    expect(Object.keys(body).sort()).toEqual(Object.keys(CUSTOMER).sort());
  });

  it("gets the operator SVG with the CSRF header and no Turnstile", async () => {
    const { calls } = mockFetch(new Response("<svg/>", { status: 200 }));
    const blob = await opsPuzzleSvg(DEFAULT_PARAMS);
    expect(await blob.text()).toBe("<svg/>");
    expect(calls[0].url).toBe("/api/ops/puzzle.svg");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].headers.get("X-XSRF-TOKEN")).toBe("token-1");
    expect(calls[0].headers.has("X-Turnstile-Token")).toBe(false);
    expect(JSON.parse(calls[0].init.body as string)).toEqual(DEFAULT_PARAMS);
  });

  it("reads an order for the operator and explains a lost order", async () => {
    const { calls } = mockFetch(
      new Response(JSON.stringify({ error: "order_not_found" }), {
        status: 404,
        headers: { "content-type": "application/json" },
      }),
    );
    await expect(getOpsOrder("abc/def")).rejects.toThrow(/puzzle link/);
    expect(calls[0].url).toBe("/api/ops/orders/abc%2Fdef");
  });

  it("reads and writes the server cart", async () => {
    const view = { items: [], itemCount: 0, subtotalCents: 0 };
    const { calls } = mockFetch(json(view), json(view));
    await getCart();
    await putCartItem({ productId: 3, quantity: 2 });
    expect(calls[0].url).toBe("/api/cart");
    expect(calls[1].url).toBe("/api/cart/items");
    expect(calls[1].init.method).toBe("PUT");
    expect(JSON.parse(calls[1].init.body as string)).toEqual({
      productId: 3,
      quantity: 2,
    });
  });
});

describe("readCookie", () => {
  it("finds a cookie among others and decodes it", () => {
    document.cookie = "other=1; path=/";
    setCookie("a%2Fb");
    expect(readCookie("__Host-XSRF-TOKEN")).toBe("a/b");
    expect(readCookie("missing")).toBeNull();
  });
});

describe("operator sign-in", () => {
  it("getOpsMe returns the operator, or null on 401 ops_sign_in", async () => {
    const { getOpsMe } = await import("@/lib/api");
    const { calls } = mockFetch(
      json({
        email: "ketan@craftedbyk.com",
        expiresAt: "2026-12-12T11:00:00Z",
      }),
      json({ error: "ops_sign_in" }, 401),
    );
    expect(await getOpsMe()).toEqual({
      email: "ketan@craftedbyk.com",
      expiresAt: "2026-12-12T11:00:00Z",
    });
    expect(await getOpsMe()).toBeNull();
    expect(calls[0].url).toBe("/api/ops/me");
    expect(calls[0].init.credentials).toBe("same-origin");
  });

  it("getOpsMe throws other errors", async () => {
    const { getOpsMe } = await import("@/lib/api");
    mockFetch(json({ error: "rate_limited" }, 429));
    await expect(getOpsMe()).rejects.toBeInstanceOf(ApiError);
  });

  it("opsLogout posts with the CSRF header and accepts 204 or 401", async () => {
    const { opsLogout } = await import("@/lib/api");
    const { calls } = mockFetch(
      new Response(null, { status: 204 }),
      json({ error: "ops_sign_in" }, 401),
    );
    await opsLogout();
    await opsLogout();
    expect(calls[0].url).toBe("/api/ops/logout");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].headers.get("X-XSRF-TOKEN")).toBe("token-1");
  });

  it("isOpsSignIn matches only 401 ops_sign_in; the login URL is same-origin", async () => {
    const { isOpsSignIn, opsLoginUrl } = await import("@/lib/api");
    mockFetch(json({ error: "ops_sign_in" }, 401));
    const err = await getOpsRef("x").catch((e: unknown) => e);
    expect(isOpsSignIn(err)).toBe(true);
    expect((err as Error).message).toMatch(/Sign in again/);
    expect(isOpsSignIn(new ApiError(403, "forbidden", "x"))).toBe(false);
    expect(opsLoginUrl()).toBe("/api/ops/login");
  });
});
