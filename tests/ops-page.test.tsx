import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const SIGNED_OUT = () =>
  Response.json({ error: "ops_sign_in" }, { status: 401 });

function mockApi(handler: (url: string, init: RequestInit) => Response) {
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init = {}) =>
      handler(String(input), init),
    );
}

async function renderPage() {
  const { default: OpsPage } = await import("@/app/ops/page");
  return render(<OpsPage />);
}

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("/ops page", () => {
  it("shows only the sign-in link without an operator session", async () => {
    window.history.replaceState(null, "", "/ops");
    mockApi(SIGNED_OUT);
    await renderPage();
    const link = await screen.findByRole("link", {
      name: "Sign in with Google",
    });
    expect(link.getAttribute("href")).toBe("/api/ops/login");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByLabelText("Order number or puzzle link")).toBeNull();
  });

  it("says that the sign-in failed after ?signin=failed, and removes the query", async () => {
    window.history.replaceState(null, "", "/ops?signin=failed");
    mockApi(SIGNED_OUT);
    await renderPage();
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /sign-in failed/,
    );
    expect(window.location.search).toBe("");
  });

  it("shows the operator, the end of the session and the order form", async () => {
    window.history.replaceState(null, "", "/ops");
    mockApi((url) =>
      url === "/api/ops/me"
        ? Response.json({
            email: "ketan@craftedbyk.com",
            expiresAt: "2026-12-12T11:00:00Z",
          })
        : new Response(null, { status: 404 }),
    );
    await renderPage();
    expect(await screen.findByText("ketan@craftedbyk.com")).toBeTruthy();
    expect(screen.getByText(/until/)).toBeTruthy();
    expect(screen.getByLabelText("Order number or puzzle link")).toBeTruthy();
  });

  it("goes back to the sign-in when the session ends during work", async () => {
    window.history.replaceState(null, "", "/ops");
    mockApi((url) =>
      url === "/api/ops/me"
        ? Response.json({ email: "ketan@craftedbyk.com", expiresAt: null })
        : SIGNED_OUT(),
    );
    await renderPage();
    fireEvent.change(
      await screen.findByLabelText("Order number or puzzle link"),
      {
        target: { value: "AAAAAAAAAAAAAAAAAAAAAA" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /ended \(it lasts 1 hour\)/,
    );
    expect(
      screen.getByRole("link", { name: "Sign in with Google" }),
    ).toBeTruthy();
  });

  it("signs out with POST /api/ops/logout", async () => {
    window.history.replaceState(null, "", "/ops");
    const spy = mockApi((url) =>
      url === "/api/ops/me"
        ? Response.json({ email: "ketan@craftedbyk.com", expiresAt: null })
        : new Response(null, { status: 204 }),
    );
    await renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("link", { name: "Sign in with Google" }),
    ).toBeTruthy();
    expect(
      spy.mock.calls.some(
        ([u, i]) => String(u) === "/api/ops/logout" && i?.method === "POST",
      ),
    ).toBe(true);
  });
});
