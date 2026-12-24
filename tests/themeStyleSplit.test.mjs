import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'

const src = fileURLToPath(new URL('../src/', import.meta.url))

function createLoader(stubs = {}) {
  const cache = new Map()
  const load = (filename) => {
    if (cache.has(filename)) return cache.get(filename)
    const exports = {}
    cache.set(filename, exports)
    const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true
      }
    }).outputText
    new Function('require', 'exports', code)((id) => {
      if (Object.hasOwn(stubs, id)) return stubs[id]
      if (id.startsWith('@/')) {
        const base = resolve(src, id.slice(2))
        return load(existsSync(`${base}.ts`) ? `${base}.ts` : resolve(base, 'index.ts'))
      }
      if (id.startsWith('.')) {
        const base = resolve(dirname(filename), id)
        return load(existsSync(`${base}.ts`) ? `${base}.ts` : resolve(base, 'index.ts'))
      }
      throw new Error(`Unexpected dependency: ${id}`)
    }, exports)
    return exports
  }
  return load
}

test('theme-style and theme-config splits preserve exports, tokens, and runtime behavior without circular deps', () => {
  const load = createLoader({
    '@theme-config': { default: { colorPrimary: '#282342', borderRadius: 6 }, __esModule: true },
    './theme-color': {
      DEFAULT_THEME_COLOR: '#282342',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim() : ''),
      applyThemeColor: (color) => color || '#282342',
      persistThemeColor: () => {}
    },
    '@/utils/theme-color': {
      DEFAULT_THEME_COLOR: '#282342',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim() : ''),
      applyThemeColor: (color) => color || '#282342',
      persistThemeColor: () => {}
    }
  })

  const themeConfig = load(resolve(src, 'utils/theme-config.ts'))
  const themeStyle = load(resolve(src, 'utils/theme-style.ts'))

  assert.deepEqual(Object.keys(themeConfig.styleTokens), ['light', 'dark', 'ai'])
  assert.equal(themeStyle.themeStyleTokens, themeConfig.styleTokens)
  assert.deepEqual(
    themeStyle.themeStyleOptions.map((o) => o.value),
    ['light', 'dark', 'ai']
  )
  assert.equal(themeStyle.normalizeThemeStyle('dark'), 'dark')
  assert.equal(themeStyle.normalizeThemeStyle('ai'), 'ai')
  assert.equal(themeStyle.normalizeThemeStyle('unknown'), 'light')

  const darkToken = themeStyle.getThemeStyleToken('dark')
  assert.equal(darkToken.label, '黑色')
  const antdDark = themeStyle.pickAntdToken(darkToken)
  assert.equal(antdDark.colorPrimary, '#5B6778')
  assert.equal('cssVars' in antdDark, false)
  assert.equal(themeStyle.isAntdThemeTokenKey('colorPrimary'), true)
  assert.equal(themeStyle.isAntdThemeTokenKey('cssVars'), false)

  const appliedAi = themeStyle.applyThemeStyle('ai')
  assert.equal(appliedAi.style, 'ai')
  assert.equal(appliedAi.color, '#6E4BFF')
  assert.equal(appliedAi.token.label, 'AI')
})

test('style.css imports split token sheets before :root legacy compat variables without Tailwind', () => {
  const styleCss = readFileSync(resolve(src, 'style.css'), 'utf8')
  const coreTokensCss = readFileSync(resolve(src, 'styles/tokens-core.css'), 'utf8')
  const layoutTokensCss = readFileSync(resolve(src, 'styles/tokens-layout.css'), 'utf8')

  const coreImportIdx = styleCss.indexOf('@import "./styles/tokens-core.css";')
  const layoutImportIdx = styleCss.indexOf('@import "./styles/tokens-layout.css";')
  const compatRootIdx = styleCss.indexOf(':root {')

  assert.ok(coreImportIdx >= 0, 'tokens-core.css import missing')
  assert.ok(layoutImportIdx > coreImportIdx, 'tokens-layout.css import ordering invalid')
  assert.ok(compatRootIdx > layoutImportIdx, '@import must precede :root compatibility block')
  assert.doesNotMatch(styleCss, /tailwindcss|@theme\b/, 'Tailwind directives must not remain in style.css')
  assert.match(styleCss, /:root\s*\{[\s\S]*--color-jet-primary:\s*var\(--jet-theme-primary\);[\s\S]*--radius-jet:\s*var\(--jet-theme-radius\);/)

  assert.match(coreTokensCss, /:root\s*\{[\s\S]*--primary-color:\s*#282342;[\s\S]*--r-pill:\s*999px;/)
  assert.match(layoutTokensCss, /:root\s*\{[\s\S]*--shadow-1:[\s\S]*--code-dark-hover:/)
})
