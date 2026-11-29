import { useSolarActivity } from '@/hooks/useSolarActivity'

import { Lead } from '../earth/Lead'
import { fluxParts, fluxSpoken } from './flux'
import own from './sun.module.css'

/**
 * The top of the Sun's Now tab: the flare class GOES reads now and the flux behind it
 * (`xray.currentFlux`, which the feed carried and no panel showed). It is drawn only when the feed
 * has a flux; the stage's readout and the activity panel below say so when it has none. The flux is
 * written "3.2 × 10⁻⁷ W/m²" with a real superscript, and read out in words. The unit sits with the
 * number, not in the label, because the label is upper case and "W/M²" would read as mega.
 */
export function SunLead() {
  const { data } = useSolarActivity()
  const flux = fluxParts(data?.xray.currentFlux ?? null)
  const cls = data?.xray.currentClass ?? null
  if (flux === null || cls === null) return null
  return (
    <Lead
      numbers={[
        { value: cls, label: 'flare class now' },
        {
          value: (
            <>
              {flux.mantissa} × 10
              <sup>
                {flux.exponent < 0 ? '−' : ''}
                {Math.abs(flux.exponent)}
              </sup>
              <span className={own.unit ?? ''}> W/m²</span>
            </>
          ),
          spoken: fluxSpoken(flux),
          label: 'GOES X-ray flux',
        },
      ]}
    >
      The class is the flux in the 0.1 to 0.8 nm band: A, B and C are quiet, M is moderate, X is
      strong.
    </Lead>
  )
}
