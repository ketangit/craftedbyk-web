import { act, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CartProvider, useCart } from "@/components/CartContext";
import type { CartLine, CartView } from "@/lib/types";

/** A tiny in-memory stand-in for the API's cart endpoints. */
function fakeServer() {
  const lines = new Map<string, CartLine>();
  const requests: string[] = [];
  let seed = 0;
  const view = (): CartView => {
    const items = [...lines.values()];
    return {
      items,
      itemCount: items.reduce((n, l) => n + l.quantity, 0),
      subtotalCents: items.reduce((n, l) => n + l.quantity * l.unitPriceCents, 0),
    };
  };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init = {}) => {
    const url = String(input);
    const method = init.method ?? "GET";
    requests.push(`${method} ${url}`);
    if (url === "/api/session") return new Response(null, { status: 204 });
    if (method === "PUT" && url === "/api/cart/items") {
      // Like the API: each catalog unit is a new line with its own seed.
      const body = JSON.parse(init.body as string) as { productId: number; quantity: number };
      for (let i = 0; i < body.quantity; i++) {
        const key = `p${body.productId}-${++seed}`;
        lines.set(key, {
          key,
          kind: "product",
          productId: body.productId,
          name: `Product ${body.productId}`,
          material: "BIRCH_PLY_COLORED",
          quantity: 1,
          unitPriceCents: 1000,
          customPuzzle: { shape: "SQUARE", size: "LARGE", difficulty: "HARD", seed },
          pieceCount: 10,
          unitsPerItem: 1,
          refId: `REF${seed}`,
        });
      }
    }
    const m = url.match(/^\/api\/cart\/items\/(.+)$/);
    if (m && method === "PATCH") {
      const line = lines.get(m[1])!;
      line.quantity = (JSON.parse(init.body as string) as { quantity: number }).quantity;
    }
    if (m && method === "DELETE") lines.delete(m[1]);
    if (url === "/api/cart" && method === "DELETE") lines.clear();
    return new Response(JSON.stringify(view()), { status: 200 });
  });
  return { requests };
}

type CartApi = ReturnType<typeof useCart>;
let api: CartApi;
const capture = (a: CartApi) => {
  api = a;
};

function Probe({ onApi }: { onApi: (a: CartApi) => void }) {
  const cart = useCart();
  useEffect(() => onApi(cart));
  return <span data-testid="count">{cart.loaded ? cart.cart.itemCount : "…"}</span>;
}

beforeEach(() => {
  document.cookie = "__Host-XSRF-TOKEN=t; path=/; secure";
});
afterEach(() => vi.restoreAllMocks());

describe("CartProvider", () => {
  it("loads the cart from the API and keeps nothing in localStorage", async () => {
    const { requests } = fakeServer();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    render(
      <CartProvider>
        <Probe onApi={capture} />
      </CartProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("count").textContent).toBe("0"));
    expect(requests).toEqual(["GET /api/cart"]);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("adds each product unit as its own line, one request at a time", async () => {
    const { requests } = fakeServer();
    render(
      <CartProvider>
        <Probe onApi={capture} />
      </CartProvider>,
    );
    await waitFor(() => expect(api.loaded).toBe(true));
    await act(async () => {
      await Promise.all([
        api.add({ productId: 1, quantity: 1 }),
        api.add({ productId: 1, quantity: 1 }),
      ]);
    });
    expect(screen.getByTestId("count").textContent).toBe("2");
    const puts = requests.filter((r) => r.startsWith("PUT"));
    expect(puts).toHaveLength(2);
    expect(api.cart.items).toHaveLength(2);
    expect(new Set(api.cart.items.map((l) => l.customPuzzle?.seed)).size).toBe(2);
  });

  it("removes a line when its quantity is set to 0", async () => {
    const { requests } = fakeServer();
    render(
      <CartProvider>
        <Probe onApi={capture} />
      </CartProvider>,
    );
    await waitFor(() => expect(api.loaded).toBe(true));
    await act(async () => {
      await api.add({ productId: 4, quantity: 1 });
      await api.setQuantity("p4-1", 0);
    });
    expect(requests).toContain("DELETE /api/cart/items/p4-1");
    expect(screen.getByTestId("count").textContent).toBe("0");
  });
});
