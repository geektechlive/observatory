# 0008. The orrery is a whole page with its own dial tab, not a lens

Status: Superseded by ADR 0040 (2026-11-27); in force for the default site until the flip (#292) · Date: 2026-11-06

## Context

The owner asked for an orrery on 2026-11-06, guided by a specification document the owner
compiled. The other views (Earth, Sun, Sky, Orbit) share one layout: a lens beside a console
column. A solar system with time controls, search, an inspector, spacecraft and satellites needs
more room than a lens and a different control set.

## Decision

The owner chose a full-page 3D orrery with its own dial tab (earth, orrery, sun, sky, orbit). When
`view === 'orrery'` the page renders a lazy `OrreryPage` instead of the lens and console columns;
the ticker and footer step aside. Its renderer has its own WebGL context for the page's lifetime.
The owner also asked to "lean into the doc": every gap against the spec is explained, not quietly
dropped.

## Consequences

- The orrery's code (three.js scene, data, controls) stays out of the first load; bundle rules
  enforce it (`entry-has-no-orrery`).
- Shared parts take a view type (`ConsoleColumnView`) that excludes the orrery, and the orrery
  writes its own voice line.
- A direct `#orrery` load must not mount the Earth page first (#167).
- Revisit only if the orrery is ever folded back into the shared layout.

## Evidence

- #91, #167; commit d7b563c.
- `src/components/orrery/OrreryPage.tsx`, `src/App.tsx`.
- [reference/orrery.md](../reference/orrery.md).

## Addendum 2026-11-14 (ADR 0036)

The orrery's address is now `/orrery/`, not `#orrery`; "a direct `#orrery` load" above means a
direct load of `/orrery/` (or an old `/#orrery` link, which is rewritten to it).

## Addendum 2026-11-27: superseded by ADR 0040

The orrery becomes the home page (`/`) in the redesign, and the other views become stops inside it ([ADR 0040](0040-the-orrery-is-home-and-data-lives-at-destinations.md)). It stops being a page of its own with a dial tab. The `entry-has-no-orrery` bundle rule stays: the orrery is still lazy, behind a small entry. Until the flip (#292) this ADR describes the default site.
