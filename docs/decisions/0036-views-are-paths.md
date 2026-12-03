# 0036. Views are paths; a view's own state stays in the hash

Status: Accepted · Date: 2026-11-14

## Context

Every view lived at `/#orrery`, `/#sun` and so on. Google's JavaScript SEO basics page says to
use the History API for views and that Googlebot cannot reliably resolve fragment URLs
(https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics).
The canonical tag pinned every state to `/`, no `document.title` was set anywhere in `src/`, the
view dial was `<button>`s (so a crawler found no internal links), and unknown paths answered 200
with the home page, a soft 404. Only the home page could be indexed or ranked (#232, #233).

`/robots.txt` was Cloudflare's managed block, which nobody chose: it turned away several AI
crawlers, set `Content-Signal: ai-train=no` and had no `Sitemap:` line (#234).

## Decision

**Views are paths.** `/` is Earth (the home page), then `/orrery/`, `/sun/`, `/sky/` and
`/orbit/`. Deep-link state stays in the hash, without the view name, so ADR 0033's "the address
is the state" holds: `/orrery/#t=…&focus=…&preset=…&detail=1`, `/sky/#target=…&t=…`,
`/#layers=iss,quakes`, `/orbit/#layers=…`. Switching views pushes history to the new path; state
changes still use `replaceState`. `src/lib/viewRoute.ts` is the one reader and writer of the
address; `src/lib/viewMeta.ts` holds each view's path, title and header subtitle.

**Old links keep working.** Any `#<view>?…` form (`/#orrery?t=…`, `#/sun`, `#earth?layers=…`) is
read, and rewritten in place with `replaceState` the first time the address is read and on every
later address change, so shared links, bookmarks and a hand-typed hash all land on the new form
before any state is read.

**Static shells, no Function.** After `vite build`, `scripts/view-shells.mjs` writes
`dist/orrery/index.html`, `dist/sun/index.html`, `dist/sky/index.html` and `dist/orbit/index.html`
from `dist/index.html`. Each is the same app (same bundle, same preloads, so ADR 0017's first load
is unchanged) with its own title, description, canonical, og and twitter tags, `WebApplication`
JSON-LD and a `<noscript>` paragraph with plain links to all five views. `public/_routes.json`
still includes only `/api/*`. `index.html` carries `WebSite` and `WebApplication` JSON-LD.
`document.title` and the header subtitle follow the view.

**Unknown paths answer 404.** `public/404.html` is a self-contained page in the site's style. A
top-level `404.html` also turns off Pages' single-page-app fallback, which is what made unknown
paths answer 200 (Cloudflare, "Serving Pages": https://developers.cloudflare.com/pages/configuration/serving-pages/).

**AI crawlers are allowed.** The site presents public NASA and NOAA data, and being quotable by AI
assistants is a discovery channel. The owner decided this on 2026-11-14. `public/robots.txt` is
our own: allow all, with a `Sitemap:` line. It replaces Cloudflare's managed robots.txt, which the
owner turns off in the zone. `public/sitemap.xml` lists the five URLs; `public/llms.txt` is a
short description for assistants that read it (Google says no special files are needed for its AI
features, so it is kept short and not maintained further).

## Consequences

- Each view can be indexed, linked and shared as its own page. The dial's items are `<a href>`
  with the same look, ARIA and keyboard behaviour; a plain click navigates in the app, and
  modified clicks (new tab, new window) behave as links.
- The JSON-LD blocks need no CSP change. A `<script>` with a type that is not a JavaScript MIME
  type, `module`, `importmap` or `speculationrules` is a data block: the HTML spec's "prepare the
  script element" returns at the type check, before it asks Content Security Policy whether the
  inline script may run (https://html.spec.whatwg.org/multipage/scripting.html#prepare-the-script-element).
  `script-src` still allows no inline script.
- A new view needs a row in `viewMeta.ts` and copy in `view-shells.mjs`; `renderShell` throws if
  `index.html` loses a tag it rewrites, so a shell cannot ship with the home page's canonical.
- Costs: the build has one more step; `viewRoute.ts` and the titles are in the first load
  (153.1 to 153.8 kB gzip); history now has real paths, so a server that serves `/orrery/` must
  keep serving the shell (Pages does).
- Allowing AI crawlers means the site's content can be used to train and answer; the data is
  public NASA and NOAA data and the code is open. Revisit if crawler load shows up in the Worker's
  CPU or request counts (the `/api/*` routes are the costly ones), or if the owner's view changes.
- Not covered here: an orrery share card (#232 item 5) and the zone's robots.txt setting, which
  is a Cloudflare change made by the owner.

## Evidence

- #232, #233, #234; ADR 0033 (the address is the state), ADR 0017 (first load), ADR 0014 (the
  guide teaches through links; its lessons apply links in code, not by URL, so they did not change).
- `src/lib/viewRoute.ts`, `src/lib/viewMeta.ts`, `src/hooks/useHashView.ts`,
  `src/hooks/useViewTitle.ts`, `src/components/nav/OrbitalDial.tsx`, `scripts/view-shells.mjs`,
  `public/404.html`, `public/robots.txt`, `public/sitemap.xml`, `public/llms.txt`.
- Tests: `tests/unit/view-route.test.ts`, `view-shells.test.ts`, `crawler-files.test.ts`,
  `hash-view.test.ts`; `tests/e2e/view-paths.spec.ts`.

## Addendum, 2026-11-14 (#234): what the zone actually does with AI crawlers

The decision above said AI crawlers are allowed and that `public/robots.txt` replaces Cloudflare's managed robots.txt. Measured after landing, that is not how the zone works, and the owner chose to leave the zone as it is:

- **AI answer engines are allowed, and always were.** The zone's AI Search policy has no action and "AI user" blocks only on pages with ads (this site has none). OAI-SearchBot, ChatGPT-User, PerplexityBot and Claude-SearchBot are in neither block list, so assistants can fetch and quote the site.
- **AI training is blocked.** The zone's Training policy is Disallow with Bot Preference Sync on, which both prepends Disallow lines for GPTBot, ClaudeBot, Google-Extended, CCBot and others to every host's robots.txt and blocks those crawlers at the edge.
- **These settings are zone-wide.** Cloudflare offers no per-hostname scope for the AI policies or the managed robots.txt, so they apply to every geektechlive.com site alike. Our `public/robots.txt` still serves, below Cloudflare's block.
- Revisit by changing the zone's Training policy (one setting, every host) if the site should be used to train models.

## Addendum, 2026-11-15 (#255): the orrery's share card

The orrery card the decision left out now exists. `/orrery/` shares `og-orrery.png` (the inner solar system from above, with the live Sun) and its own alt text. The other shells keep the home card. `scripts/og-image.mjs` builds both cards, and `scripts/view-shells.mjs` sets the image per view (`SHELL_COPY[view].image`).

## Addendum 2026-11-27: path meanings change at the flip

At the flip (#292) `/` becomes the orrery ([ADR 0040](0040-the-orrery-is-home-and-data-lives-at-destinations.md)). `/orrery/` puts its canonical on `/`, and `/sun/`, `/sky/` and `/orbit/` open the orrery arrived at their stop (#289). Old hash forms are still rewritten. Before the flip, the preview switch (`?next=1`) changes `/` only, for visitors who turn it on.

## Addendum 2026-11-29 (#289): the route map

Where every old address goes at the redesign's home is `src/lib/routeMap.ts` (no imports, so Node runs it like `viewMeta.ts`; ADR 0040's addendum of this date has the decisions). `viewRoute.ts` asks it inside `legacyTarget`, so the rule above (an old address is rewritten in place before any state is read) now also covers the move to the home: `/orrery/#focus=Mars` becomes `/#place=mars`, `/sun/` becomes `/#place=sun`, `/sky/#target=…` becomes `/#sky=…&place=earth&tab=tonight`, `/orbit/` becomes `/#place=earth-orbit`, and `/#layers=quakes` becomes `/#place=earth&tab=quakes`. A view's own hash keys are still the ones listed under "Decision"; a test fails when one is added that the map does not handle. Until the flip this applies only with the preview switch on and only at `/`; `ALL_VIEWS_ARE_HOME` makes it every path. The shells keep serving at all five paths (the app does the rewrite, so a crawler that reads the HTML still finds each page); `/orrery/`'s shell puts its canonical on `/` from the flip, and the other three keep their own.

## Addendum 2026-12-03: the paths are one page (#292)

Since the flip `/`, `/orrery/`, `/sun/`, `/sky/` and `/orbit/` all load the home, and the app rewrites the address to the stop they name (`routeMap.ts`). The shells stay for crawlers: `/orrery/` canonicals to `/`, the others keep their own. A view's own hash state is the home's `place=` and `tab=`; the old `focus=`, `target=` and `layers=` keys are read once and rewritten. See ADR 0040's addendum of this date.
