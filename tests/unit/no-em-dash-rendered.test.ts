/**
 * No rendered em dash (#297): the writing rule is no em dashes, and a missing value is written
 * with `NO_VALUE` (an en dash, `src/lib/noValue.ts`). The scan reads the syntax tree, so comments
 * never count; only string and template literals and JSX text do.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { NO_VALUE, NO_VALUE_LABEL } from '@/lib/noValue'

/** The character itself, and every way a source file can spell it inside a literal or JSX text. */
const EM_DASH_FORMS = /—|\\u0*2014|\\u\{0*2014\}|&mdash;|&#0*8212;|&#x0*2014;/i
const ROOTS = ['src', 'functions']

/** Files another change owns for now (the ISS card, #363). Remove an entry once it is clean. */
const PENDING = new Set(['src/components/lens/IssPlate.tsx'])

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(e.name) ? [path] : []
  })
}

function renderedEmDashes(file: string): string[] {
  const text = readFileSync(file, 'utf8')
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const hits: string[] = []
  const visit = (node: ts.Node): void => {
    const literal =
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
    if (literal && EM_DASH_FORMS.test(node.getText(sf))) {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
      hits.push(`${relative(process.cwd(), file)}:${String(line + 1)}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return hits
}

describe('no rendered em dash', () => {
  it('the placeholder is an en dash with a spoken label', () => {
    expect(NO_VALUE).toBe('–')
    expect(NO_VALUE_LABEL).toBe('no data')
  })

  it('no string, template or JSX text in src/ or functions/ holds U+2014, written any way', () => {
    const hits = ROOTS.flatMap(sourceFiles)
      .filter((f) => !PENDING.has(relative(process.cwd(), f)))
      .flatMap(renderedEmDashes)
    expect(hits).toEqual([])
  })

  it('the scan sees the character, \\u and \\u{} escapes and the HTML entities', () => {
    for (const form of [
      '—',
      '\\u2014',
      '\\u{2014}',
      '\\u{02014}',
      '&mdash;',
      '&#8212;',
      '&#x2014;',
    ]) {
      expect(EM_DASH_FORMS.test(`a ${form} b`), form).toBe(true)
    }
    // An en dash is the placeholder, not a hit.
    expect(EM_DASH_FORMS.test('– \\u2013 &ndash;')).toBe(false)
  })

  it('a PENDING file still has a hit, so a cleaned file leaves the list', () => {
    for (const file of PENDING) {
      expect(renderedEmDashes(file), `${file} is clean: remove it from PENDING`).not.toEqual([])
    }
  })
})
