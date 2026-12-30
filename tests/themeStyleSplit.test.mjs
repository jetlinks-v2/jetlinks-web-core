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

test('style.css imports three-layer token sheets (core, layout, compat) without Tailwind or inline compat dump', () => {
  const styleCss = readFileSync(resolve(src, 'style.css'), 'utf8')
  const coreTokensCss = readFileSync(resolve(src, 'styles/tokens-core.css'), 'utf8')
  const layoutTokensCss = readFileSync(resolve(src, 'styles/tokens-layout.css'), 'utf8')
  const compatTokensCss = readFileSync(resolve(src, 'styles/tokens-compat.css'), 'utf8')

  const coreImportIdx = styleCss.indexOf('@import "./styles/tokens-core.css";')
  const layoutImportIdx = styleCss.indexOf('@import "./styles/tokens-layout.css";')
  const compatImportIdx = styleCss.indexOf('@import "./styles/tokens-compat.css";')

  assert.ok(coreImportIdx >= 0, 'tokens-core.css import missing')
  assert.ok(layoutImportIdx > coreImportIdx, 'tokens-layout.css import ordering invalid')
  assert.ok(compatImportIdx > layoutImportIdx, 'tokens-compat.css import ordering invalid')
  assert.doesNotMatch(styleCss, /tailwindcss|@theme\b/, 'Tailwind directives must not remain in style.css')
  assert.doesNotMatch(styleCss, /--color-jet-primary/, 'legacy compat aliases should live in tokens-compat.css')

  assert.match(coreTokensCss, /:root\s*\{[\s\S]*--primary-color:\s*#111113;[\s\S]*--color-link:\s*#2563EB;[\s\S]*--r-pill:\s*999px;/)
  assert.match(coreTokensCss, /:root\[data-theme-style="dark"\]\s*\{[\s\S]*--canvas:\s*#0B0F14;[\s\S]*--primary-color:\s*#38BDF8;/)
  assert.match(layoutTokensCss, /:root\s*\{[\s\S]*--shadow-1:[\s\S]*--code-dark-hover:/)
  assert.match(compatTokensCss, /@deprecated/)
  assert.match(compatTokensCss, /--color-jet-primary:\s*var\(--primary-color\);/)
  assert.match(compatTokensCss, /--radius-jet:\s*var\(--jet-theme-radius\);/)
  assert.doesNotMatch(compatTokensCss, /#[0-9a-fA-F]{3,8}\b/, 'tokens-compat.css must not hardcode raw hex colors')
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
  assert.equal(previewVars['--shell-surface-solid'].toLowerCase(), '#ffffff')

  const appSource = readFileSync(resolve(src, 'App.vue'), 'utf8')
  assert.match(appSource, /isLoginThemeRoute/)
  assert.match(appSource, /resolveActiveTheme/)
  assert.match(appSource, /systemStore\.themeSyncRevision/)
})

test('applyThemeColor writes minimal core runtime vars, tokens-compat maps all legacy aliases, and project shell has no blue primary hijack', () => {
  const props = new Map()
  const dataset = {}
  const prevDocument = globalThis.document
  globalThis.document = {
    documentElement: {
      dataset,
      style: {
        setProperty: (k, v) => props.set(k, v),
        removeProperty: (k) => props.delete(k),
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

    // 仅写入最小核心主色与链接变量集（不污染 20+ 兼容别名）
    assert.deepEqual([...props.keys()].sort(), [
      '--color-link',
      '--color-link-active',
      '--color-link-hover',
      '--primary-color',
      '--primary-color-2',
      '--primary-color-active',
      '--primary-color-hover',
      '--primary-color-soft',
    ])
    assert.equal(props.get('--primary-color'), '#111113')
    assert.equal(props.get('--primary-color-hover'), '#27272A')
    assert.equal(props.get('--primary-color-active'), '#09090B')
    assert.equal(props.get('--primary-color-soft'), '#F2F2F2')
    assert.equal(props.get('--primary-color-2'), '#E5E5E5')
    assert.equal(props.get('--color-link'), '#2563EB')
    assert.equal(props.get('--color-link-hover'), '#1D4ED8')
    assert.equal(props.get('--color-link-active'), '#1E40AF')

    // 默认 light / dark 切换不残留任何行内样式覆盖；仅自定义主色才写入最小覆盖
    const themeStyle = load(resolve(src, 'utils/theme-style.ts'))
    themeStyle.applyThemeStyle('light', '#111113')
    assert.equal(dataset.themeStyle, 'light')
    assert.equal(props.size, 0, 'default light theme should leave <html> inline style empty')

    themeStyle.applyThemeStyle('light', '#059669')
    assert.equal(props.get('--primary-color'), '#059669')

    themeStyle.applyThemeStyle('dark')
    assert.equal(dataset.themeStyle, 'dark')
    assert.equal(props.size, 0, 'switching back to default dark theme should clear custom inline vars')
  } finally {
    if (prevDocument === undefined) {
      delete globalThis.document
    } else {
      globalThis.document = prevDocument
    }
  }

  const coreTokensCss = readFileSync(resolve(src, 'styles/tokens-core.css'), 'utf8')
  const layoutTokensCss = readFileSync(resolve(src, 'styles/tokens-layout.css'), 'utf8')
  const compatTokensCss = readFileSync(resolve(src, 'styles/tokens-compat.css'), 'utf8')
  const defaultVarsTs = readFileSync(resolve(src, 'utils/theme-style/default-css-vars.ts'), 'utf8')

  // tokens-compat.css 完整映射所有主色与链接兼容别名
  for (const [legacy, target] of [
    ['--primary-color-1', 'var(--primary-color-soft)'],
    ['--jet-theme-primary', 'var(--primary-color)'],
    ['--jet-theme-primary-hover', 'var(--primary-color-hover)'],
    ['--jet-theme-primary-active', 'var(--primary-color-active)'],
    ['--jet-theme-primary-bg', 'var(--primary-color-soft)'],
    ['--jet-theme-primary-border', 'var(--primary-color-2)'],
    ['--jet-theme-color-primary-bg', 'var(--primary-color-soft)'],
    ['--ant-primary-color', 'var(--primary-color)'],
    ['--ant-primary-1', 'var(--primary-color-soft)'],
    ['--ant-primary-5', 'var(--primary-color-hover)'],
    ['--ant-color-primary', 'var(--primary-color)'],
    ['--ant-color-primary-bg', 'var(--primary-color-soft)'],
    ['--ant-color-primary-border', 'var(--primary-color-2)'],
    ['--ant-color-link', 'var(--color-link)'],
    ['--ant-color-link-hover', 'var(--color-link-hover)'],
    ['--ant-color-link-active', 'var(--color-link-active)'],
    ['--accent', 'var(--primary-color)'],
    ['--shell-btn-primary-bg', 'var(--primary-color)'],
    ['--shell-sider-active-bg', 'var(--bg-selected)'],
    ['--shell-sider-active-ink', 'var(--text-color)'],
    ['--shell-input-focus-border', 'var(--primary-color)'],
  ]) {
    assert.ok(compatTokensCss.includes(`${legacy}: ${target};`), `missing compat mapping: ${legacy} -> ${target}`)
  }

  // 取消项目壳蓝色劫持与旧蓝/旧天青残留
  assert.doesNotMatch(layoutTokensCss, /\.project-layout-page/, 'tokens-layout.css must not override tokens inside .project-layout-page')
  assert.doesNotMatch(layoutTokensCss, /--primary-color:\s*#2563eb/i)
  assert.doesNotMatch(layoutTokensCss, /#1E72F0|#0274b3|#035f94|#edf8fe/i)
  assert.doesNotMatch(coreTokensCss, /#0274b3|#035f94|#edf8fe|#161c24/i)
  assert.doesNotMatch(defaultVarsTs, /#1E72F0|#4096FF|#0274b3/i)

  const [lightSection, darkSection = ''] = layoutTokensCss.split(':root[data-theme-style="dark"]')
  assert.match(lightSection, /--shell-input-focus-ring:\s*0 0 0 0\.125rem rgb\(17 17 19 \/ 0\.08\);/)
  assert.match(darkSection, /--shell-input-focus-border:\s*#9BAAC0;/i)
  assert.match(darkSection, /--shell-input-focus-ring:\s*0 0 0 0\.125rem rgb\(237 243 248 \/ 0\.14\);/)
  assert.match(darkSection, /--shell-sider-active-ink:\s*#7DD3FC;/i)
})

test('single source of truth: palette.ts stays 1:1 synchronized with tokens-core.css and antd-theme.ts in both light and dark modes', () => {
  const load = createLoader({
    '@theme-config': { default: { colorPrimary: '#111113', borderRadius: 6 }, __esModule: true },
  })
  const { CORE_SEMANTIC_CSS_VARS_LIGHT, CORE_SEMANTIC_CSS_VARS_DARK } = load(resolve(src, 'utils/theme-config/palette.ts'))
  const { buildSharedAntdLightToken, buildSharedAntdComponents } = load(resolve(src, 'utils/theme-config/antd-theme.ts'))
  const coreCss = readFileSync(resolve(src, 'styles/tokens-core.css'), 'utf8')
  const layoutCss = readFileSync(resolve(src, 'styles/tokens-layout.css'), 'utf8')
  const compatCss = readFileSync(resolve(src, 'styles/tokens-compat.css'), 'utf8')

  const parseBlockVars = (css, selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`))
    assert.ok(match, `missing CSS block ${selector}`)
    return Object.fromEntries(
      [...match[1].matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()])
    )
  }

  const resolveVar = (map, key, seen = new Set()) => {
    if (seen.has(key)) throw new Error(`Circular CSS variable: ${key}`)
    seen.add(key)
    const raw = map[key]
    assert.ok(raw !== undefined, `Unresolved CSS variable: ${key}`)
    const ref = raw.match(/^var\((--[a-zA-Z0-9_-]+)\)$/)
    return ref ? resolveVar(map, ref[1], seen) : raw
  }

  const lightCore = parseBlockVars(coreCss, ':root')
  const darkCore = { ...lightCore, ...parseBlockVars(coreCss, ':root[data-theme-style="dark"]') }

  for (const [k, expected] of Object.entries(CORE_SEMANTIC_CSS_VARS_LIGHT)) {
    assert.equal(resolveVar(lightCore, k).toUpperCase(), expected.toUpperCase(), `light mismatch on ${k}`)
  }
  for (const [k, expected] of Object.entries(CORE_SEMANTIC_CSS_VARS_DARK)) {
    assert.equal(resolveVar(darkCore, k).toUpperCase(), expected.toUpperCase(), `dark mismatch on ${k}`)
  }

  // 所有兼容别名都能在浅色与暗色下无循环完整解析
  const lightAll = { ...lightCore, ...parseBlockVars(layoutCss, ':root'), ...parseBlockVars(compatCss, ':root') }
  const darkAll = { ...lightAll, ...parseBlockVars(coreCss, ':root[data-theme-style="dark"]'), ...parseBlockVars(layoutCss, ':root[data-theme-style="dark"]') }
  const compatVars = parseBlockVars(compatCss, ':root')
  for (const key of Object.keys(compatVars)) {
    for (const [mode, map] of [['light', lightAll], ['dark', darkAll]]) {
      const value = map[key]
      for (const [, ref] of value.matchAll(/var\((--[a-zA-Z0-9_-]+)/g)) {
        assert.ok(ref in map, `${mode} compat var ${key} references undefined ${ref}`)
      }
      if (/^var\(--[a-zA-Z0-9_-]+\)$/.test(value)) {
        assert.ok(resolveVar(map, key).length > 0, `${mode} compat var ${key} did not resolve`)
      }
    }
  }

  // AntD 全局与组件主题契约（主锚点炭黑 + Switch 炭黑 + Checkbox/Link 钴蓝 + Menu/Tree 轻灰）
  const antdLight = buildSharedAntdLightToken()
  assert.equal(antdLight.colorPrimary, '#111113')
  assert.equal(antdLight.colorLink, '#2563EB')
  assert.equal(antdLight.colorInfo, '#2563EB')
  assert.equal(antdLight.controlItemBgActive, '#EBEBEB')

  const antdComponents = buildSharedAntdComponents({ isDark: false, controlHeight: 32, pillButtons: true })
  assert.equal(antdComponents.Button.colorPrimary, '#111113')
  assert.equal(antdComponents.Button.colorLink, '#2563EB')
  assert.equal(antdComponents.Button.borderRadius, 999)
  assert.equal(antdComponents.Tabs.colorPrimary, '#0D0D0D')
  assert.equal(antdComponents.Radio.colorPrimary, '#111113')
  assert.equal(antdComponents.Segmented.colorBgLayout, '#F2F2F2')
  assert.equal(antdComponents.Segmented.colorBgElevated, '#FFFFFF')
  assert.equal(antdComponents.Checkbox.colorPrimary, '#2563EB')
  assert.equal(antdComponents.Switch.colorPrimary, '#111113')
  assert.equal(antdComponents.Table.controlItemBgActive, '#EFF6FF')
  assert.equal(antdComponents.Tree.controlItemBgActive, '#EBEBEB')
  assert.equal(antdComponents.Tree.colorPrimary, '#2563EB')
  assert.equal(antdComponents.Menu.colorItemBgSelected, '#EBEBEB')
  assert.equal(antdComponents.Menu.colorItemTextSelected, '#0D0D0D')
  assert.equal(antdComponents.Pagination.colorPrimary, '#111113')
  assert.equal(antdComponents.Pagination.controlHeightSM, 32)
  assert.deepEqual(buildSharedAntdComponents({ isDark: true, controlHeight: 36 }), { Pagination: { controlHeightSM: 36 } })
})
