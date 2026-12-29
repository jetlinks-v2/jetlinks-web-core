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
    '@theme-config': { default: { colorPrimary: '#161C24', borderRadius: 6 }, __esModule: true },
    './theme-color': {
      DEFAULT_THEME_COLOR: '#161C24',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim() : ''),
      applyThemeColor: (color) => color || '#161C24',
      persistThemeColor: () => {}
    },
    '@/utils/theme-color': {
      DEFAULT_THEME_COLOR: '#161C24',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim() : ''),
      applyThemeColor: (color) => color || '#161C24',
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
  assert.equal(antdDark.colorPrimary, '#38BDF8')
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

  assert.match(coreTokensCss, /:root\s*\{[\s\S]*--primary-color:\s*#161C24;[\s\S]*--r-pill:\s*999px;/)
  assert.match(layoutTokensCss, /:root\s*\{[\s\S]*--shadow-1:[\s\S]*--code-dark-hover:/)
})

test('login theme isolation locks login routes and previews to default light theme regardless of in-app theme changes', () => {
  const load = createLoader({
    '@theme-config': { default: { colorPrimary: '#161C24', borderRadius: 6 }, __esModule: true },
    './theme-color': {
      DEFAULT_THEME_COLOR: '#161C24',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim().toUpperCase() : ''),
      applyThemeColor: (color) => color || '#161C24',
      persistThemeColor: () => {}
    },
    '@/utils/theme-color': {
      DEFAULT_THEME_COLOR: '#161C24',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim().toUpperCase() : ''),
      applyThemeColor: (color) => color || '#161C24',
      persistThemeColor: () => {}
    }
  })

  const themeStyle = load(resolve(src, 'utils/theme-style.ts'))
  const loginTheme = load(resolve(src, 'utils/login-theme.ts'))

  assert.equal(loginTheme.isLoginThemeRoute({ name: 'Login', path: '/login', matched: [{}] }), true)
  assert.equal(loginTheme.isLoginThemeRoute({ name: 'SystemLogin', path: '/system/login', matched: [{}] }), true)
  assert.equal(loginTheme.isLoginThemeRoute({ name: 'Other', path: '/login/', matched: [{}] }), true)
  assert.equal(loginTheme.isLoginThemeRoute({ name: 'Console', path: '/console/index', matched: [{}] }), false)
  assert.equal(loginTheme.isLoginThemeRoute({ matched: [] }, '#/login?redirect=%2Fconsole'), true)
  assert.equal(loginTheme.isLoginThemeRoute({ matched: [] }, '#/system/login'), true)
  assert.equal(loginTheme.isLoginThemeRoute({ matched: [] }, '#/console/index'), false)

  const aiToken = themeStyle.getThemeStyleToken('ai')
  const darkToken = themeStyle.getThemeStyleToken('dark')

  const onLoginWithAi = loginTheme.resolveActiveTheme({
    isLoginRoute: true,
    themeStyle: 'ai',
    themeStyleToken: aiToken,
    themeColor: '#6E4BFF',
  })
  assert.equal(onLoginWithAi.style, 'light')
  assert.equal(onLoginWithAi.color, '#161C24')
  assert.equal(onLoginWithAi.token.colorPrimary, '#161C24')

  const onLoginWithDark = loginTheme.resolveActiveTheme({
    isLoginRoute: true,
    themeStyle: 'dark',
    themeStyleToken: darkToken,
    themeColor: '#38BDF8',
  })
  assert.equal(onLoginWithDark.style, 'light')
  assert.equal(onLoginWithDark.color, '#161C24')

  const inAppWithAi = loginTheme.resolveActiveTheme({
    isLoginRoute: false,
    themeStyle: 'ai',
    themeStyleToken: aiToken,
    themeColor: '#6E4BFF',
  })
  assert.equal(inAppWithAi.style, 'ai')
  assert.equal(inAppWithAi.color, '#6E4BFF')
  assert.equal(inAppWithAi.token, aiToken)

  const previewAntdTheme = loginTheme.buildFixedLoginAntdTheme('defaultAlgorithm')
  assert.equal(previewAntdTheme.algorithm, 'defaultAlgorithm')
  assert.equal(previewAntdTheme.token.colorPrimary, '#161C24')

  const previewVars = loginTheme.getFixedLoginPreviewCssVars()
  assert.equal(previewVars['--jet-theme-primary'], '#161C24')
  assert.equal(previewVars['--primary-color'], '#161C24')
  assert.equal(previewVars['--shell-surface-solid'], '#ffffff')

  const appSource = readFileSync(resolve(src, 'App.vue'), 'utf8')
  assert.match(appSource, /isLoginThemeRoute/)
  assert.match(appSource, /resolveActiveTheme/)
  assert.match(appSource, /systemStore\.themeSyncRevision/)
})

test('applyThemeColor injects compatible primary bg/border aliases and core token sheets omit legacy blue defaults', () => {
  const props = new Map()
  const prevDocument = globalThis.document
  globalThis.document = {
    documentElement: {
      style: {
        setProperty: (k, v) => props.set(k, v),
      },
    },
  }
  try {
    const load = createLoader({
      '@theme-config': { default: { colorPrimary: '#161C24', borderRadius: 6 }, __esModule: true },
    })
    const { applyThemeColor } = load(resolve(src, 'utils/theme-color.ts'))
    applyThemeColor('#161C24', { hover: '#242E3B', active: '#0E1319', scale1: '#EEF2F6', scale2: '#DCE3EC' })

    assert.equal(props.get('--jet-theme-primary-bg'), '#EEF2F6')
    assert.equal(props.get('--jet-theme-primary-border'), '#DCE3EC')
    assert.equal(props.get('--jet-theme-color-primary-bg'), '#EEF2F6')
    assert.equal(props.get('--ant-color-primary-bg'), '#EEF2F6')
    assert.equal(props.get('--ant-color-primary-border'), '#DCE3EC')
    assert.equal(props.get('--ant-primary-1'), '#EEF2F6')
    assert.equal(props.get('--ant-primary-5'), '#242E3B')
  } finally {
    if (prevDocument === undefined) {
      delete globalThis.document
    } else {
      globalThis.document = prevDocument
    }
  }

  const coreTokensCss = readFileSync(resolve(src, 'styles/tokens-core.css'), 'utf8')
  const layoutTokensCss = readFileSync(resolve(src, 'styles/tokens-layout.css'), 'utf8')
  const defaultVarsTs = readFileSync(resolve(src, 'utils/theme-style/default-css-vars.ts'), 'utf8')

  assert.match(coreTokensCss, /--ant-color-primary-bg:\s*var\(--primary-color-1\);/)
  assert.match(layoutTokensCss, /--ant-color-primary-bg:\s*#edf8fe;/)
  assert.doesNotMatch(layoutTokensCss, /#1E72F0/i)
  assert.doesNotMatch(defaultVarsTs, /#1E72F0|#4096FF/i)

  const [lightSection, darkSection = ''] = layoutTokensCss.split(':root[data-theme-style="dark"]')
  assert.match(lightSection, /--shell-input-focus-border:\s*#161c24;/)
  assert.match(lightSection, /--shell-input-focus-ring:\s*0 0 0 0\.125rem rgb\(22 28 36 \/ 0\.08\);/)
  assert.match(darkSection, /--shell-input-focus-border:\s*#9baac0;/)
  assert.match(darkSection, /--shell-input-focus-ring:\s*0 0 0 0\.125rem rgb\(237 243 248 \/ 0\.14\);/)
})
