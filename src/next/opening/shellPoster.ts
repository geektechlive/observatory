// The opening poster as static HTML for the `/` shell (#332, ADR 0040). `scripts/view-shells.mjs`
// writes it into dist/index.html at the flip, and the page adopts that node (OpeningLayer.tsx);
// before the flip the preview draws the same poster from its lazy chunk. This file is also read
// by Node, so it takes no imports and uses erasable syntax only (like viewMeta.ts).
//
// Its CSS is self-contained on purpose: the shell paints before tokens.css, look-a.css or any
// font has loaded, so every value is a literal, with the token it stands for named beside it.
// A unit test pins the colours to the tokens (tests/unit/shell-poster.test.tsx).
// The CSP allows inline style, not inline script (public/_headers), so nothing here runs.

/** Concentric ellipses round a dot: the solar system, drawn once. Static, nothing moves. */
export const POSTER_RING_RADII = [70, 140, 220, 310, 410]
export const POSTER_VIEW_W = 940
export const POSTER_VIEW_H = 340
export const POSTER_WORDMARK = 'Observatory'
export const POSTER_STATUS = 'The solar system, now · starting'
/**
 * The pure-CSS last resort: with no script to lift it (the entry never loaded), the poster
 * fades itself out after this many seconds. It counts from parse, while `useOpening`'s
 * `POSTER_FAILSAFE_MS` (25 s) counts from the hook's mount, after the entry and the lazy chunk, so
 * it must be well past it or it would hide a poster on a slow link that is still loading. A test
 * pins it at least 10 s beyond the hook's.
 */
export const POSTER_SHELL_FAILSAFE_S = 40

/** `--next-field`, `--next-ink`, `--next-ink-3`, `--next-rule-strong` and `--amber` as hex. */
export const POSTER_COLOURS = {
  field: '#000',
  ink: '#f2f2f2',
  ink3: '#9a9a9a',
  rule: '#3a3a3a',
  amber: '#ffbe3d',
}

const ellipse = (rx: number): string =>
  `<ellipse cx="${String(POSTER_VIEW_W / 2)}" cy="${String(POSTER_VIEW_H / 2)}" rx="${String(rx)}" ry="${String(rx * 0.34)}" opacity="${String(0.35 + rx / 900)}"/>`

// Functions, not constants: the lazy chunk imports this file for the shape above, and an unused
// function is dropped from it, while an unused string built by a call is not (+714 B gzip seen).
const posterCss = (): string =>
  `
[data-next-poster]{position:fixed;inset:0;z-index:100;background:${POSTER_COLOURS.field};color:${POSTER_COLOURS.ink};transition:opacity 400ms ease;animation:poster-failsafe 400ms ease ${String(POSTER_SHELL_FAILSAFE_S)}s forwards}
[data-next-poster][data-state='lifting']{opacity:0;pointer-events:none}
[data-next-poster] .poster-wordmark{position:absolute;top:16px;left:clamp(24px,4vw,48px);margin:0;font-family:'Big Shoulders','Arial Narrow','Helvetica Neue',sans-serif;font-size:clamp(1.5rem,1.1rem + 1.4vw,2.25rem);font-weight:800;letter-spacing:0.02em;line-height:1;text-transform:uppercase}
[data-next-poster] .poster-rings{position:absolute;inset:0;width:min(86vw,940px);height:auto;margin:auto;fill:none;stroke:${POSTER_COLOURS.rule};stroke-width:1}
[data-next-poster] .poster-sun{fill:${POSTER_COLOURS.amber};stroke:none}
[data-next-poster] .poster-status{position:absolute;right:0;bottom:24px;left:0;margin:0;color:${POSTER_COLOURS.ink3};font-family:Archivo,system-ui,sans-serif;font-size:0.75rem;font-weight:500;letter-spacing:0.08em;text-align:center;text-transform:uppercase}
@keyframes poster-failsafe{to{opacity:0;visibility:hidden;pointer-events:none}}
@media (prefers-reduced-motion:reduce){[data-next-poster]{transition:none}}
`.trim()

/** The poster, its CSS, and the noscript rule that keeps it off the no-JavaScript message. */
export const shellPosterHtml = (): string =>
  `<style>${posterCss()}</style>
    <noscript><style>[data-next-poster]{display:none}</style></noscript>
    <div data-next-poster data-shell data-state="shown" aria-hidden="true"><p class="poster-wordmark">${POSTER_WORDMARK}</p><svg class="poster-rings" viewBox="0 0 ${String(POSTER_VIEW_W)} ${String(POSTER_VIEW_H)}" focusable="false">${POSTER_RING_RADII.map(ellipse).join('')}<circle class="poster-sun" cx="${String(POSTER_VIEW_W / 2)}" cy="${String(POSTER_VIEW_H / 2)}" r="5"/></svg><p class="poster-status">${POSTER_STATUS}</p></div>`
