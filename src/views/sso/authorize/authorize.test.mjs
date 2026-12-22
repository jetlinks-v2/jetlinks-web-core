import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'
import { renderToString } from 'vue/server-renderer'
import * as i18n from 'vue-i18n'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const { descriptor } = parse(read('./index.vue'))
const script = compileScript(descriptor, { id: 'authorize', inlineTemplate: true })
const messages = Object.fromEntries(['zh', 'en', 'ja'].map(locale => [locale, JSON.parse(read(`../../../locales/lang/${locale}.json`))]))
const slot = (_, { slots }) => Vue.h('div', slots.default?.())

function load(source, imports, location = new URL('https://runtime.test/#/sso/authorize')) {
  const { code } = transformSync(source, { loader: 'ts', format: 'cjs' })
  const module = { exports: {} }
  new Function('require', 'module', 'window', code)(name => imports[name], module, { location })
  return module.exports
}

const entry = load(read('./entry.ts'), {
  '@jetlinks-web-core/router/login-session': { SSO_AUTHORIZATION_PATH: /^\/sso\/authorize$/ },
  '@jetlinks-web-core/utils/project-path': { parseRuntimePathEntry: () => ({}) },
  '@jetlinks-web-core/utils/project-runtime': { getProjectCodeFromLocation: () => '', createProjectRuntimeHref: () => '/login' },
  '@jetlinks-web-core/utils/project-storage': { isProjectStorageEnabled: () => false },
})

async function render(locale, query) {
  const page = load(script.content, {
    vue: Vue, 'vue-i18n': i18n, 'vue-router': { useRoute: () => ({ query }) },
    './AuthorizationCard.vue': slot, './entry': entry,
  })
  const app = Vue.createSSRApp(page.default)
  app.use(i18n.createI18n({ legacy: false, locale, messages }))
  app.component('a-alert', props => Vue.h('p', props.message))
  app.component('a-spin', slot)
  app.component('a-space', slot)
  app.component('a-button', slot)
  return renderToString(app)
}

for (const [code, key] of [
  ['error.sso_source_notfound', 'Sso.sourceNotFound'],
  ['error.user_already_exists', 'Sso.userAlreadyExists'],
  ['error.sso_state_invalid', 'Sso.invalidState'],
  ['error.sso_user_disabled', 'Sso.userDisabled'],
  ['access_denied', 'Sso.accessDenied'],
]) {
  test(`授权卡展示三语错误原因：${code}`, async () => {
    for (const [locale, catalog] of Object.entries(messages)) {
      const html = await render(locale, { errorCode: `  ${code} ` })
      assert.ok(catalog[key] && html.includes(catalog['Sso.rejected'].replace('{reason}', catalog[key])), html)
      assert.ok(!html.includes(code))
    }
  })
}

test('授权卡保留未知错误和优先返回的可读消息', async () => {
  for (const errorCode of ['error.sso_state_invalid_extra', 'constructor']) {
    const html = await render('zh', { errorCode })
    assert.ok(html.includes(`授权未完成：${errorCode}`), html)
  }
  for (const error of ['请联系管理员', 'Login cancelled']) {
    const html = await render('zh', { message: error, errorCode: 'access_denied' })
    assert.ok(html.includes(`授权未完成：${error}`), html)
  }
})

function watchAuthorization(context, query) {
  const path = '/sso/authorize/app-1'
  const route = Vue.reactive({ path, fullPath: `${path}?${new URLSearchParams(query)}`, query, params: { appId: 'app-1' } })
  const redirects = []
  const translations = []
  const page = load(script.content, {
    vue: Vue, 'vue-router': { useRoute: () => route },
    'vue-i18n': { useI18n: () => ({ t(key) { translations.push(key); return key } }) },
    './AuthorizationCard.vue': slot,
    './entry': { ...entry, startAuthorization: () => '/login', completeAuthorization: () => '/p_hab7ya/#/' },
  }, { replace: target => redirects.push(target) })
  const scope = Vue.effectScope()
  context.after(() => scope.stop())
  scope.run(() => page.default.setup({}, { expose() {} }))
  return { route, redirects, translations }
}

test('授权成功跳转首页后，卸载前清空路由参数不再提示缺少应用标识', async context => {
  const { route, redirects, translations } = watchAuthorization(context, { authorized: '1' })
  assert.deepEqual(redirects, ['/p_hab7ya/#/'])
  Object.assign(route, { fullPath: '/', path: '/', params: {}, query: {} })
  await Vue.nextTick()
  assert.ok(!translations.includes('Sso.missingApp'))
})

test('发起授权跳转后不再处理卸载前的授权路由变化', async context => {
  const { route, redirects, translations } = watchAuthorization(context, {})
  assert.deepEqual(redirects, ['/login'])
  Object.assign(route, { fullPath: '/sso/authorize', path: '/sso/authorize', params: {} })
  await Vue.nextTick()
  assert.ok(!translations.includes('Sso.missingApp'))
})

test('未跳转时忽略其他路由，但仍提示授权入口真实缺参', async context => {
  const { route, redirects, translations } = watchAuthorization(context, { error: 'access_denied' })
  assert.deepEqual(redirects, [])
  Object.assign(route, { fullPath: '/sso/authorize-other', path: '/sso/authorize-other', params: {}, query: {} })
  await Vue.nextTick()
  assert.ok(!translations.includes('Sso.missingApp'))
  Object.assign(route, { fullPath: '/sso/authorize', path: '/sso/authorize' })
  await Vue.nextTick()
  assert.ok(translations.includes('Sso.missingApp'))
})
