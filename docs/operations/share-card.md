# The share card (#110, #255, #289)

One card, `public/og-next.png`: the home in look A. `index.html` names it for `og:image` and
`twitter:image`, and every shell inherits it. The earlier cards (the copper globe, `og-image.png`,
and the orrery's, `og-orrery.png`) were replaced at the flip (#292, 2026-12-03), but **both paths
still serve the new card, as byte copies of `og-next.png`**: shares published before the flip, and
search and social caches, still name them, and no URL we published may 404. The new file name in the
tags makes platforms that cache by URL fetch the new card for new shares. The script writes all
three files.

It is generated: `node scripts/og-image.mjs [baseURL]` (default production; a local
`pnpm build` then `pnpm pages:dev` works). Re-run it after a visual change to the home, and commit
the PNG it wrote.

- **The capture.** It opens `<base>/` in Chromium on the real GPU, in reduced motion (no sweep, no
  drift or pulse), waits for the live Sun and a settled camera, hides every overlay but the canvas,
  and crops the middle 60% of the stage's short side.
- **The layout.** `scripts/og/template-next.html` at 1200 by 630: a black field, a square hairline
  panel with the orrery, "Observatory" in Big Shoulders 800, a LIVE box, one Archivo sentence and
  the credit line. Colours, faces and tracking come from `src/next/look-a.css`.
- **The output** is a palette PNG under 300 KB.
- `tests/unit/share-meta.test.ts` checks that the three paths exist and are the same bytes, the PNG's size and type, that og and twitter name the
  same image, title, description and alt text, and bans "cosmo" and em dashes from the `<head>`.
  The old card said "cosmo.observatory" for months.
- Platforms cache previews by URL. Discord and iMessage refresh on their own schedule; X and
  LinkedIn have inspector tools to force it.
