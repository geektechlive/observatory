/**
 * A missing value is announced as "no data", never read as "dash" or skipped (#371): the one
 * shared place is `Readout`, which every readout and formatter string passes through.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { IssPlate } from '@/components/lens/IssPlate'
import { Readout } from '@/components/ui/Readout'
import { formatKt, formatPalermo } from '@/lib/format'
import { NO_VALUE, NO_VALUE_LABEL } from '@/lib/noValue'

afterEach(cleanup)

describe('a missing readout', () => {
  it('is announced as "no data"', () => {
    render(<Readout value={NO_VALUE} />)
    expect(screen.getByRole('img', { name: NO_VALUE_LABEL })).toBeTruthy()
  })

  it('keeps the unit out of the label when there is one', () => {
    render(<Readout value={NO_VALUE} unit="km/s" />)
    expect(screen.getByRole('img', { name: 'no data' })).toBeTruthy()
    expect(screen.getByText('km/s')).toBeTruthy()
  })

  it('announces a formatter string that came back as the placeholder', () => {
    render(
      <>
        <Readout value={formatKt(null)} />
        <Readout value={formatPalermo(undefined)} />
      </>,
    )
    expect(screen.getAllByRole('img', { name: 'no data' })).toHaveLength(2)
  })

  it('announces the ISS plate before its first fix as "no data" twice', () => {
    render(
      <IssPlate
        lat={undefined}
        lon={undefined}
        altKm={undefined}
        velKmH={undefined}
        intervalMs={5000}
      />,
    )
    expect(screen.getAllByRole('img', { name: 'no data' })).toHaveLength(2)
  })

  it('leaves a real value as plain text', () => {
    render(<Readout value="5.4" />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('5.4')).toBeTruthy()
  })
})
