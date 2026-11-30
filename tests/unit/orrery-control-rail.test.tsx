import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ControlRail } from '@/components/orrery/ControlRail'
import { DEFAULT_CRAFT_FILTER } from '@/components/orrery/craftFilter'

afterEach(cleanup)

const noop = () => undefined

function renderRail() {
  return render(
    <ControlRail
      open
      visibility={{ planets: true, orbits: true, labels: true }}
      onVisibility={noop}
      scale="exaggerated"
      onScale={noop}
      preset={null}
      onPreset={noop}
      onSelect={noop}
      craftFilter={DEFAULT_CRAFT_FILTER}
      onCraftFilter={noop}
      dsnCount={2}
    />,
  )
}

// Chris couldn't tell what "Only in DSN contact (2)" meant (#122). Tooltips don't
// exist on a phone, so each spacecraft switch carries a visible, linked hint.
describe('spacecraft switches explain themselves (#122)', () => {
  it.each([
    [/deep space/i, /Voyager 1 and 2 and New Horizons/],
    [/missions/i, /Parker, Juno, Europa Clipper/],
    [/L1 & L2/i, /JWST/],
    [/talking to Earth now/i, /Deep Space Network/],
  ])('%s has a description', (name, hint) => {
    renderRail()
    const toggle = screen.getByRole('switch', { name })
    const id = toggle.getAttribute('aria-describedby')
    expect(id).toBeTruthy()
    expect(document.getElementById(id ?? '')?.textContent).toMatch(hint)
  })

  it('spells out DSN instead of using the acronym in the label', () => {
    renderRail()
    expect(screen.getByRole('switch', { name: /talking to Earth now \(2\)/i })).toBeTruthy()
    expect(screen.queryByText(/Only in DSN contact/)).toBeNull()
  })
})

// The View presets are how you move around, so they sit near the top, not under every
// data switch three screens down (#263).
describe('group order (#263)', () => {
  it('puts View straight after Learn and Find, before the data switches', () => {
    render(
      <ControlRail
        open
        onGuide={noop}
        visibility={{ planets: true, orbits: true, labels: true }}
        onVisibility={noop}
        scale="exaggerated"
        onScale={noop}
        preset={null}
        onPreset={noop}
        onSelect={noop}
        craftFilter={DEFAULT_CRAFT_FILTER}
        onCraftFilter={noop}
        smallBodies={<h2>Dwarf planets</h2>}
        nearEarth={<h2>Near-Earth objects</h2>}
        earthOrbit={<h2>Earth orbit</h2>}
      />,
    )
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles.slice(0, 3)).toEqual(['Learn', 'Find', 'View'])
    // A folding group's heading also carries its readout (#273).
    const solar = titles.findIndex((t) => t.startsWith('Solar system'))
    expect(solar).toBeGreaterThan(-1)
    expect(titles.indexOf('View')).toBeLessThan(solar)
  })
})

// The redesign's corner chrome carries Find and the Guide button (#288): the rail it opens as a panel
// leaves them out, so there is one combobox named "Find a body". The classic rail keeps both.
describe('the rail beside the redesign’s corner chrome (#288)', () => {
  const rail = (corner: boolean) =>
    render(
      <ControlRail
        corner={corner}
        open
        onGuide={noop}
        visibility={{ planets: true, orbits: true, labels: true }}
        onVisibility={noop}
        scale="exaggerated"
        onScale={noop}
        preset={null}
        onPreset={noop}
        onSelect={noop}
      />,
    )

  it('has Find and Learn by default', () => {
    rail(false)
    expect(screen.getByRole('combobox', { name: 'Find a body' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Learn' })).toBeTruthy()
  })

  it('leaves out Find and Learn in the corner variant, and keeps View and the switches', () => {
    rail(true)
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Learn' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Find' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'View' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sun' })).toBeTruthy()
  })
})

// The scale choice is a group of pressed buttons, like the View chips, not a radiogroup
// that ignores the arrow keys (#192).
describe('scale choice (#192)', () => {
  it('is a labelled group of aria-pressed buttons', () => {
    renderRail()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    const group = screen.getByRole('group', { name: 'Scale' })
    const pressed = within(group)
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true')
    expect(pressed).toHaveLength(1)
  })
})
