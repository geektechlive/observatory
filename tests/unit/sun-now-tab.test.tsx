/**
 * The Sun stop's Now tab does not draw the Sun's disc a second time (#350): the orrery already shows
 * the Sun behind the panel, so SDO's disc with its wavelengths and region marks is drawn in Expand
 * only, where it is wide enough to read.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/components/stage/SunStage', () => ({
  SunStage: ({ size }: { size: number }) => <div data-testid="sun-stage" data-size={size} />,
}))
vi.mock('@/components/panels/SolarActivityPanel', () => ({
  SolarActivityPanel: () => <div data-testid="solar-activity" />,
}))
vi.mock('@/next/sun/SunLead', () => ({ SunLead: () => <div data-testid="sun-lead" /> }))

const { SunNowTab } = await import('@/next/sun/tabs/SunNowTab')
const { useDestination } = await import('@/next/destination/destinationStore')

afterEach(() => {
  cleanup()
  useDestination.setState({ at: null, tab: null, expanded: false })
})

describe('SunNowTab', () => {
  it('draws no disc in the short tab, only the numbers and the activity panel', () => {
    useDestination.setState({ at: 'Sun', tab: null, expanded: false })

    render(<SunNowTab objectKey="Sun">{null}</SunNowTab>)

    expect(screen.queryByTestId('sun-stage')).toBeNull()
    expect(screen.getByTestId('sun-lead')).toBeTruthy()
    expect(screen.getByTestId('solar-activity')).toBeTruthy()
  })

  it('draws the disc, large, in Expand', () => {
    useDestination.setState({ at: 'Sun', tab: null, expanded: true })

    render(<SunNowTab objectKey="Sun">{null}</SunNowTab>)

    const stage = screen.getByTestId('sun-stage')
    expect(Number(stage.getAttribute('data-size'))).toBeGreaterThan(460)
  })
})
