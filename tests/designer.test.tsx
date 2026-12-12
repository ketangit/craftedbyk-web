import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CartProvider } from "@/components/CartContext";
import { DEFAULT_PARAMS } from "@/lib/types";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("seed=7") }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));

const requests: Array<{ url: string; method: string; body?: string }> = [];

beforeEach(() => {
  requests.length = 0;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init = {}) => {
    const url = String(input);
    requests.push({ url, method: init.method ?? "GET", body: init.body as string | undefined });
    if (url === "/api/cart") return Response.json({ items: [], itemCount: 0, subtotalCents: 0 });
    if (url === "/api/session") return new Response(null, { status: 204 });
    if (url === "/api/puzzle/generate") {
      return Response.json({
        seedUsed: 7,
        widthMm: 252,
        heightMm: 252,
        pieceCount: 1,
        refId: "AgF9K1Vuz6s7MMBmlhF7old3VUn1qZpALDBDMidcfG4h6-hKJi_Zi3ZJiGfTPsA",
        priceCentsByMaterial: { BIRCH_PLY: 1000, WALNUT: 1600, ACRYLIC_CLEAR: 1350, ACRYLIC_BLACK: 1350 },
      });
    }
    if (url === "/api/cart/items") return Response.json({ items: [], itemCount: 1, subtotalCents: 1000 });
    return new Response(null, { status: 404 });
  });
});

afterEach(() => vi.restoreAllMocks());

describe("designer (shopper)", () => {
  it("offers add to cart, but no cut-file download and no bot check", async () => {
    const { default: DesignerPage } = await import("@/app/designer/page");
    render(
      <CartProvider>
        <DesignerPage />
      </CartProvider>,
    );
    expect(await screen.findByRole("button", { name: /Add to cart/ })).toBeTruthy();
    expect(screen.queryByText(/Download/i)).toBeNull();
    expect(screen.queryByText(/cut files/i)).toBeNull();
    expect(document.querySelector("[data-turnstile], .cf-turnstile, iframe")).toBeNull();
    expect(requests.some((r) => r.url.includes("/export"))).toBe(false);
    const gen = requests.find((r) => r.url === "/api/puzzle/generate");
    expect(JSON.parse(gen!.body!)).toEqual({ ...DEFAULT_PARAMS, seed: 7 });
  });

  it("shows only the watermarked PNG from the API, not an SVG of the pieces", async () => {
    const { default: DesignerPage } = await import("@/app/designer/page");
    const { container } = render(
      <CartProvider>
        <DesignerPage />
      </CartProvider>,
    );
    const img = await screen.findByAltText(/Preview of the puzzle/);
    expect(img.getAttribute("src")).toBe(
      "/api/puzzle/preview/AgF9K1Vuz6s7MMBmlhF7old3VUn1qZpALDBDMidcfG4h6-hKJi_Zi3ZJiGfTPsA.png?w=1200",
    );
    expect(container.querySelector("svg path")).toBeNull();
  });

  it("adds the shown puzzle to the cart, not form edits that were not generated", async () => {
    document.cookie = "__Host-XSRF-TOKEN=t1; Secure; Path=/";
    const { default: DesignerPage } = await import("@/app/designer/page");
    render(
      <CartProvider>
        <DesignerPage />
      </CartProvider>,
    );
    const add = await screen.findByRole("button", { name: /Add to cart/ });
    fireEvent.change(screen.getByLabelText(/Columns/), { target: { value: "40" } });
    fireEvent.click(add);
    await waitFor(() => expect(requests.some((r) => r.url === "/api/cart/items")).toBe(true));
    const put = requests.find((r) => r.url === "/api/cart/items")!;
    const spec = JSON.parse(put.body!).customSpec;
    expect(spec.ncols).toBe(DEFAULT_PARAMS.ncols);
    expect(spec.seed).toBe(7);
    expect(spec.nonDeterministic).toBe(false);
  });
});
