export interface FluxParts {
  /** One decimal, "4.8". */
  mantissa: string
  /** The power of ten. */
  exponent: number
}

/**
 * GOES's long-band X-ray flux in W/m², split into a mantissa and a power of ten, the form the
 * flare classes are cut in (`fluxToClass`). Null for a missing, zero or non-finite flux.
 */
export function fluxParts(flux: number | null): FluxParts | null {
  if (flux === null || !Number.isFinite(flux) || flux <= 0) return null
  const [mantissa = '', exponent = ''] = flux.toExponential(1).split('e')
  return { mantissa, exponent: Number(exponent) }
}

/** What a screen reader says: "3.2 times ten to the minus 7 watts per square metre". */
export function fluxSpoken({ mantissa, exponent }: FluxParts): string {
  return `${mantissa} times ten to the ${exponent < 0 ? 'minus ' : ''}${String(Math.abs(exponent))} watts per square metre`
}
