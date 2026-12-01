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

const EM_DASH = '—'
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
    if (literal && node.getText(sf).includes(EM_DASH)) {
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

  it('no string, template or JSX text in src/ or functions/ holds U+2014', () => {
    const hits = ROOTS.flatMap(sourceFiles)
      .filter((f) => !PENDING.has(relative(process.cwd(), f)))
      .flatMap(renderedEmDashes)
    expect(hits).toEqual([])
  })
})
