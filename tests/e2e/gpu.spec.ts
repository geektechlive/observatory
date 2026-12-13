/**
 * The suite draws 3D pages on the GPU (#398). Software drawing (SwiftShader) passes most
 * specs too, only at several times the CPU, so a silent fallback would go unnoticed.
 */
import { expect, test } from '@playwright/test'

test('WebGL is drawn by the GPU, not in software', async ({ page }) => {
  test.skip(process.platform !== 'darwin', 'the GPU settings are for the Mac only')
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'no WebGL'
  })
  expect(renderer).toContain('Metal')
  expect(renderer).not.toMatch(/swiftshader|software/i)
})
