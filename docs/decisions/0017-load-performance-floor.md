# 0017. Load performance has reached its floor; no more slow-phone squeezing

Status: Accepted · Date: 2026-11-08

## Context

A loading pass on 2026-11-08 (#155, #162, #167, #168, #169) brought production to 0.81 s for the
orrery's first 3D frame on desktop (1.40 s that morning), 4.75 s on a deliberately harsh
throttled phone profile (150 ms RTT, 1.6 Mbps, 4x CPU; 5.86 s that morning), and about 0.4 s
for the Earth page on desktop. What remains on the throttled phone is mostly the orrery's ~300 kB
of data on a link slower than real phones. The owner finds it fast on a current iPhone.

## Decision

The owner: "where we sit right now is perfectly fine". No further load-time work for slow
devices: no drawing planets before data, no shrinking orrery payloads, unless real-visitor data
shows a problem.

## Consequences

- No trade-off that would cost quality for people on modern phones with good connections.
- The bundle budgets and the first-load chain guard stay, so the floor doesn't erode.
- Leftover polish issues (#172–#176) stay as filed.
- Revisit when Cloudflare Web Analytics (real visitors) shows a problem; the first re-check is
  #177.

## Evidence

- #155, #162, #167, #168, #169, #177; commits 1e504d4, 151e622.
- [reference/bundle-and-loading.md](../reference/bundle-and-loading.md#measurements-2026-11-08).

## Addendum 2026-11-27: the home page becomes the orrery

After the flip (#292) the home page is the orrery ([ADR 0040](0040-the-orrery-is-home-and-data-lives-at-destinations.md)), so the ~0.4 s Earth first-load figure no longer describes `/`. A static poster covers the gap before the first frame: on the prototype under Slow 4G it painted at 0.75 s, and the orrery's first frame came at 5.6 s. #290 re-measures `/` on a cold phone and a real device, then adds an addendum here. The bundle budgets and the first-load guard stay.

## Addendum 2026-11-30: the preview home measured against the classic home (#290)

Measured on production with Playwright chromium on a desktop GPU, iPhone 13 emulation, cold, 5
runs per page; details, ranges and the waterfall in
[reference/bundle-and-loading.md](../reference/bundle-and-loading.md#the-home-page-as-the-orrery-290-measured-2026-11-30).
The throttled profile is Chrome DevTools' Slow 4G (562.5 ms latency, 1.44 Mbps) with the CPU
slowed 4x. It is harsher than the 150 ms, 1.6 Mbps profile in the Context above, so its numbers
are not comparable with the 4.75 s there; classic against preview under the same profile is.

| Medians                                                                        | Classic home, fast | Preview home, fast | Classic, Slow 4G | Preview, Slow 4G |
| ------------------------------------------------------------------------------ | ------------------ | ------------------ | ---------------- | ---------------- |
| First paint (FCP; preview: its poster, timed a few ms earlier by its own mark) | 0.28 s             | 0.52 s             | 2.90 s           | 4.09 s           |
| First visible 3D frame (poster lifts)                                          |                    | 0.69 s             |                  | 8.89 s           |
| Bytes before that (LCP for classic)                                            | 450 kB             | 1.05 MB            | 253 kB           | 1.10 MB          |
| Bytes, whole load                                                              | 1.32 MB            | 1.91 MB            | 1.32 MB          | 1.91 MB          |

- **The first load does not change:** 156.1 kB gzip for both homes, the same three files. The
  orrery and the opening are lazy.
- **First paint is later on the preview because the poster comes from the lazy `NextHome`
  chunk**, after the first load and a second hop (painted at 4.05 s on Slow 4G). The flip (#292)
  moves it into the `/` shell. Under this profile the document alone takes 0.68 s and the
  render-blocking stylesheet ends at about 1.7 s, so the prototype's 0.75 s is not reachable
  here; re-measure with `scripts/perf-home.mjs` at the flip.
- **The first visible 3D frame waits for the craft data.** The renderer is up at 6.48 s and
  draws under the poster, but the sweep, and with it the lift, starts when `/api/orrery-bodies`
  (210 kB) arrives at 8.83 s. That request shares the link with three.js, `/api/orrery-neo`
  (160 kB), the planet maps, the preview's fonts and the live Sun image (653 kB from NOAA).
- **What the flip changes for a default visitor:** `/` goes from the classic console (painted at
  2.90 s on Slow 4G, 0.28 s unthrottled) to the orrery (poster at 4.05 s until the shell poster
  lands, first 3D frame at 8.89 s; 0.69 s unthrottled), and the load from 1.32 to 1.91 MB.
- The Decision above was made for `/orrery/`, a page visitors chose. After the flip it covers
  every visitor's first page. Whether it still holds is the owner's call, with the real-phone
  check (#290's remaining scope) and Cloudflare Web Analytics after the flip as the evidence.

## Addendum 2026-11-30 (later): the poster in the shell (#332)

The note above that the flip "moves the poster into the `/` shell" is built: the build writes it into `dist/index.html` when the flip's constant is set (ADR 0040, addendum of the same date). Measured on local builds under the same Slow 4G + 4x profile (3 runs, no `/api`, so first paint only): first contentful paint 1.55 s with the shell poster, 4.63 s for the lazy poster, 2.68 s for the classic home. The render-blocking stylesheet sets the floor (1.47 s there; 1.71 s on production), so **the prototype's 0.75 s is not a target for the real site**. Production is expected near 1.8 s after the flip, to be re-measured then. The first load is unchanged (`index.js` 52,141 B gzip before and after, the build's other first-load files equal); `index.html` grows by 717 B gzip after the flip.

## Addendum 2026-12-02: two owner-approved exceptions to the freeze (#334, #333)

The Decision above freezes slow-phone work "unless real-visitor data shows a problem". The owner
approved two exceptions on 2026-12-02, because the flip (#292) makes the orrery, a first frame
that waits for `/api/orrery-bodies`, every visitor's first page, and #290's measurement put that
frame at 8.9 s on Slow 4G (9.5 s on the local builds below):

- [#334](https://github.com/geektechlive/observatory/issues/334): the preview home asks for the
  craft data with the orrery's chunks (`main.tsx`), not when `OrreryPage` runs.
- [#333](https://github.com/geektechlive/observatory/issues/333): until the poster lifts, the
  close approaches and the live Sun image wait, so they do not share the link with the craft data.

**Measured** (local builds, same profile and 5 runs each, medians; compare the columns, not
#290's production numbers; details in
[reference/bundle-and-loading.md](../reference/bundle-and-loading.md#the-first-visible-frame-earlier-334-and-333-measured-locally-2026-12-02)):
the first visible 3D frame comes at 9.48 s before, 7.08 s with #334, 6.94 s with both. The first
load grew by 476 B gzip (156.9 to 157.3 kB as printed). #333 on its own is worth about 0.14 s
here, because the remaining time is the bytes that must arrive before the lift.

The freeze otherwise stands: no further squeezing without real-visitor data. Not done, and left
for the owner's call if wanted: holding the planet maps until after the lift (Jupiter and Saturn
would pop in), and moving fonts out of the first frame (Fraunces is the orrery page's own line,
shared with the classic `/orrery/`).

## Addendum 2026-12-03: the flip changes the first load (#292)

The Earth first-load figures above describe the classic Earth page, which no longer exists. The home's first load is the entry (8,080 bytes gzip), `vendor` (103,844) and the runtime (450), 112,374 bytes of JavaScript and 2,619 of CSS, against 157,315 and 11,467 before the flip (local builds, gzip -9). The home's time to first paint and first 3D frame on production and on a real phone are not measured by this change (#290). The floor policy stands: no further squeezing without real-visitor data.

## Addendum 2026-12-03 (later): the home measured on production after the flip (#290)

On production, same Slow 4G plus 4x CPU iPhone 13 profile as the 2026-11-30 addendum (5 runs, medians): first paint 1.55 s (the shell's poster; the preview painted at 4.09 s and the classic Earth home at 2.90 s), first visible 3D frame 6.98 s (8.89 s for the preview). On a fast connection: 0.27 s and 0.66 s. Details in [reference/bundle-and-loading.md](../reference/bundle-and-loading.md#the-home-on-production-after-the-flip-290-measured-2026-12-03).

The real-phone frame-rate check planned in #290 is dropped by the owner (2026-12-02): mobile is about 14% of page loads in Cloudflare Web Analytics over 30 days, so per this ADR's rule it waits for real-visitor data showing a problem. The floor policy stands.
