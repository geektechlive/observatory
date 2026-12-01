/**
 * How every panel writes a missing value (#297): an en dash, never an em dash. No imports, so the
 * first load pays for one string. `NO_VALUE_LABEL` is what a screen reader should hear for it.
 */
export const NO_VALUE = '–'
export const NO_VALUE_LABEL = 'no data'
