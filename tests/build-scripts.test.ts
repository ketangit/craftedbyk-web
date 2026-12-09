import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { inlineScripts, pagePath, renderHeaders, sha256Source } from "../scripts/csp-hashes.mjs";
import { dottedName } from "../scripts/flatten-rsc.mjs";

const headers = readFileSync(join(__dirname, "..", "public", "_headers"), "utf8");
const csp = headers
  .split("\n")
  .find((l) => l.trim().startsWith("Content-Security-Policy:"))!
  .split(":")
  .slice(1)
  .join(":")
  .trim();
const directive = (name: string) =>
  csp
    .split(";")
    .map((d) => d.trim())
    .find((d) => d.startsWith(name + " "));

describe("public/_headers", () => {
  it("sets the baseline security headers on every path", () => {
    expect(headers).toMatch(/^\/\*$/m);
    for (const h of [
      "X-Content-Type-Options: nosniff",
      "X-Frame-Options: DENY",
      "Referrer-Policy: strict-origin-when-cross-origin",
      "Permissions-Policy: payment=()",
    ]) {
      expect(headers).toContain(h);
    }
  });

  it("has a strict CSP with Turnstile as the only third party", () => {
    expect(directive("default-src")).toBe("default-src 'self'");
    expect(directive("script-src")).toBe(
      "script-src 'self' https://challenges.cloudflare.com __INLINE_SCRIPT_HASHES__",
    );
    expect(directive("frame-src")).toBe("frame-src https://challenges.cloudflare.com");
    expect(directive("connect-src")).toBe("connect-src 'self' https://challenges.cloudflare.com");
    expect(directive("object-src")).toBe("object-src 'none'");
    expect(directive("base-uri")).toBe("base-uri 'none'");
    expect(directive("frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(csp).not.toMatch(/unsafe-eval/);
    expect(directive("script-src")).not.toMatch(/unsafe-inline/);
  });

  it("names no Stripe or other third-party hosts in Milestone 1", () => {
    const rules = headers
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("#"))
      .join("\n");
    expect(rules.toLowerCase()).not.toContain("stripe");
    const hosts = csp.match(/https:\/\/[^\s;]+/g) ?? [];
    expect(new Set(hosts)).toEqual(new Set(["https://challenges.cloudflare.com"]));
  });

  it("has the hash placeholder exactly once", () => {
    expect(headers.split("__INLINE_SCRIPT_HASHES__")).toHaveLength(2);
  });
});

describe("csp-hashes", () => {
  it("hashes inline scripts only", () => {
    const html =
      '<script src="/a.js"></script><script>self.x=1</script><script async="">b()</script><script></script>';
    expect(inlineScripts(html)).toEqual(["self.x=1", "b()"]);
  });

  it("produces CSP sha256 sources", () => {
    // echo -n "alert(1)" | openssl dgst -sha256 -binary | base64
    expect(sha256Source("alert(1)")).toBe("'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='");
  });
});

describe("csp-hashes per page", () => {
  it("maps exported files to the paths that Pages serves", () => {
    expect(pagePath("index.html")).toBe("/");
    expect(pagePath("ref.html")).toBe("/ref");
    expect(pagePath(join("a", "b.html"))).toBe("/a/b");
    expect(pagePath(join("docs", "index.html"))).toBe("/docs/");
    expect(pagePath("404.html")).toBeNull();
    expect(pagePath("_not-found.html")).toBeNull();
  });

  it("writes the fallback CSP, then one detaching rule for each page", () => {
    const out = renderHeaders(
      headers,
      new Map([
        ["/ref", new Set(["'sha256-r'"])],
        ["/", new Set(["'sha256-i'"])],
      ]),
      new Set(["'sha256-404'"]),
    );
    expect(out).not.toContain("__INLINE_SCRIPT_HASHES__");
    const lines = out.split("\n");
    const fallback = lines.findIndex((l) => l.includes("'sha256-404'"));
    const ref = lines.indexOf("/ref");
    // The detach must come after the broader /* rule, or Pages ignores it.
    expect(ref).toBeGreaterThan(fallback);
    expect(lines[ref + 1]).toBe("  ! Content-Security-Policy");
    expect(lines[ref + 2]).toMatch(/^ {2}Content-Security-Policy: default-src 'self'; script-src 'self' https:\/\/challenges\.cloudflare\.com 'sha256-r';/);
    expect(lines[ref + 2]).not.toContain("'sha256-i'");
    expect(lines.indexOf("/")).toBeLessThan(ref); // sorted
  });

  it("fails when a page CSP would be over the Pages line limit", () => {
    const many = new Set(Array.from({ length: 60 }, (_, i) => `'sha256-${"x".repeat(43)}${i}'`));
    expect(() => renderHeaders(headers, new Map([["/", many]]), new Set())).toThrow(/2000/);
  });
});

describe("flatten-rsc", () => {
  it("maps nested segment files to the dotted names the client requests", () => {
    expect(dottedName("out", join("out", "shop", "__next.shop", "__PAGE__.txt"))).toBe(
      join("out", "shop", "__next.shop.__PAGE__.txt"),
    );
    expect(dottedName("out", join("out", "shop", "__next._tree.txt"))).toBeNull();
    expect(dottedName("out", join("out", "shop.html"))).toBeNull();
  });
});
