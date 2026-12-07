# CLAUDE.md: craftedbyk-web

Home page and storefront for `https://craftedbyk.com/`. Read the workspace `../CLAUDE.md` (security and Actions rules) and `../design-spec/PLAN.md` first. Relevant sections: **§3.3** (web), **§5.6** (sessions/CSRF client side), **§8** (CI/CD), **§10a M1.4** (Milestone 1 scope and cutover).

## What this repo is

- **Next.js 16+ static export** (`output: "export"`, build output `out/`, Turbopack builder), **React 19+**, **TypeScript 7+** (`strict`), **Tailwind CSS 4+**, three.js. Ported from `../fractal-forge/frontend` (read-only source; it's on Next 15 / TS 5.9 / plain CSS).
- Hosted on **Cloudflare Pages** (project `craftedbyk-web`, Direct Upload). Deployed only by GitHub Actions with `cloudflare/wrangler-action` (SHA-pinned).
- Calls the API **same-origin**: `API_BASE = ""` → `/api/*` (the gateway Worker). Local dev: `NEXT_PUBLIC_API_BASE=http://localhost:8080` in `.env.development` (public values only).

## Commands

| Task | Command |
|---|---|
| Install | `npm ci --ignore-scripts` |
| Dev server (port 3000) | `npm run dev` (API on 8080 via `../craftedbyk-api`, `local` profile) |
| Lint | `npm run lint` → `eslint . --max-warnings 0` (ESLint CLI, flat config; **`next lint` no longer exists**) |
| Typecheck | `npx tsc --noEmit` (TypeScript 7 native compiler) |
| Tests | `npm test` (Vitest) |
| Build (CI job `build`) | `npm run build` → `out/` (doesn't lint; CI runs lint, typecheck, test, build) |

- **TypeScript 7 is installed as `@typescript/native`**; the `typescript` name is aliased to `@typescript/typescript6` because `typescript-eslint` still needs the TS 6 API (Next.js docs, "ESLint with TypeScript 7"). `tsc` is TS 7. Don't "fix" the alias; see README.
- `npm run build` runs two post-build steps after `next build`: `scripts/flatten-rsc.mjs` (RSC prefetch file names) and `scripts/csp-hashes.mjs` (inline-script hashes into `out/_headers`). Never add `'unsafe-inline'` to `script-src`.

## Milestone 1 scope (PLAN.md §10a M1.4)

- Port `app/`, `components/`, `lib/`, `tests/`, configs, `package.json` + lockfile from fractal-forge. Keep `output: "export"`, `images.unoptimized`.
- **Upgrade during the port** (follow each official upgrade guide; these majors changed APIs, so don't rely on memory):
  - Next.js 15 → **16**: `npx @next/codemod@latest upgrade latest`, then the Next 16 upgrade guide. Lint moves to the ESLint CLI (flat config); remove any `eslint` key from `next.config`. Keep a static export (no `proxy.ts`/middleware, no server-only APIs).
  - React → **19.x** latest; `@types/react` and `@types/react-dom` to match.
  - TypeScript → **7.x** (`typescript` package). Fix any new strictness errors rather than loosening `tsconfig`.
  - **Tailwind CSS 4**: `tailwindcss` + `@tailwindcss/postcss` (`postcss.config.mjs`), `app/globals.css` starts with `@import "tailwindcss";`, brand tokens (colours, Outfit font, radii, spacing) mapped in `@theme`. Move the existing `globals.css` rules to utilities or `@layer components`. Keep the bright acrylic palette in `lib/palette.ts` (used by the SVG/3D renderers, not CSS).
  - Vitest + jsdom/Testing Library to versions compatible with the above.
- **Brand:** vendor `../design-spec/design/tokens.css`, the Outfit font and the logos/favicon from `../design-spec/assets/` into this repo (for example `src/brand/`, `public/`). The design-spec repo is private, so CI can't read it; copy the files and note the source commit in `src/brand/README.md`.
- **Server cart and CSRF:** `lib/cart.ts` + `CartContext` use `GET/PUT/DELETE /api/cart` (no `localStorage` cart). One `apiFetch()` wrapper: `credentials: "same-origin"`; reads the `__Host-XSRF-TOKEN` cookie and sends `X-XSRF-TOKEN` on every non-GET; on `403 csrf` calls `GET /api/session` once and retries.
- **Turnstile:** widget plus a fresh `X-Turnstile-Token` per submit on place-order and export. Site key from build-time env `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (GitHub variable `TURNSTILE_SITE_KEY` in CI; local test key `1x00000000000000000000AA`).
- `public/_headers`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, CSP `default-src 'self'` + Turnstile (`https://challenges.cloudflare.com` in `script-src`, `frame-src`, `connect-src`), `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`; `Permissions-Policy: payment=()` (relaxed in Milestone 2 for Stripe). **No Stripe hosts in M1.**
- Workflows: `ci.yml` (job **`build`**: lint, test, build), `deploy.yml` (push to `main` → environment `production` → `wrangler pages deploy out --project-name=craftedbyk-web --branch=main`; same-repo PRs → environment `preview` → `--branch=pr-<n>` with the PR number via `env:`). Write them; never run deploys.

## Do not break (carried over from fractal-forge)

- `lib/palette.ts` must stay in sync with `craftedbyk-api` `CircleFractalJigsaw.assignPieceColors` (same palette array, same greedy adjacency rule) so the preview matches the exported sheet.
- 3D preview (`components/Puzzle3D.tsx`): coaster mode clips with 96 radial planes and centres on the disc centre; baseboard is Bark Brown `#4A3526`.
- Path alias `@/*` → repo root. TS `strict` stays on.

## Never

Add Stripe, analytics or third-party scripts/fonts from CDNs (self-host; the CSP is `'self'`). Put any secret into `NEXT_PUBLIC_*` (everything there is public). Run `wrangler pages deploy` or create Pages projects. Use `localStorage` for anything other than harmless UI preferences.
