# CLAUDE.md: craftedbyk-web

This repository contains the home page and the storefront for `https://craftedbyk.com/`. First, read the workspace `../CLAUDE.md` (security and Actions rules). Then read these sections of `../design-spec/PLAN.md`: 11 (website), 12 (GitHub) and 15 (next work).

## Contents

- Next.js 16 static export (`output: "export"`, output folder `out/`, Turbopack builder), React 19, TypeScript 7 (`strict`), Tailwind CSS 4.
- Cloudflare Pages, project `craftedbyk-web`, Direct Upload. Only GitHub Actions deploys it (`cloudflare/wrangler-action`, pinned to a SHA).
- The website calls the API on the same origin: `/api/*` (the gateway Worker). On the workstation, `.env.development` sets `NEXT_PUBLIC_API_BASE=http://localhost:8080`. This file contains public values only.

| Path | Contents |
|---|---|
| `app/` | Pages: `/`, `/shop`, `/product`, `/designer`, `/cart`, `/ref` (public puzzle picture), `/ops` (laser operator, Google sign-in in the API) |
| `components/` | `CartContext`, `Turnstile`, `PuzzleImage` (watermarked PNG from the API), `PuzzlePreview` (SVG, `/ops` only), `ProductCard`, `SiteNav` |
| `lib/api.ts` | `apiFetch()`: the only function that calls the API |
| `lib/cart.ts` | Cart helper functions. The cart is on the server. |
| `lib/deeplink.ts` | Designer deep links (`/designer?shape=&size=&difficulty=&seed=`), `/ref` IDs (26 upper-case base32 characters; a lower-case copy is changed to upper case) and the operator input parser (also reads the QR link `/r/<id>`) |
| `lib/geometry.ts` | Circle-panel geometry for the `/ops` preview |
| `brand/`, `public/brand/` | Brand copies from `design-spec` (refer to `brand/README.md`) |
| `public/_headers` | Response headers and CSP for Cloudflare Pages |
| `public/_redirects` | `/r/<ref ID>` (the engraved QR link) to `/ref#<ref ID>` (302). Pages fills a placeholder in the path or the fragment, not in the query. |
| `scripts/` | Steps after the build: `flatten-rsc.mjs`, `csp-hashes.mjs` |
| `tests/` | Vitest tests |

## Commands

| Task | Command |
|---|---|
| Install | `npm ci --ignore-scripts` |
| Development server (port 3000) | `npm run dev`. Start the API first on port 8080: `../craftedbyk-api`, `local` profile. |
| Lint | `npm run lint` (`eslint . --max-warnings 0`, flat configuration) |
| Type check | `npx tsc --noEmit` |
| Tests | `npm test` (Vitest) |
| Build (CI job `build`) | `npm run build`. The output is `out/`. The build does not lint. |

- TypeScript 7 is installed as `@typescript/native`. The name `typescript` is an alias of `@typescript/typescript6`, because `typescript-eslint` needs the TypeScript 6 API. `tsc` is TypeScript 7. Do not remove the alias (refer to `README.md`).
- `npm run build` runs two steps after `next build`:
  - `scripts/flatten-rsc.mjs` writes the RSC prefetch files with the names that the client requests.
  - `scripts/csp-hashes.mjs` puts the hashes of the inline scripts into the CSP in `out/_headers`.

## How the code works

- **API calls:** `apiFetch()` sends cookies (`credentials: "same-origin"` in production). For each request that is not `GET`, `HEAD` or `OPTIONS`, it sends the value of the cookie `__Host-XSRF-TOKEN` in the header `X-XSRF-TOKEN`. If the response is `403 csrf`, it calls `GET /api/session` one time and tries the request again one time.
- **Cart:** `CartContext` uses `GET`, `PUT`, `PATCH` and `DELETE` on `/api/cart`. The browser does not keep a cart. For a catalog product, `PUT` adds units: each unit is a new line (quantity 1) with its own random seed from the API, so the cart page shows no quantity field for it. For a custom puzzle, `PUT` sets the quantity, so `withAddedQuantity` sends the sum. Each cart line shows its own picture (`refId`). `/shop` and `/product` show the showcase picture of the product.
- **Turnstile:** only the cart page (action `order`) shows the widget. Each order sends a new token in `X-Turnstile-Token`. The site key comes from `NEXT_PUBLIC_TURNSTILE_SITE_KEY` at build time. CI uses the GitHub variable `TURNSTILE_SITE_KEY`. The workstation uses the test key `1x00000000000000000000AA`.
- **Previews:** customers see only the watermarked PNG `GET /api/puzzle/preview/{refId}.png?w=480|1200` (`components/PuzzleImage`). `POST /api/puzzle/generate` returns the sizes, the prices and the `refId`, but no piece geometry. The CSP does not change, because the PNG comes from `'self'`.
- **Designer:** shoppers select a preset (PLAN.md 8.19): shape (Square, Rectangle, Coaster), size, difficulty (Easy, Hard, Expert; the coaster is Expert only, a set of 2), a pattern (Shuffle or a seed code) and the material (colored or natural pieces). Each change sends `{shape, size, difficulty, seed}` to `POST /api/puzzle/generate` after 250 ms. The API returns the size, the piece count, the prices and the `refId`. The website has the shape and size names (`lib/types.ts`) but no grids, tile ranges or prices. The cart gets the choice of the shown result (`customPuzzle` with `seedUsed`), not a change that is not generated yet. There is no cut-file download. For natural pieces, the preview stays colored and the page shows a note.
- **Shop and product page:** `GET /api/products` gives the size, the piece count and the preview `refId` of each product. The website does not send product parameters.
- **`/ref`:** the QR link `/r/<id>` on the bottom part of a puzzle redirects to `/ref#<id>`. The page reads the ID from the fragment, or from `?<id>` / `?id=<id>`. Only the API can read the ID (ref ID format 1, PLAN.md 8.16). The page gets the sizes from `GET /api/puzzle/ref/{id}` and shows the watermarked PNG. "Save image" downloads that PNG. No database.
- **`/ops`:** the laser operator enters an order number (or a ref ID, `/ref` link or designer link; a preset link goes through `POST /api/puzzle/generate` and `GET /api/ops/ref/{id}`, an old link with raw parameters goes directly to the ops endpoints) and downloads one LightBurn SVG for each puzzle from `POST /api/ops/puzzle.svg`. The SVG has two parts side by side: the bottom part (outline cut, blue engraving of the QR code, K mark and craftedbyk.com) and the puzzle. Nothing is mirrored. The API reads a ref ID (`GET /api/ops/ref/{id}`). The preview (no watermark) and the QR link come from `POST /api/ops/puzzle/geometry`. The navigation does not link to it.
- **Operator sign-in:** the API protects `/api/ops/*` (PLAN.md 15.5). The `/ops` page is public and gets no data without a session. It calls `GET /api/ops/me`. On `401 ops_sign_in` it shows "Sign in with Google", a plain link to `/api/ops/login`. The API redirects to Google, sets the `HttpOnly` cookie `__Host-ck_ops` (1 hour, fixed) and returns to `/ops`, or to `/ops?signin=failed`. The page shows the email, the end time and "Sign out" (`POST /api/ops/logout`). If a request gets `401 ops_sign_in` later, the page shows the sign-in again. The browser never reads the cookie or a Google token. On the workstation, the API's `local` profile opens `/api/ops/*` (email `local`, no end time).
- **Headers:** `public/_headers` sets the CSP. `scripts/csp-hashes.mjs` writes one CSP for each page (a rule that detaches the `/*` CSP and sets the page's own hashes), so each line stays under the Pages limit of 2,000 characters. The CSP permits `'self'` and `https://challenges.cloudflare.com` (Turnstile). `Permissions-Policy` contains `payment=()`. There are no Stripe hosts.
- **Brand:** `app/globals.css` maps the variables of `brand/tokens.css` to Tailwind with `@theme inline`.

## Rules that you must keep

- Do not add `'unsafe-inline'` to `script-src`.
- The website has no palette. The `/ops` preview gets the piece colors and the frame color from `POST /api/ops/puzzle/geometry` (`pieceColors`, `frameColor`). The palette is only in `craftedbyk-api` (`CircleFractalJigsaw`, paint list `docs/COLORS.md`). Do not add a copy here.
- Do not send raw generator parameters from a customer page. Only `/ops` uses `PuzzleParams`.
- Do not draw customer previews in the browser, and do not decode or make ref IDs in the browser. Customer pages show only the PNG from the API. Only `/ops` gets piece geometry.
- There is no 3D preview. Do not add three.js or a WebGL viewer.
- Do not change the files in `brand/` here. Change them in `design-spec`, then copy them again and update the source commit in `brand/README.md`.
- The path alias `@/*` points to the repository root. TypeScript `strict` stays on.

## Workflows

| Workflow | Function |
|---|---|
| `ci.yml` (job `build`) | Lint, type check, tests, build with the test site key, Gitleaks |
| `deploy.yml` | Push to `main`: environment `production`, `--branch=main`. Pull request from this repository: environment `preview`, `--branch=pr-<number>`. |

You can write and change workflows. Do not run a deploy.

## Do not

- Add Stripe, analytics, or scripts or fonts from a CDN. Keep all files on the site. The CSP permits only `'self'` and Turnstile.
- Put a secret into a `NEXT_PUBLIC_*` variable. All these values are public.
- Run `wrangler pages deploy` or make a Pages project.
- Use `localStorage` for data other than user interface preferences.
- Edit `AGENTS.md`. `next dev` writes it.
