import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { transformSync } from 'esbuild'

const require = createRequire(import.meta.url)
const src = resolve(import.meta.dirname, '../src')
const langKey = 'Accept-Language'
const preferenceKey = 'jetlinks-front-language-preference'
const messages = Object.fromEntries(Object.entries({ zh: '你好', en: 'Hello', ja: 'こんにちは' })
  .map(([language, greeting]) => [`./${language}.json`, { default: { greeting } }]))
const compiled = new Map()

// 使用真实词库初始化、URL 参数工具和语言策略，仅隔离浏览器存储与导航。
function fixture({ href = 'https://runtime.example/project/#/', cache = new Map(), browser = 'zh-CN' } = {}) {
  let url = new URL(href)
  let replacements = 0
  let reloads = 0
  let i18n
  const storage = {
    getItem: key => cache.get(key) ?? null,
    setItem: (key, value) => cache.set(key, String(value)),
    removeItem: key => cache.delete(key),
  }
  const state = { scroll: 120, project: 'project' }
  const history = {
    state,
    replaceState(nextState, _title, href) {
      assert.equal(nextState, state)
      url = new URL(href, url)
      replacements++
    },
  }
  const window = { localStorage: storage, history, location: {
    get href() { return url.href },
    reload() { reloads++ },
  } }
  const document = { documentElement: { lang: '' } }
  const modules = new Map()
  const load = filename => {
    if (filename === resolve(src, 'locales/index.ts')) return { default: i18n, __esModule: true }
    if (modules.has(filename)) return modules.get(filename)
    if (!compiled.has(filename)) compiled.set(filename, transformSync(readFileSync(filename, 'utf8'), {
      loader: 'ts', format: 'cjs', define: { 'import.meta.env': '{}' },
    }).code)
    const module = { exports: {} }
    modules.set(filename, module.exports)
    new Function('require', 'module', 'exports', 'window', 'localStorage', 'navigator', 'document', compiled.get(filename))(id => {
      if (!id.startsWith('.') && !id.startsWith('@jetlinks-web-core/')) return require(id)
      const base = id.startsWith('.') ? resolve(dirname(filename), id) : resolve(src, id.slice('@jetlinks-web-core/'.length))
      return load(existsSync(`${base}.ts`) ? `${base}.ts` : resolve(base, 'index.ts'))
    }, module, module.exports, window, storage, { language: browser }, document)
    modules.set(filename, module.exports)
    return module.exports
  }
  i18n = load(resolve(src, 'locales/create.ts')).createRuntimeI18n(messages)
  const language = load(resolve(src, 'locales/frontLanguage.ts')).createFrontLanguageState(() => true)
  return { cache, i18n, language, document, url: () => url, replacements: () => replacements, reloads: () => reloads }
}

for (const [language, greeting] of Object.entries({ zh: '你好', en: 'Hello', ja: 'こんにちは' })) {
  test(`${language} 入口在创建词库前覆盖运行时旧缓存和偏好`, () => {
    const f = fixture({
      href: `https://runtime.example/project/#/?lang=${language}&token=project-token&pFrom=https%3A%2F%2Fsaas.example`,
      cache: new Map([[langKey, 'zh'], [preferenceKey, 'zh']]),
    })
    assert.equal(f.i18n.global.locale.value, language)
    assert.equal(f.i18n.global.t('greeting'), greeting)
    assert.equal(f.language.language.value, language)
    assert.equal(f.cache.get(langKey), language)
    assert.equal(f.cache.get('editor-language'), language)
    assert.equal(f.cache.get(preferenceKey), language)
    assert.equal(f.document.documentElement.lang, language === 'zh' ? 'zh-CN' : language)
    assert.equal(f.url().hash, '#/?token=project-token&pFrom=https%3A%2F%2Fsaas.example')
    assert.equal(f.replacements(), 1)
    assert.equal(f.reloads(), 0)
  })
}

for (const value of ['', 'de', 'en-US', 'EN', 'null']) {
  test(`无效入口语言 ${JSON.stringify(value)} 保留旧语言及偏好`, () => {
    const f = fixture({
      href: `https://runtime.example/project/#/overview?lang=${encodeURIComponent(value)}&token=kept`,
      cache: new Map([[langKey, 'ja'], [preferenceKey, 'ja']]),
    })
    assert.equal(f.i18n.global.locale.value, 'ja')
    assert.equal(f.cache.get(langKey), 'ja')
    assert.equal(f.cache.get(preferenceKey), 'ja')
    assert.equal(f.cache.has('editor-language'), false)
    assert.equal(f.url().hash, '#/overview?token=kept')
  })
}

test('旧链接缺少 lang 时保持缓存或浏览器默认值，不改写 URL', () => {
  const cached = fixture({ cache: new Map([[langKey, 'ja']]) })
  assert.equal(cached.i18n.global.locale.value, 'ja')
  assert.equal(cached.replacements(), 0)
  const browser = fixture({ browser: 'en-US' })
  assert.equal(browser.i18n.global.locale.value, 'en')
  assert.equal(browser.cache.size, 0)
  assert.equal(browser.replacements(), 0)
})

test('接收普通 query 入口，保留 token、项目参数、路径和已有 hash', () => {
  const f = fixture({ href: 'https://runtime.example/project/?lang=en&token=kept&pCode=project#/overview?tab=devices' })
  assert.equal(f.i18n.global.locale.value, 'en')
  assert.equal(f.url().href, 'https://runtime.example/project/?token=kept&pCode=project#/overview?tab=devices')
})

test('hash 中的语言优先，消费后同时删除 query 和 hash 内所有语言参数', () => {
  const f = fixture({ href: 'https://runtime.example/project/?lang=zh&lang=ja&source=saas#/overview?lang=en&lang=ja&pId=1&token=kept' })
  assert.equal(f.i18n.global.locale.value, 'en')
  assert.equal(f.url().href, 'https://runtime.example/project/?source=saas#/overview?pId=1&token=kept')
})

test('仅有语言参数时保留路由路径，避免留下多余问号', () => {
  const f = fixture({ href: 'https://runtime.example/project/#/overview?lang=en' })
  assert.equal(f.url().href, 'https://runtime.example/project/#/overview')
})

test('平台允许英文时，配置读取及刷新继续使用入口英文', () => {
  const f = fixture({
    href: 'https://runtime.example/project/#/?lang=en',
    cache: new Map([[langKey, 'zh'], [preferenceKey, 'zh']]),
  })
  f.language.applyFrontLanguages(['zh', 'en'], 'session')
  assert.equal(f.i18n.global.locale.value, 'en')
  const refreshed = fixture({ href: f.url().href, cache: f.cache })
  refreshed.language.applyFrontLanguages(['zh', 'en'], 'session')
  assert.equal(refreshed.i18n.global.locale.value, 'en')
  assert.equal(refreshed.replacements(), 0)
})

test('入口语言受平台白名单约束，重新启用后恢复用户偏好', () => {
  const f = fixture({ href: 'https://runtime.example/project/#/?lang=en' })
  f.language.applyFrontLanguages(['ja'], 'session')
  assert.equal(f.i18n.global.locale.value, 'ja')
  assert.equal(f.cache.get(langKey), 'ja')
  assert.equal(f.cache.get(preferenceKey), 'en')
  f.language.applyFrontLanguages(['ja', 'en'], 'session')
  assert.equal(f.i18n.global.locale.value, 'en')
})

test('运行时手动切换后刷新，不会重新应用已消费的入口语言', () => {
  const f = fixture({ href: 'https://runtime.example/project/#/?lang=en' })
  f.language.applyFrontLanguages(['zh', 'en', 'ja'], 'session')
  f.language.selectLanguage('ja')
  assert.equal(f.reloads(), 1)
  const refreshed = fixture({ href: f.url().href, cache: f.cache })
  refreshed.language.applyFrontLanguages(['zh', 'en', 'ja'], 'session')
  assert.equal(refreshed.i18n.global.locale.value, 'ja')
  assert.equal(refreshed.cache.get(preferenceKey), 'ja')
})
