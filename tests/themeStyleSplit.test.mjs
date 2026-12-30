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
    '@theme-config': { default: { colorPrimary: '#111113', borderRadius: 6 }, __esModule: true },
    './theme-color': {
      DEFAULT_THEME_COLOR: '#111113',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim() : ''),
      applyThemeColor: (color) => color || '#111113',
      persistThemeColor: () => {}
    },
    '@/utils/theme-color': {
      DEFAULT_THEME_COLOR: '#111113',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim() : ''),
      applyThemeColor: (color) => color || '#111113',
      persistThemeColor: () => {}
    }
  })

  const themeConfig = load(resolve(src, 'utils/theme-config.ts'))
  const themeStyle = load(resolve(src, 'utils/theme-style.ts'))

  assert.deepEqual(Object.keys(themeConfig.styleTokens), ['light', 'dark'])
  assert.equal(themeStyle.themeStyleTokens, themeConfig.styleTokens)
  assert.deepEqual(
    themeStyle.themeStyleOptions.map((o) => o.value),
    ['light', 'dark']
  )
  assert.equal(themeStyle.normalizeThemeStyle('dark'), 'dark')
  assert.equal(themeStyle.normalizeThemeStyle('ai'), 'light')
  assert.equal(themeStyle.normalizeThemeStyle('unknown'), 'light')

  const darkToken = themeStyle.getThemeStyleToken('dark')
  assert.equal(darkToken.label, '黑色')
  const antdDark = themeStyle.pickAntdToken(darkToken)
  assert.equal(antdDark.colorPrimary, '#38BDF8')
  assert.equal('cssVars' in antdDark, false)
  assert.equal(themeStyle.isAntdThemeTokenKey('colorPrimary'), true)
  assert.equal(themeStyle.isAntdThemeTokenKey('cssVars'), false)

  const appliedLegacyAi = themeStyle.applyThemeStyle('ai', '#6E4BFF')
  assert.equal(appliedLegacyAi.style, 'light')
  assert.equal(appliedLegacyAi.color, '#111113')
  assert.equal(appliedLegacyAi.token.label, '白色')
  assert.equal(appliedLegacyAi.token.colorLink, '#2563EB')
  assert.equal(themeStyle.getThemeStyleInitialColor('ai', '#6E4BFF'), '#111113')
  assert.equal(themeStyle.getThemeStyleInitialColor('light', '#6E4BFF'), '#111113')
  const legacyAiStates = themeStyle.getThemeStylePrimaryStateColors('ai', '#6E4BFF')
  assert.equal(legacyAiStates.colorPrimary, '#111113')
  assert.equal(legacyAiStates.colorLink, '#2563EB')

  const storage = new Map([
    ['jetlinks-theme-style', 'ai'],
    ['jetlinks-theme-color', '#6E4BFF']
  ])
  const prevLocalStorage = globalThis.localStorage
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
  }
  try {
    const persistedColors = []
    const persistedStateColors = []
    const loadWithStorage = createLoader({
      '@theme-config': { default: { colorPrimary: '#111113', borderRadius: 6 }, __esModule: true },
      './theme-color': {
        DEFAULT_THEME_COLOR: '#111113',
        normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim().toUpperCase() : ''),
        applyThemeColor: (color) => color || '#111113',
        persistThemeColor: (color, stateColors) => {
          persistedColors.push(color)
          persistedStateColors.push(stateColors)
          storage.set('jetlinks-theme-color', color)
          return color
        }
      },
      '@/utils/theme-color': {
        DEFAULT_THEME_COLOR: '#111113',
        normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim().toUpperCase() : ''),
        applyThemeColor: (color) => color || '#111113',
        persistThemeColor: (color, stateColors) => {
          persistedColors.push(color)
          persistedStateColors.push(stateColors)
          storage.set('jetlinks-theme-color', color)
          return color
        }
      }
    })
    const themeStyleWithStorage = loadWithStorage(resolve(src, 'utils/theme-style.ts'))
    const initial = themeStyleWithStorage.getInitialThemeStyleConfig()
    assert.equal(initial.style, 'light')
    assert.equal(initial.color, '#111113')

    const persisted = themeStyleWithStorage.persistThemeStyle('ai', '#6E4BFF')
    assert.equal(persisted.style, 'light')
    assert.equal(persisted.color, '#111113')
    assert.equal(storage.get('jetlinks-theme-style'), 'light')
    assert.deepEqual(persistedColors, ['#111113'])
    assert.equal(persistedStateColors[0]?.link, '#2563EB')
    assert.equal(persistedStateColors[0]?.scale1, '#F2F2F2')

    storage.set('jetlinks-theme-color', '#6E4BFF')
    themeStyleWithStorage.persistThemeStyle('ai')
    assert.equal(storage.get('jetlinks-theme-color'), '#111113')
  } finally {
    if (prevLocalStorage === undefined) {
      delete globalThis.localStorage
    } else {
      globalThis.localStorage = prevLocalStorage
    }
  }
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

  assert.match(coreTokensCss, /:root\s*\{[\s\S]*--primary-color:\s*#111113;[\s\S]*--r-pill:\s*999px;/)
  assert.match(layoutTokensCss, /:root\s*\{[\s\S]*--shadow-1:[\s\S]*--code-dark-hover:/)
})

test('login theme isolation locks login routes and previews to default light theme regardless of in-app theme changes', () => {
  const load = createLoader({
    '@theme-config': { default: { colorPrimary: '#111113', borderRadius: 6 }, __esModule: true },
    './theme-color': {
      DEFAULT_THEME_COLOR: '#111113',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim().toUpperCase() : ''),
      applyThemeColor: (color) => color || '#111113',
      persistThemeColor: () => {}
    },
    '@/utils/theme-color': {
      DEFAULT_THEME_COLOR: '#111113',
      normalizeThemeColor: (c) => (typeof c === 'string' && c.trim() ? c.trim().toUpperCase() : ''),
      applyThemeColor: (color) => color || '#111113',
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

  const darkToken = themeStyle.getThemeStyleToken('dark')

  const onLoginWithDark = loginTheme.resolveActiveTheme({
    isLoginRoute: true,
    themeStyle: 'dark',
    themeStyleToken: darkToken,
    themeColor: '#38BDF8',
  })
  assert.equal(onLoginWithDark.style, 'light')
  assert.equal(onLoginWithDark.color, '#111113')
  assert.equal(onLoginWithDark.token.colorPrimary, '#111113')

  const inAppWithDark = loginTheme.resolveActiveTheme({
    isLoginRoute: false,
    themeStyle: 'dark',
    themeStyleToken: darkToken,
    themeColor: '#38BDF8',
  })
  assert.equal(inAppWithDark.style, 'dark')
  assert.equal(inAppWithDark.color, '#38BDF8')
  assert.equal(inAppWithDark.token, darkToken)

  const previewAntdTheme = loginTheme.buildFixedLoginAntdTheme('defaultAlgorithm')
  assert.equal(previewAntdTheme.algorithm, 'defaultAlgorithm')
  assert.equal(previewAntdTheme.token.colorPrimary, '#111113')

  const previewVars = loginTheme.getFixedLoginPreviewCssVars()
  assert.equal(previewVars['--jet-theme-primary'], '#111113')
  assert.equal(previewVars['--primary-color'], '#111113')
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
      '@theme-config': { default: { colorPrimary: '#111113', borderRadius: 6 }, __esModule: true },
    })
    const { applyThemeColor } = load(resolve(src, 'utils/theme-color.ts'))
    applyThemeColor('#111113', {
      hover: '#27272A',
      active: '#09090B',
      scale1: '#F2F2F2',
      scale2: '#E5E5E5',
      link: '#2563EB',
      linkHover: '#1D4ED8',
      linkActive: '#1E40AF',
    })

    assert.equal(props.get('--jet-theme-primary-bg'), '#F2F2F2')
    assert.equal(props.get('--jet-theme-primary-border'), '#E5E5E5')
    assert.equal(props.get('--jet-theme-color-primary-bg'), '#F2F2F2')
    assert.equal(props.get('--ant-color-primary-bg'), '#F2F2F2')
    assert.equal(props.get('--ant-color-primary-border'), '#E5E5E5')
    assert.equal(props.get('--ant-primary-1'), '#F2F2F2')
    assert.equal(props.get('--ant-primary-5'), '#27272A')
    assert.equal(props.get('--ant-color-link'), '#2563EB')
    assert.equal(props.get('--ant-color-link-hover'), '#1D4ED8')
    assert.equal(props.get('--ant-color-link-active'), '#1E40AF')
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
  assert.match(layoutTokensCss, /--ant-color-primary-bg:\s*#eff6ff;/)
  assert.doesNotMatch(layoutTokensCss, /#1E72F0/i)
  assert.doesNotMatch(defaultVarsTs, /#1E72F0|#4096FF/i)

  const [lightSection, darkSection = ''] = layoutTokensCss.split(':root[data-theme-style="dark"]')
  assert.match(lightSection, /--shell-input-focus-border:\s*#111113;/)
  assert.match(lightSection, /--shell-input-focus-ring:\s*0 0 0 0\.125rem rgb\(17 17 19 \/ 0\.08\);/)
  assert.match(lightSection, /--shell-sider-active-bg:\s*#ebebeb;/)
  assert.match(lightSection, /--shell-sider-active-ink:\s*#0d0d0d;/)
  assert.match(darkSection, /--shell-input-focus-border:\s*#9baac0;/)
  assert.match(darkSection, /--shell-input-focus-ring:\s*0 0 0 0\.125rem rgb\(237 243 248 \/ 0\.14\);/)
  assert.match(darkSection, /--shell-sider-active-ink:\s*#7dd3fc;/)
})
