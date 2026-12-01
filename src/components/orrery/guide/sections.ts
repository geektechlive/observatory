/**
 * The guide's reference sections (#159): plain data, so the copy can be tested (no dashes,
 * real glossary ids) and the drawer stays a thin renderer. Every fact is one docs/reference/
 * records as checked, or something the controls themselves say; sources are named inline
 * in the comments next to the facts.
 */
import type { GlossaryId } from '@/lib/orrery/glossary'

export type Tone = 'cyan' | 'amber' | 'red' | 'bone' | 'faint' | 'comet' | 'interstellar' | 'dwarf'

export type Block =
  | { kind: 'p'; text: string }
  | { kind: 'list'; items: readonly string[] }
  | { kind: 'terms'; ids: readonly GlossaryId[] }
  | { kind: 'marks'; items: readonly { tone: Tone; name: string; text: string }[] }

export interface Section {
  id: string
  title: string
  blocks: readonly Block[]
}

export const SECTIONS: readonly Section[] = [
  {
    id: 'getting-around',
    title: 'Getting around',
    blocks: [
      {
        kind: 'p',
        text: 'The orrery is a 3D model of the solar system. You are the camera. Positions come from data, not artwork, though sizes and some distances are stretched (see “Not to scale”).',
      },
      {
        kind: 'list',
        items: [
          // three.js OrbitControls defaults, which the renderer does not change.
          'Mouse: drag to turn the view, scroll to zoom, and drag with the right button to slide it sideways.',
          'Touch: drag with one finger to turn, pinch to zoom, and drag with two fingers to slide.',
          'Keyboard: Tab moves between the labels on the stage and the controls, and Enter picks one. On the time slider the arrow keys step a day, and Shift with an arrow steps a week. Space plays and pauses the clock.',
          'Click or tap a body, craft or label to open its inspector and fly the camera there. The camera then follows it as the clock runs, until you slide the view; choose it again to follow it again. Click or tap empty space, or press Esc, to deselect; the camera stays with it until you slide the view. Esc closes this guide first, or the close-up of a model when one is open.',
          'To fly in to a spacecraft, select it and zoom in until the camera stops getting closer. Then pause, and zoom in again: scroll, pinch on a trackpad, or pinch on a touch screen. Its Look closer button does the same.',
        ],
      },
      {
        kind: 'p',
        text: 'The View buttons jump to a preset. Sun centres on the Sun. Inner reaches out to Mars and Outer to Neptune. Heliosphere frames the whole system out to 200 au, with the Voyagers. Earth–Moon shows Earth, the Moon and the L1 and L2 points, and Earth orbit shows the satellites.',
      },
    ],
  },
  {
    // The rail folds its layer groups (#273); the facts below are the switch hints the rail
    // carried in full before then (ControlRail.tsx, NeoControls.tsx, satToggles.ts).
    id: 'controls',
    title: 'The controls',
    blocks: [
      {
        kind: 'p',
        text: 'Learn, Find and View are always open. Each group of switches below them folds: press its name to open or close it, and the name says what is on even when it is folded. The rail remembers which groups you left open. When something else switches a layer on, such as a search, a link or a lesson’s Show me, its group opens and says what it switched on.',
      },
      {
        kind: 'list',
        items: [
          'Spacecraft. Deep space is Voyager 1, Voyager 2 and New Horizons, beyond the planets. Missions is Parker, Juno, Europa Clipper, Psyche, Lucy, Solar Orbiter and BepiColombo, on their way or at work. L1 & L2 observatories is JWST, SOHO, DSCOVR, ACE and Wind, parked about 1.5 million km from Earth. Only those talking to Earth now keeps the craft in radio contact with NASA’s Deep Space Network: the big dishes at Goldstone, Madrid and Canberra.',
          'Small bodies. Dwarf planets, comets, bright asteroids and the interstellar objects, all off at first so nothing extra loads (see “Finding things”).',
          'Near Earth. The asteroids passing within 0.05 au of Earth (19 lunar distances); the data covers 30 days either side of today, and the closest approach is counted from the date shown. Hazardous only keeps JPL’s “potentially hazardous” list: bigger than about 140 m, on an orbit that comes within 0.05 au of Earth’s. It is a label, not a prediction of a hit. On ESA’s risk list only keeps the objects whose orbit, as known today, leaves a tiny modelled chance of a hit within 100 years; most drop off as observations come in. The last switch draws the line from the Sun to Earth, with L1 on it: the point 1.5 million km sunward where DSCOVR and ACE sample the solar wind before it reaches us.',
          'Earth orbit. Space stations are the ISS, China’s Tiangong and the craft docked to them. Starlink is SpaceX’s internet satellites, over 11,000 in low orbit, placed from SpaceX’s own orbit data where CelesTrak has it; it is the biggest download, about 0.5 MB. GPS is the US navigation satellites, about 20,000 km up. Weather covers low orbit and the geostationary ring. Science is space telescopes and Earth-science missions, Hubble among them. Other active is every other working satellite CelesTrak tracks. Debris is the pieces of three break-ups: China’s 2007 missile test on Fengyun-1C and the 2009 collision of Iridium 33 and Cosmos 2251.',
        ],
      },
    ],
  },
  {
    id: 'time',
    title: 'Time',
    blocks: [
      {
        kind: 'p',
        text: 'The bar along the bottom is the clock, in UTC. Now returns to the present at real speed. The slider covers a year either side of its centre. The centre stays put until the clock leaves that year, then jumps to the clock. The Go to date box (on a phone, in the Controls sheet) takes YYYY-MM-DD, and a minus sign means BC.',
      },
      {
        kind: 'p',
        text: 'Play speeds run from real time (1×) up to a year a second: 1 min/s, 1 h/s, 1 day/s, 1 wk/s, 1 mo/s and 1 yr/s.',
      },
      {
        kind: 'p',
        text: 'The planets are valid from 3000 BC to 3000 AD, and the clock stops at those edges. Outside 1800 to 2050 they use JPL’s long-window table, a little less precise, and the stage says so.',
      },
      {
        kind: 'p',
        text: 'Spacecraft and moons are drawn only where JPL supplied data. Outside it the inspector says “No data for this date”, the craft is hidden but stays searchable, and the stage counts how many are hidden. Positions are never guessed past the data.',
      },
    ],
  },
  {
    id: 'finding',
    title: 'Finding things',
    blocks: [
      {
        kind: 'p',
        text: 'The Find box searches the planets, spacecraft, moons, space stations and the asteroids on a close pass. Only the stations are listed among the satellites, because 19,000 names would bury everything else.',
      },
      {
        kind: 'p',
        text: 'The Small bodies controls have four switches, all off at first so nothing extra loads: Dwarf planets (below), Comets, Bright asteroids and Interstellar objects. Comets draws the comets JPL’s magnitude forecast puts brightest tonight. Bright asteroids draws the asteroids that JPL’s H and G put brightest at the last refresh, about magnitude 11.5 or brighter; Ceres is drawn only by the Dwarf planets switch, although the Sky view lists it. Interstellar objects draws ʻOumuamua, Borisov and 3I/ATLAS, visitors from other stars. Once a switch has loaded them, they are in the Find box too.',
      },
      {
        kind: 'p',
        text: 'An asteroid’s position comes from JPL Horizons too, as daily samples for about a week around the last refresh; outside that week its marker is hidden, and its line is drawn from its orbital elements. Its brightness is an estimate from JPL’s H and G, with G = 0.15 where JPL has none. If you have shared your location in the Sky view, its inspector adds when it is above 10° in tonight’s dark and where it is highest. “See it in your sky” on a comet’s or asteroid’s inspector opens the Sky view on that object, drawn for the orrery’s clock (it works for the comets and asteroids in this week’s Tonight list); the Sky view’s Now button jumps to real time.',
      },
      {
        kind: 'p',
        text: 'A comet’s position always comes from JPL Horizons, which supplies 30 days either side of today. Outside them the comet and its line are hidden. The line is drawn from its orbital elements, as a line only. The interstellar objects follow the paths JPL gives them, from three years before they passed the Sun to five years from now. Their inspector shows the eccentricity (above 1, so the Sun cannot hold them), the speed they keep far from the Sun, the discovery date, and whether the date shown lies inside the observations the orbit is fitted to or is extrapolated from them.',
      },
      {
        kind: 'p',
        // Coverage checked against Horizons 2026-11-12 (docs/reference/orrery-data.md).
        text: 'The Dwarf planets switch draws Pluto, Ceres, Eris, Makemake and Haumea. It starts off, so nothing extra loads; a link that names one turns it on. Each position comes from JPL Horizons. Pluto is placed at the centre of mass it shares with its moon Charon, its barycentre, which JPL covers for the whole span of the clock. The other four have JPL data only from 1600 to 2500: outside those years their markers hide, their orbits stay drawn, and the stage says so. The orbit line is drawn from orbital elements for one date, so far from it the marker can sit a little off the line.',
      },
      {
        kind: 'p',
        // Charon (#99): fine samples around each data refresh only (docs/reference/orrery-data.md).
        text: 'Charon shows when Pluto or Charon is chosen. At the scale of the rest of the scene it would sit inside Pluto’s marker, so the pair is drawn to Pluto’s own scale, magnified: Charon sits about 15 of Pluto’s radii from the barycentre, as it does in space. The site carries Charon’s positions for about two weeks either side of its last data refresh; at other dates it is hidden and the stage says so.',
      },
      {
        kind: 'p',
        text: 'When nothing matches, the “Search JPL for …” option looks the name up in JPL’s Small-Body Database, which covers any asteroid or comet. The card shows its distance from the Sun and Earth and its speed, and Show in orrery draws it and flies there. JPL is asked one request at a time, so it can take a moment.',
      },
      {
        kind: 'p',
        text: 'For satellites, choose Earth orbit. The Earth orbit controls have a switch for each kind: space stations, GPS, weather, science, other active satellites, debris and Starlink. Debris and Starlink start off, because Starlink is the biggest download. Satellites show only when you are near Earth and fade out as you zoom away. Choosing a station in the Find box, the ISS for instance, opens that view and switches the stations on.',
      },
      {
        kind: 'p',
        text: 'Browse satellites, in the Earth orbit controls, lists them by kind, by orbit, by launch date, by size on radar, by owner and by the ones about to fall back to Earth, so you can find one without knowing its name. Choosing one flies there and opens its details.',
      },
    ],
  },
  {
    id: 'inspector',
    title: 'Reading the inspector',
    blocks: [
      {
        kind: 'p',
        text: 'Select anything and its inspector opens with the plain facts first. The raw numbers sit behind Scientific data. Words with a dotted underline explain themselves when you press them.',
      },
      {
        kind: 'p',
        text: 'Each number is measured or modelled. The planets are modelled: computed from JPL’s approximate orbital elements, and the inspector gives their accuracy. A spacecraft’s path comes from JPL Horizons, reconstructed from tracking up to the last contact and predicted after it. A satellite’s position is modelled from orbit data fitted at an epoch. What is measured live is the solar wind at L1 (NOAA), the Sun’s picture (NOAA’s GOES SUVI) and which craft the Deep Space Network is talking to.',
      },
      {
        kind: 'p',
        text: 'Spacecraft and satellites that have a 3D model show a Look closer button above their facts. For a spacecraft it is a fly-in, in the orrery itself: first everything slides to its true size and distance (the badge says TRUE SCALE), then the camera flies in for about four seconds to a few metres from the craft, with the Sun, the planets, the moons and the stars at their true sizes and distances from there. At its closest to the Sun, Parker Solar Probe sits against a Sun about 22 times wider than the one we see. You can also fly in by zooming, with a mouse wheel, a trackpad or a pinch on a touch screen: zoom in on a selected spacecraft until the camera stops getting closer, pause, then keep zooming in. Drag to turn round the craft, scroll or pinch to zoom, or use the arrow keys and the plus and minus buttons. Esc, Back to orrery, or zooming out until the craft is small and then zooming out again flies back out to the view you had, and focus goes back to the button. For a satellite, Look closer fills the stage with its model while the orrery pauses behind it. On a phone the facts fold away while you look closer, to give the model room: the Facts button beside the name opens them and folds them again. On the orrery a spacecraft is drawn icon-sized, the size of its marker, so Look closer is the way to see it full size. A satellite that has a model of its own, such as the ISS or Hubble, is drawn as that model in place of its dot while you have it selected, at a fixed size that is not to scale. Some models are simplified stand-ins, not the exact object, and say so. Every model shows its credit and licence: in the fly-in, under Sources, credits and licence.',
      },
      { kind: 'terms', ids: ['light-time', 'range-rate', 'dsn', 'coarse', 'epoch', 'tle-omm'] },
    ],
  },
  {
    id: 'colours',
    title: 'What the colours and marks mean',
    blocks: [
      {
        kind: 'marks',
        items: [
          {
            tone: 'cyan',
            name: 'Cyan',
            text: 'Spacecraft. A ring around one means NASA’s Deep Space Network is in contact with it right now.',
          },
          {
            tone: 'amber',
            name: 'Amber',
            text: 'An asteroid on a close pass, and also a notice or warning. On a small screen only the hazardous passes and the closest ones are named; every pass keeps its dot. On a satellite, an amber ring means Space-Track predicts it will re-enter the atmosphere soon; it shows even when that satellite’s group is switched off, with a label giving the time.',
          },
          {
            tone: 'red',
            name: 'Red',
            text: 'A potentially hazardous asteroid. The label describes its orbit and size, not a forecast of impact.',
          },
          {
            tone: 'comet',
            name: 'Pale blue',
            text: 'A comet, with its orbit line.',
          },
          {
            tone: 'interstellar',
            name: 'Violet',
            text: 'An interstellar object and its path, or an object you looked up at JPL.',
          },
          {
            tone: 'dwarf',
            name: 'Pale rose',
            text: 'A dwarf planet, with its orbit line.',
          },
          {
            tone: 'faint',
            name: 'Thin line and cross',
            text: 'A stalk from a craft down or up to the ecliptic plane, dashed when the craft is south of it, with a cross where it lands. It shows how far the craft is above or below the planets’ plane.',
          },
          {
            tone: 'faint',
            name: 'Marker on the edge',
            text: 'A deep-space craft that is off the edge of the view is shown on the rim of the stage, pointing toward it, with its distance from the Sun. A craft in a close-up that lies far beyond what you are looking at carries its distance too, so it does not read as nearby.',
          },
          {
            tone: 'faint',
            name: 'Dashed ring, “approx.”',
            text: 'The heliopause, about 121.6 au from the Sun. The real edge is a bubble, not a flat ring, and it shifts, so this ring is a rough slice of it through the planets’ plane. A craft at the same distance can sit well above or below it.',
          },
          {
            tone: 'bone',
            name: 'Satellites',
            text: 'Space stations are bone white, Starlink a muted slate grey and debris dim.',
          },
        ],
      },
    ],
  },
  {
    id: 'scale',
    title: 'Not to scale, and why',
    blocks: [
      {
        kind: 'p',
        text: 'Space is almost empty, so a true-scale picture would show nothing. The default, Big bodies, stretches distances on a log scale and draws bodies larger than life. Log distance keeps that stretched spacing but draws the bodies small. Proportional draws true distances and marks the bodies so you can find them. A NOT TO SCALE badge shows whenever the scale is stretched; in Proportional it says SIZES NOT TO SCALE, because the markers are bigger than the bodies. The enlarged Sun is wider than Parker Solar Probe’s closest passes, so its path dips inside the Sun as drawn; its facts give the real distance.',
      },
      {
        kind: 'p',
        text: 'A body is never drawn smaller than a few pixels, so even a tiny object stays visible.',
      },
      {
        kind: 'p',
        text: 'Near Earth, a separate scale takes over as you zoom in, the Earth frame. It is true to scale out to the geostationary ring and compresses distances beyond it, so the Moon, L1 and a close asteroid pass fit one picture in the right order and direction. Proportional needs no Earth frame because its distances are already true: zoom in on Earth and you come right in among the satellites, around an Earth at its true size, but the Moon is then about 30 Earth widths away and off the picture.',
      },
      { kind: 'terms', ids: ['au', 'ecliptic', 'earth-radius', 'geostationary'] },
    ],
  },
  {
    id: 'data',
    title: 'Where the data comes from',
    blocks: [
      {
        kind: 'p',
        text: 'Most of it is fetched ahead of time by a refresh job and served from a cache, so the orrery rarely waits on an agency’s server. When a copy gets old, the page says so.',
      },
      {
        kind: 'p',
        text: 'Data sources, at the foot of the controls, names each provider the orrery uses, what it gives and any credit its terms ask for. The list below adds how fresh each one is.',
      },
    ],
  },
]

/**
 * The redesign's home (#288) moves Find and the Guide button out of the rail into the page's top
 * corner, and opens the rail from a Controls button as a panel. Only the sentence that says which
 * groups are always open changes; every other fact still holds there, so the corner variant is the
 * same sections with that one paragraph swapped. The classic page keeps `SECTIONS` word for word.
 */
const CORNER_CONTROLS_INTRO: Block = {
  kind: 'p',
  text: 'Find, Following, Controls, the Guide and About are in the corner at the top of the page. Find is the search box. Controls opens this panel, where View is always open. Each group of switches below it folds: press its name to open or close it, and the name says what is on even when it is folded. The panel remembers which groups you left open. When something else switches a layer on, such as a search, a link or a lesson’s Show me, its group opens and says what it switched on.',
}

/**
 * On the redesign's home a stop's Back out, Back, Esc and a click on empty space also fly the camera
 * back out to the whole system (#304), so the classic list item that says the camera stays with a
 * deselected object is swapped for this one; the other items are the classic ones.
 */
const CLASSIC_DESELECT_ITEM = 'Click or tap a body, craft or label to open its inspector'
const CORNER_PLACES_ITEM =
  'Places and tabs: select a place and its panel opens with tabs. Expand widens a tab to its full tables and the map. The star follows a place. On a phone the Today hub is a sheet with a handle.'
const CORNER_MOTION_ITEM =
  'Pause motion, in the top-left corner, stops the slow camera drift and freezes the rings on places with news, and keeps them stopped until you press it again. It is kept in this browser, and not shown when your device asks for reduced motion.'
const CORNER_DESELECT_ITEM =
  'Click or tap a body, craft or label to open its panel and fly the camera there. The camera then follows it as the clock runs, until you slide the view; choose it again to follow it again. Back out to the solar system (the panel’s button), Back, Esc, or a click or tap on empty space closes it and flies the camera back out to the whole solar system; if you have chosen a view yourself since, the camera stays where you put it. Esc closes this guide first, or the close-up of a model when one is open.'

function cornerGettingAround(section: Section): Section {
  return {
    ...section,
    blocks: section.blocks.map((b) =>
      b.kind === 'list'
        ? {
            ...b,
            items: [
              ...b.items.map((item) =>
                item.startsWith(CLASSIC_DESELECT_ITEM) ? CORNER_DESELECT_ITEM : item,
              ),
              CORNER_PLACES_ITEM,
              CORNER_MOTION_ITEM,
            ],
          }
        : b,
    ),
  }
}

export const CORNER_SECTIONS: readonly Section[] = SECTIONS.map((s) => {
  if (s.id === 'controls') return { ...s, blocks: [CORNER_CONTROLS_INTRO, ...s.blocks.slice(1)] }
  if (s.id === 'getting-around') return cornerGettingAround(s)
  return s
})

export interface DataSource {
  name: string
  /** The id in the Data sources list, where it has one. */
  sourceId?: string
  url: string
  gives: string
  /** How fresh it is. */
  fresh: string
}

export const DATA_SOURCES: readonly DataSource[] = [
  {
    name: 'JPL Horizons',
    sourceId: 'horizons',
    url: 'https://ssd-api.jpl.nasa.gov/doc/horizons.html',
    gives: 'Where the spacecraft, Earth, the Moon and the other moons are.',
    fresh:
      'Sampled every 6 hours and shown as current for up to 72 hours. The planets do not come from here: they use JPL’s approximate orbital elements, computed in your browser.',
  },
  {
    name: 'JPL Small-Body Database',
    sourceId: 'sbdb',
    url: 'https://ssd-api.jpl.nasa.gov/doc/sbdb.html',
    gives: 'The asteroid or comet you look up, and which comets are bright enough to show.',
    fresh:
      'A lookup is kept for a day. The comets are picked again every 6 hours by the refresh job.',
  },
  {
    name: 'JPL Close Approach Data',
    sourceId: 'cad',
    url: 'https://ssd-api.jpl.nasa.gov/doc/cad.html',
    gives: 'The asteroids passing Earth, with the miss distance and its range of uncertainty.',
    fresh:
      'Asked every 6 hours, for 30 days either side of the run. Flagged as older after 36 hours.',
  },
  {
    name: 'JPL Scout',
    sourceId: 'scout',
    url: 'https://ssd-api.jpl.nasa.gov/doc/scout.html',
    gives: 'Newly found objects whose orbits are still uncertain.',
    fresh: 'Asked in the same 6-hourly run as the close approaches.',
  },
  {
    name: 'ESA NEOCC',
    sourceId: 'neocc',
    url: 'https://neo.ssa.esa.int/en/computer-access',
    gives: 'ESA’s risk list and upcoming close approaches.',
    fresh: 'Read in the same 6-hourly run as the close approaches.',
  },
  {
    name: 'CelesTrak',
    sourceId: 'celestrak',
    url: 'https://celestrak.org/NORAD/documentation/gp-data-formats.php',
    gives:
      'The orbit data for about 19,500 satellites. Starlink’s comes from CelesTrak’s supplemental data, fitted to the orbits SpaceX publishes for its satellites, wherever CelesTrak has it.',
    fresh:
      'Refreshed every 6 hours. A satellite more than 3 days from its orbit data’s epoch is hidden.',
  },
  {
    name: 'Space-Track.org',
    sourceId: 'space-track',
    url: 'https://www.space-track.org/documentation',
    gives:
      'Re-entry predictions with the orbit data of the objects listed, who owns a satellite, and when it launched.',
    fresh: 'Re-entry predictions every 6 hours. Catalogue entries and the Box Score daily.',
  },
  {
    name: 'ESA DISCOSweb',
    sourceId: 'discosweb',
    url: 'https://discosweb.esoc.esa.int/',
    gives: 'Mass, size and operator for the spacecraft and some satellites.',
    fresh: 'Read weekly.',
  },
  {
    name: 'NOAA GOES SUVI',
    sourceId: 'suvi',
    url: 'https://www.spaceweather.gov/products/goes-solar-ultraviolet-imager-suvi',
    gives: 'The live picture of the Sun.',
    fresh: 'The newest frame, checked every 10 minutes while the orrery is open.',
  },
  {
    name: 'NOAA solar wind',
    sourceId: 'solar-wind',
    url: 'https://www.spaceweather.gov/products/solar-wind',
    gives: 'The speed of the solar wind at L1.',
    fresh: 'Cached for 5 minutes and refetched every 5 minutes.',
  },
  {
    name: 'NOAA WSA-ENLIL',
    sourceId: 'enlil',
    url: 'https://www.spaceweather.gov/products/wsa-enlil-solar-wind-prediction',
    gives: 'Whether a cloud thrown off by the Sun (a CME) is forecast to reach Earth, and when.',
    fresh: 'Cached for 3 hours and refetched every 3 hours.',
  },
  {
    name: 'NASA Deep Space Network',
    sourceId: 'dsn',
    url: 'https://eyes.nasa.gov/apps/dsn-now/dsn.html',
    gives: 'Which craft the big dishes are talking to.',
    fresh: 'Checked every 15 seconds.',
  },
]

/** All the plain text of a section, for the copy checks. */
export function sectionText(s: Section): string {
  const parts: string[] = [s.title]
  for (const b of s.blocks) {
    if (b.kind === 'p') parts.push(b.text)
    else if (b.kind === 'list') parts.push(...b.items)
    else if (b.kind === 'marks') for (const m of b.items) parts.push(m.name, m.text)
  }
  return parts.join(' ')
}
