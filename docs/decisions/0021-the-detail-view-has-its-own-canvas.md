# 0021. The close-up model view has a canvas and renderer of its own, and the orrery steps aside

Status: Accepted · Date: 2026-11-10

## Context

The "Look closer" view (#203) shows one spacecraft or satellite model large, lit, and turnable
with the pointer. The orrery's single `OrreryRenderer` is built for a solar system: its camera has a
minimum distance and a minimum pixel size per body tuned for planets, a frame loop that updates
bodies, labels and the Earth frame, a stage picker, a view inset that keeps the focus clear of the
inspector, and controls that follow the focus. A devil's-advocate review of the first plan (reuse
the renderer, with a "detail mode") listed what that mode would have to guard: the frame loop,
the label positions, the stage picker, the view inset and the camera controls. Each guard
missed would be a bug of its own. `OrreryRenderer.detach()` already exists, is tested, and stops
the loop, the tick and the Sun image, takes the canvas off the page and keeps the scene.

## Decision

The owner decided (2026-11-10, on #203, replacing the issue's item 2) that the view gets its own
small canvas and `WebGLRenderer`, mounted only while the view is open. When it opens, the orrery
pauses with `detach()`. When it closes, the detail renderer is disposed in full (controls, the
model's GPU resources, `renderer.dispose()` and `forceContextLoss()`) and the orrery re-attaches
to the stage. The view is a lazy chunk with its own `check-bundle` budget. The first load grows by
18 bytes gzip (151,237 to 151,255 bytes, built at f30e69f and at this change): the entry's
preload map names one more lazy chunk, the shared GLB loader. One effect on the page owns
`attach` and `detach`.

## Consequences

- The orrery renderer gains no close-up mode, no new guard and no new state; its `schedule()` is
  still the only place a frame is requested. The detail scene is one small file and knows
  nothing of planets, labels or the picker.
- **Cost: a second WebGL context exists while the view is open**, and the orrery's own sits idle. A
  browser allows a limited number of live contexts, so the view must free its own on close; a
  test opens and closes it 30 times and checks that nothing is left, and another opens a textured
  model 12 times and checks that none of its geometries or textures remain on the GPU.
- The inspector stays mounted over the view as the facts column, so the facts are one component
  in one place, not a second copy.
- **Alternatives ruled out:**
  - _Reuse the one renderer._ It needs the guards listed above, and every guard is a new way for
    the orrery to break.
  - _A model in the main scene._ The camera's minimum distance and minimum pixel size are
    tuned for planets and spacecraft icons, so a model at inspection size breaks them.
  - _A pre-rendered image._ The model could not be turned, which is the point of the view.
- Revisit if browsers' context limits start to bite on phones (the second context is the whole
  cost), or if the orrery renderer is split so that a scene can be swapped without guards.

## Evidence

- #203 and the owner's design comment on it (2026-11-10).
- `src/components/orrery/three/DetailScene.ts` and `src/components/orrery/DetailView.tsx`.
- `OrreryPage.tsx`: the effect keyed on `detailOpen` that calls `renderer.attach(` and
  `renderer.detach()`.
- `OrreryRenderer.ts`: `detach()`, and `schedule()` guarded by `this.attached`.
- `tests/e2e/orrery-detail-view.spec.ts`: the 30-open soak, the textured-GLB soak, the detach
  check and the abort-on-close check.
- `scripts/check-bundle.mjs`: `detailViewGzip` and the `*-detail-*` rules.
- ADR 0020 and `docs/reference/satellite-models.md` for the models themselves.

## Addendum 2026-11-20: the spacecraft fly-in moved into the orrery

The fly-in (ADR 0037) now happens in the orrery itself, on its own canvas: ADR 0038. That gives `OrreryRenderer` the close-up mode this ADR kept out of it, built as this ADR's exit names: a driver outside the renderer (`flyInDriver.ts`), and a second pass for the model in a scene of its own (`nearPass.ts`). The studio close-up for satellites and for craft without DISCOS sizes keeps its own canvas, as decided here.

## Addendum 2026-11-27: Earth's renderer at arrival is open

The redesign's Earth stop needs quakes, fires, satellites and the other globe markers ([ADR 0040](0040-the-orrery-is-home-and-data-lives-at-destinations.md)). Whether the existing globe draws them on a second WebGL context or the orrery's own Earth draws them is decided by the spike in #282. The result gets an addendum here and in ADR 0040.

## Addendum 2026-11-28: Earth's markers draw on the orrery's own Earth

Decided on #282 (evidence in [the spike report](../design-history/orrery-home-2026-11/spike-earth-renderer.md), decision in ADR 0040's 2026-11-28 addenda): the Earth stop draws its markers on the orrery's own Earth, in the orrery's one WebGL context, with the globe's `GlobeLayerObjects`. There is no hand-over to `GlobeRenderer`, so the Earth stop adds no canvas; Expand's MapLibre map is the only second context there. `GlobeRenderer` and its host stay for the classic site until the flip (#292), then go. The studio close-up keeps its own canvas, as decided here. The night side returns on the orrery's Earth in #296, before the flip.

## Addendum 2026-11-30: the night side is drawn on the orrery's Earth, in the same canvas (#296)

The Earth stop's night side (city lights and the terminator) is drawn by the orrery's own Earth skin, in the orrery's one WebGL context, behind `?next=1` ([ADR 0040](0040-the-orrery-is-home-and-data-lives-at-destinations.md), addendum 2026-11-30). It adds no canvas and no hand-over, so this ADR's decision is untouched: the detail view still has its own canvas, and nothing of the Earth stop draws in a second one except Expand's map. The night map (`night-2048.webp`) is a texture on the orrery's context, loaded only while the preview is on and freed when it goes.

## Addendum 2026-12-03: the classic globe renderer is deleted (#292)

The flip removed `GlobeRenderer`, its bloom pass and its host, as the 2026-11-28 addendum said it would. `EarthMarkers` now imports `GlobeLayerObjects` from `layers.ts` directly. The orrery's one WebGL context, the studio close-up's own canvas and Expand's MapLibre map are the only contexts left.

## Addendum 2026-12-03: the detail-view e2e is rebuilt as `orrery-look-closer.spec.ts` (#383)

The flip deleted `tests/e2e/orrery-detail-view.spec.ts`, named under Evidence. Its checks were rebuilt for the home in `tests/e2e/orrery-look-closer.spec.ts`: the textured-GLB leak check, the detach check and the abort-on-close check, with three opens in each leak check instead of 30 and 12. The 30-open soak has no counterpart in the gate.
