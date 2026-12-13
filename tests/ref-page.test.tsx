import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const ID = "YWXJPD4CMJ3LDBKNAICP347RRE";

function mockApi(handler: (url: string) => Response) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => handler(String(input)));
}

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("/ref page", () => {
  it("shows the sizes and the watermarked PNG from the API", async () => {
    window.history.replaceState(null, "", `/ref?${ID}`);
    mockApi((url) =>
      url === `/api/puzzle/ref/${ID}`
        ? Response.json({ pieceCount: 23, widthMm: 110, heightMm: 110, panelShape: "CIRCLE" })
        : new Response(null, { status: 404 }),
    );
    const { default: RefPage } = await import("@/app/ref/page");
    const { container } = render(<RefPage />);
    expect(await screen.findByText(/23 pieces · Ø110 mm round/)).toBeTruthy();
    const img = screen.getByAltText(/Picture of the finished puzzle/);
    expect(img.getAttribute("src")).toBe(`/api/puzzle/preview/${ID}.png?w=1200`);
    expect(container.querySelector("svg")).toBeNull();
  });

  it("reads the ID from the fragment that the QR link /r/<id> redirects to", async () => {
    window.history.replaceState(null, "", `/ref#${ID.toLowerCase()}`);
    mockApi((url) =>
      url === `/api/puzzle/ref/${ID}`
        ? Response.json({ pieceCount: 59, widthMm: 240, heightMm: 240, panelShape: "SQUARE" })
        : new Response(null, { status: 404 }),
    );
    const { default: RefPage } = await import("@/app/ref/page");
    render(<RefPage />);
    expect(await screen.findByText(/59 pieces/)).toBeTruthy();
  });

  it("says the link is not valid when the API refuses the ID", async () => {
    window.history.replaceState(null, "", "/ref?broken");
    mockApi(() => Response.json({ error: "invalid_ref" }, { status: 400 }));
    const { default: RefPage } = await import("@/app/ref/page");
    render(<RefPage />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/isn.t valid/);
  });

  it("does not call the API without an ID", async () => {
    window.history.replaceState(null, "", "/ref");
    const spy = vi.spyOn(globalThis, "fetch");
    const { default: RefPage } = await import("@/app/ref/page");
    render(<RefPage />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/isn.t valid/);
    expect(spy).not.toHaveBeenCalled();
  });
});
