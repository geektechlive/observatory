import { Label } from '@/components/ui/Label'

/**
 * The credit for the pictures the three.js globe wraps on the sphere: NASA Blue Marble
 * by day, Black Marble (Suomi NPP VIIRS) by night. Its sources ask for it, so it is a
 * licence term (#179, #312). The link goes to NASA GIBS, which serves the maps; the orrery's
 * inspector credits the same pictures in longer form (`src/lib/orrery/imagery.ts`: Visible
 * Earth for the day map, Earth Observatory via GIBS for the night map).
 */
export function GlobeImageryCredit() {
  return (
    <Label>
      Earth imagery:{' '}
      <a
        href="https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api"
        target="_blank"
        rel="noreferrer"
      >
        NASA Blue Marble, Black Marble (VIIRS)
      </a>
    </Label>
  )
}
