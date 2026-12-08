# craftedbyk-web

The home page and storefront for <https://craftedbyk.com/>: a Next.js 16 static export served by Cloudflare Pages. The API is same-origin at `/api/*` (the gateway Worker in front of `craftedbyk-api`).

## Run locally

```sh
npm ci --ignore-scripts
# in ../craftedbyk-api: mvn spring-boot:run -Dspring-boot.run.profiles=local   (API on :8080)
npm run dev                                                                    # http://localhost:3000
```

`.env.development` points the app at `http://localhost:8080` and uses Cloudflare's public Turnstile **test** site key, which always passes. It holds public values only.

## Checks (CI job `build`)

```sh
npm run lint        # eslint . --max-warnings 0 (flat config; `next lint` no longer exists)
npx tsc --noEmit    # TypeScript 7 (native compiler)
npm test            # Vitest + jsdom
npm run build       # next build -> out/, then the two post-build steps below
```

## How it fits together

| Piece | Where |
|---|---|
| Server cart, CSRF double-submit, one retry on `403 csrf` | `lib/api.ts` (`apiFetch`), `components/CartContext.tsx` |
| Turnstile (explicit render, fresh token per order/export) | `components/Turnstile.tsx` |
| Brand tokens, Outfit, logos (vendored from design-spec) | `brand/`, `public/brand/`, mapped into Tailwind in `app/globals.css` |
| Security headers and CSP | `public/_headers` |
| Deploys (Pages Direct Upload) | `.github/workflows/deploy.yml` |

### TypeScript 7 next to the TypeScript 6 API

TypeScript 7 doesn't ship the JavaScript compiler API that `typescript-eslint` (inside `eslint-config-next`) needs. Following the Next.js docs (`node_modules/next/dist/docs/app/api-reference/config/eslint.md`, "With TypeScript 7"), `package.json` installs both:

- `"@typescript/native": "npm:typescript@^7"` provides `tsc` (TypeScript 7). `next build` type-checks with this CLI.
- `"typescript": "npm:@typescript/typescript6@^6"` provides the TypeScript 6 API for ESLint, plus `tsc6`.

Drop the alias once typescript-eslint supports TypeScript 7 (typescript-eslint issue #10940).

### Post-build steps (`npm run build`)

1. `scripts/flatten-rsc.mjs`: Next 16 writes RSC prefetch payloads as `shop/__next.shop/__PAGE__.txt`, but the client requests `shop/__next.shop.__PAGE__.txt`. A static host can't rewrite that, so this writes the dotted copies; without it, every link prefetch 404s.
2. `scripts/csp-hashes.mjs`: replaces `__INLINE_SCRIPT_HASHES__` in `out/_headers` with the SHA-256 of every inline `<script>` Next emitted, so `script-src` needs no `'unsafe-inline'`. It fails the build if an inline event handler appears, or if the CSP line passes Pages' 2,000-character limit. If it ever does, split the CSP into per-page rules.
