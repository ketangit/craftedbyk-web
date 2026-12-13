import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CartProvider } from "@/components/CartContext";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("shape=square&size=small&difficulty=easy&seed=7"),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));

const requests: Array<{ url: string; method: string; body?: string }> = [];
const REF = "AgF9K1Vuz6s7MMBmlhF7old3VUn1qZpALDBDMidcfG4h6-hKJi_Zi3ZJiGfTPsA";

/** A fake API: generate answers with the choice it got, like the real API. */
beforeEach(() => {
  requests.length = 0;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init = {}) => {
    const url = String(input);
    requests.push({ url, method: init.method ?? "GET", body: init.body as string | undefined });
    if (url === "/api/cart") return Response.json({ items: [], itemCount: 0, subtotalCents: 0 });
    if (url === "/api/session") return new Response(null, { status: 204 });
    if (url === "/api/puzzle/generate") {
      const c = JSON.parse(init.body as string);
      const coaster = c.shape === "COASTER";
      return Response.json({
        shape: c.shape,
        size: coaster ? null : c.size,
        difficulty: coaster ? "EXPERT" : c.difficulty,
        seedUsed: c.seed,
        widthMm: coaster ? 120 : 142,
        heightMm: coaster ? 120 : 142,
        pieceCount: 7,
        unitsPerItem: coaster ? 2 : 1,
        refId: REF,
        priceCentsByMaterial: { BIRCH_PLY_COLORED: 1800, BIRCH_PLY: 1100 },
      });
    }
    if (url === "/api/cart/items") return Response.json({ items: [], itemCount: 1, subtotalCents: 1800 });
    return new Response(null, { status: 404 });
  });
});

afterEach(() => vi.restoreAllMocks());

async function renderDesigner() {
  const { default: DesignerPage } = await import("@/app/designer/page");
  return render(
    <CartProvider>
      <DesignerPage />
    </CartProvider>,
  );
}

const generateBodies = () =>
  requests.filter((r) => r.url === "/api/puzzle/generate").map((r) => JSON.parse(r.body!));

describe("designer (shopper)", () => {
  it("sends only the preset choice from the deep link, no generator parameters", async () => {
    await renderDesigner();
    await screen.findByAltText(/Preview of the puzzle/);
    expect(generateBodies()[0]).toEqual({ shape: "SQUARE", size: "SMALL", difficulty: "EASY", seed: 7 });
    expect(screen.queryByText(/Columns|Frame size|Min piece size/)).toBeNull();
  });

  it("offers add to cart, but no cut-file download and no bot check", async () => {
    await renderDesigner();
    expect(await screen.findByRole("button", { name: /Add to cart/ })).toBeTruthy();
    expect(screen.queryByText(/Download/i)).toBeNull();
    expect(document.querySelector("[data-turnstile], .cf-turnstile, iframe")).toBeNull();
    expect(requests.some((r) => r.url.includes("/export"))).toBe(false);
  });

  it("shows only the watermarked PNG from the API, not an SVG of the pieces", async () => {
    const { container } = await renderDesigner();
    const img = await screen.findByAltText(/Preview of the puzzle/);
    expect(img.getAttribute("src")).toBe(`/api/puzzle/preview/${REF}.png?w=1200`);
    expect(container.querySelector("svg path")).toBeNull();
  });

  it("shows the size, pieces and price, and the natural price", async () => {
    await renderDesigner();
    expect(await screen.findByText(/142 × 142 mm · 7 pieces · Colored · \$18\.00/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Natural · \$11\.00/ }));
    expect(await screen.findByText(/the pieces are not painted/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add to cart · $11.00" })).toBeTruthy();
  });

  it("regenerates when the difficulty or the seed code changes", async () => {
    await renderDesigner();
    await screen.findByAltText(/Preview of the puzzle/);
    fireEvent.click(screen.getByRole("button", { name: "Expert" }));
    await waitFor(() => expect(generateBodies().at(-1)?.difficulty).toBe("EXPERT"));
    fireEvent.change(screen.getByLabelText(/Seed code/), { target: { value: "123" } });
    await waitFor(() => expect(generateBodies().at(-1)?.seed).toBe(123));
  });

  it("shuffle draws a new seed and shows it as the seed code", async () => {
    vi.spyOn(crypto, "getRandomValues").mockImplementation(((a: Uint32Array) => {
      a[0] = 555;
      return a;
    }) as typeof crypto.getRandomValues);
    await renderDesigner();
    await screen.findByAltText(/Preview of the puzzle/);
    fireEvent.click(screen.getByRole("button", { name: /Shuffle/ }));
    await waitFor(() => expect(generateBodies().at(-1)?.seed).toBe(555));
    expect((screen.getByLabelText(/Seed code/) as HTMLInputElement).value).toBe("555");
  });

  it("the coaster has no difficulty buttons and is a set of 2", async () => {
    await renderDesigner();
    await screen.findByAltText(/Preview of the puzzle/);
    fireEvent.click(screen.getByRole("button", { name: "Coaster" }));
    await waitFor(() => expect(generateBodies().at(-1)?.shape).toBe("COASTER"));
    expect(generateBodies().at(-1)).toMatchObject({ size: null, difficulty: "EXPERT" });
    expect(screen.queryByRole("button", { name: "Easy" })).toBeNull();
    expect(screen.getByText(/set of 2 with the same pattern/)).toBeTruthy();
    expect(await screen.findByText(/Ø120 mm · 7 pieces/)).toBeTruthy();
  });

  it("adds the shown puzzle to the cart with its seed and material", async () => {
    document.cookie = "__Host-XSRF-TOKEN=t1; Secure; Path=/";
    await renderDesigner();
    const add = await screen.findByRole("button", { name: /Add to cart/ });
    await waitFor(() => expect((add as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(add);
    await waitFor(() => expect(requests.some((r) => r.url === "/api/cart/items")).toBe(true));
    const put = JSON.parse(requests.find((r) => r.url === "/api/cart/items")!.body!);
    expect(put).toEqual({
      customPuzzle: { shape: "SQUARE", size: "SMALL", difficulty: "EASY", seed: 7 },
      material: "BIRCH_PLY_COLORED",
      quantity: 1,
    });
  });
});
