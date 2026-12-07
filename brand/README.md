# Brand (vendored)

Copied from the private `ketangit/design-spec` repo, which CI can't read. Don't edit these files here: change them in design-spec and copy them again.

Source commit: `f6288490cab394fa13ab338202d57a41dfd7a36ecf90c14644148a0c345da6f4` (last change to `design/` and `assets/`). Brand approved 2026-12-05.

| Here | From design-spec | Notes |
|---|---|---|
| `brand/tokens.css` | `design/tokens.css` | Verbatim. Mapped into Tailwind in `app/globals.css` (`@theme inline`). |
| `brand/fonts/Outfit-Variable.ttf`, `OFL.txt` | `design/fonts/` | Outfit, SIL Open Font License 1.1. Self-hosted (CSP `font-src 'self'`). |
| `public/favicon.svg` | `assets/CraftedByK favicon.svg` | Verbatim. |
| `public/favicon.ico` | `assets/favicon.ico` | Verbatim. |
| `public/brand/favicon-512.png` | `design/assets/Logos/CraftedByK favicon 512.png` | Verbatim; apple-touch icon. |
| `public/brand/storefront-header.svg` | `assets/CraftedByK storefront header transparent.svg` | Verbatim. |
| `public/brand/k-mark.svg` | `assets/CraftedByK K mark circle.svg` | Verbatim. |
| `public/brand/wordmark.svg` | derived from the storefront header | Only the `wordmark`, `k-sliced` and `spark` paths, cropped (`viewBox="395 70 845 185"`); the tagline is dropped because it's unreadable at nav size (the brand spec allows a wordmark-only banner). |

## Colour use (from the brand spec)

- Espresso `#3B2418` for text and dark grounds; cream `#F6EFE6` on espresso.
- Terracotta `#C4552F` is 4.48:1 on white: logo, accents and text 24px or larger only. Buttons and badges use espresso with cream text instead.
- Tagline `#6B5446` for secondary text (7.0:1 on white).
