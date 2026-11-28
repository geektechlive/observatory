import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Tabs, type TabSpec } from '@/next/destination/Tabs'

afterEach(cleanup)

const TABS: readonly TabSpec[] = [
  { id: 'quakes', label: 'Quakes' },
  { id: 'hazards', label: 'Hazards and weather' },
  { id: 'climate', label: 'Climate' },
]

function Harness({ onChange }: { onChange?: (id: string) => void }) {
  const [active, setActive] = useState('quakes')
  return (
    <Tabs
      label="Earth"
      idBase="t"
      tabs={TABS}
      active={active}
      onChange={(id) => {
        setActive(id)
        onChange?.(id)
      }}
    >
      <p>content of {active}</p>
    </Tabs>
  )
}

const tab = (name: string) => screen.getByRole('tab', { name })

describe('Tabs, the WAI-ARIA tabs pattern (#281)', () => {
  it('renders a labelled tablist, one tab per entry and a tabpanel named by the active tab', () => {
    render(<Harness />)
    expect(screen.getByRole('tablist', { name: 'Earth' })).toBeTruthy()
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    const panel = screen.getByRole('tabpanel')
    expect(panel.getAttribute('aria-labelledby')).toBe(tab('Quakes').id)
    expect(screen.getByRole('tabpanel', { name: 'Quakes' })).toBe(panel)
    expect(panel.textContent).toContain('content of quakes')
  })

  it('marks the active tab selected, controls the panel, and roves tabindex', () => {
    render(<Harness />)
    const quakes = tab('Quakes')
    expect(quakes.getAttribute('aria-selected')).toBe('true')
    expect(quakes.getAttribute('aria-controls')).toBe(screen.getByRole('tabpanel').id)
    expect(quakes.tabIndex).toBe(0)
    for (const name of ['Hazards and weather', 'Climate']) {
      expect(tab(name).getAttribute('aria-selected')).toBe('false')
      expect(tab(name).tabIndex).toBe(-1)
    }
  })

  it('ArrowRight and ArrowLeft move focus and select, wrapping at the ends', () => {
    render(<Harness />)
    tab('Quakes').focus()
    fireEvent.keyDown(tab('Quakes'), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tab('Hazards and weather'))
    expect(tab('Hazards and weather').getAttribute('aria-selected')).toBe('true')
    expect(tab('Hazards and weather').tabIndex).toBe(0)
    expect(tab('Quakes').tabIndex).toBe(-1)
    fireEvent.keyDown(tab('Hazards and weather'), { key: 'ArrowRight' })
    fireEvent.keyDown(tab('Climate'), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tab('Quakes'))
    fireEvent.keyDown(tab('Quakes'), { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(tab('Climate'))
  })

  it('Home and End go to the first and last tab', () => {
    render(<Harness />)
    tab('Quakes').focus()
    fireEvent.keyDown(tab('Quakes'), { key: 'End' })
    expect(document.activeElement).toBe(tab('Climate'))
    expect(tab('Climate').getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tab('Climate'), { key: 'Home' })
    expect(document.activeElement).toBe(tab('Quakes'))
  })

  it('a click selects, and the panel follows', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    fireEvent.click(tab('Climate'))
    expect(onChange).toHaveBeenCalledWith('climate')
    expect(screen.getByRole('tabpanel').textContent).toContain('content of climate')
  })

  it('keeps other keys for the page: ArrowDown and Escape are not taken', () => {
    render(<Harness />)
    const down = fireEvent.keyDown(tab('Quakes'), { key: 'ArrowDown' })
    const esc = fireEvent.keyDown(tab('Quakes'), { key: 'Escape' })
    expect(down).toBe(true)
    expect(esc).toBe(true)
  })

  it('takes the keys it uses, so the page does not also scroll or pan', () => {
    render(<Harness />)
    expect(fireEvent.keyDown(tab('Quakes'), { key: 'ArrowRight' })).toBe(false)
    expect(fireEvent.keyDown(tab('Hazards and weather'), { key: 'Home' })).toBe(false)
  })

  it('one tab: it is the tab stop, and the keys keep focus on it', () => {
    render(
      <Tabs
        label="Mars"
        idBase="m"
        tabs={[{ id: 'now', label: 'Now' }]}
        active="now"
        onChange={vi.fn()}
      >
        <p>card</p>
      </Tabs>,
    )
    const now = tab('Now')
    expect(now.tabIndex).toBe(0)
    now.focus()
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
      fireEvent.keyDown(now, { key })
      expect(document.activeElement).toBe(now)
    }
  })

  it('treats an active id that is not a tab as the first tab, so there is always a tab stop', () => {
    render(
      <Tabs label="x" idBase="x" tabs={TABS} active="gone" onChange={vi.fn()}>
        <p>c</p>
      </Tabs>,
    )
    expect(tab('Quakes').tabIndex).toBe(0)
    expect(tab('Quakes').getAttribute('aria-selected')).toBe('true')
  })
})
