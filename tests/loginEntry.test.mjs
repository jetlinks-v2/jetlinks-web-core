import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { test } from 'node:test'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'

const require = createRequire(import.meta.url)
const root = resolve(import.meta.dirname, '..')
const messages = JSON.parse(readFileSync(resolve(root, 'src/locales/lang/zh.json'), 'utf8'))
const node = (type, text = '') => ({ type, text, props: {}, children: [], parent: null })
const detach = child => {
  const siblings = child.parent?.children
  if (siblings) siblings.splice(siblings.indexOf(child), 1)
  child.parent = null
}
const renderer = Vue.createRenderer({
  createElement: type => node(type), createText: text => node('text', text),
  createComment: text => node('comment', text),
  setText: (element, text) => { element.text = text },
  setElementText: (element, text) => { element.text = text; element.children = [] },
  patchProp: (element, key, _previous, value) => { element.props[key] = value },
  insert(child, parent, anchor) {
    detach(child)
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, child)
    child.parent = parent
  },
  remove: detach, parentNode: child => child.parent,
  nextSibling: child => child.parent?.children[child.parent.children.indexOf(child) + 1],
})
const descendants = parent => [parent, ...parent.children.flatMap(descendants)]
const flush = async () => { await Vue.nextTick(); await setImmediate(); await Vue.nextTick() }
const storage = () => {
  const values = new Map()
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
}

// Mount the production login, password form and login hooks; replace HTTP and component-library primitives.
const fixture = async (t, {
  origin = 'https://runtime.example.com',
  pathname = '/ht_device/',
  environment = 'saas',
  page = false,
  front = {},
  base = '/',
  providers = [{ id: 'mobile' }, { id: 'email' }],
  bindings = [{ id: 'enterprise', name: '企业 SSO', provider: 'oauth2' }],
  realCodeLogin = false,
} = {}) => {
  const previous = Object.fromEntries(['window', 'location', 'localStorage', 'sessionStorage'].map(key => [key, globalThis[key]]))
  const parsedOrigin = new URL(origin)
  const location = {
    origin: parsedOrigin.origin,
    protocol: parsedOrigin.protocol,
    pathname,
    hash: '#/login',
    href: `${parsedOrigin.origin}${pathname}#/login`,
    replace: () => assert.fail('login must preserve its entry URL'),
  }
  globalThis.location = location
  globalThis.window = { location, innerWidth: 1440, addEventListener() {}, removeEventListener() {}, open() {} }
  globalThis.localStorage = storage()
  globalThis.sessionStorage = storage()
  sessionStorage.setItem('saas-manager-ui:login-redirect', `${pathname}#/overview`)
  const route = Vue.ref({ fullPath: '/login' })
  const calls = [], successes = [], cache = new Map()
  const response = result => Promise.resolve({ success: true, result })
  const system = Vue.reactive({
    layout: { title: 'Platform', logo: '/logo.png' }, systemInfo: { front }, language: 'zh',
    querySingleInfo: () => response(front),
  })
  const loginResponse = { next: () => response({ token: 'new-token' }) }
  const api = {
    captchaConfig: () => response({ enabled: true, type: 'image', loginWithVerify: false }),
    encryptionConfig: () => response({ encrypt: { enabled: false } }),
    getIdentityProviders: () => response(providers),
    bindInfoWithoutProjectContext: () => response(bindings),
    codeUrlWithoutProjectContext: () => { calls.push({ type: 'captcha' }); return response({ key: 'image-key', base64: 'data:image/png;base64,dGVzdA==' }) },
    loginWithoutProjectContext: data => { calls.push({ type: 'login', data }); return loginResponse.next() },
    identityRequest: data => { calls.push({ type: 'identity', data }); return response({ intervalSeconds: 60, requestId: 'request', token: 'challenge', context: { channel: data.provider } }) },
    identityConfirm: data => { calls.push({ type: 'confirm', data }); return response({ token: 'identity-token' }) },
  }
  const loginSuccessHandler = { run: async (...args) => successes.push(args) }
  const control = type => Vue.defineComponent({
    inheritAttrs: false, props: ['value'], emits: ['update:value'],
    setup(props, { attrs, emit, slots }) {
      return () => Vue.h('input', { ...attrs, type, value: props.value, onInput: event => emit('update:value', event.target.value) }, slots.addonAfter?.())
    },
  })
  const box = tag => Vue.defineComponent({
    inheritAttrs: false,
    setup: (_props, { attrs, slots }) => () => Vue.h(tag, attrs, slots.default?.()),
  })
  const ui = {
    Form: Vue.defineComponent({ props: ['model', 'rules'], emits: ['finish'], setup: (_props, { emit, slots }) => () => Vue.h('form', { onSubmit: () => emit('finish') }, slots.default?.()) }),
    FormItem: box('form-item'), Input: control('text'), InputPassword: control('password'),
    Checkbox: box('checkbox'), Button: box('button'), Popover: box('popover'),
    message: Object.fromEntries(['info', 'warn', 'error', 'success'].map(type => [type, text => calls.push({ type, text })])),
  }
  const dependencies = {
    vue: Vue, 'vue-router': { useRouter: () => ({ currentRoute: route }) }, 'ant-design-vue': ui,
    '@jetlinks-web-core/locales': { global: { t: key => messages[key] || key } },
    '@jetlinks-web-core/api/login': api,
    '@jetlinks-web-core/store/system': { useSystemStore: () => system },
    '@jetlinks-web-core/utils/consts': { langKey: 'lang', ruleEditorKey: 'rule-lang' },
    '@jetlinks-web/utils': { encrypt: value => value, onlyMessage() {}, LocalStore: { set() {} } },
    '@jetlinks-web-core/utils/project-runtime': { getProjectCodeFromLocation: () => environment ? pathname.split('/').filter(Boolean)[0] || '' : '' },
    '@jetlinks-web-core/utils/request-context': { getApplicationAccessContext: () => ({ apiUrl: '/current-api' }) },
    '@jetlinks-web/constants': { TOKEN_KEY: 'X-Access-Token', TOKEN_KEY_URL: ':token' },
    '@jetlinks-web-core/components/Captcha': box('captcha'),
    '@jetlinks-web/hooks': {
      useRequest(fn, options = {}) {
        const data = Vue.ref()
        const run = async (...args) => {
          const result = await fn(...args)
          data.value = options.onSuccess?.(result) ?? result.result
          return result
        }
        if (options.immediate !== false) void run()
        return { data, run }
      },
    },
  }
  const load = filename => {
    if (cache.has(filename)) return cache.get(filename)
    let source = readFileSync(filename, 'utf8')
    if (filename.endsWith('.vue')) {
      const { descriptor, errors } = parse(source, { filename })
      assert.deepEqual(errors, [])
      source = compileScript(descriptor, { id: 'login-entry-test', inlineTemplate: true }).content
    }
    const { code } = transformSync(source, { loader: 'ts', format: 'cjs', define: { 'import.meta.env': JSON.stringify({ VITE_APP_ENVIRONMENT: environment, VITE_APP_BASE_API: '/api', BASE_URL: base }) } })
    const module = { exports: {} }
    cache.set(filename, module.exports)
    new Function('require', 'module', 'exports', code)(name => {
      if (name in dependencies) return dependencies[name]
      if (name.endsWith('/useLoginSuccess') || name === './useLoginSuccess') return { useLoginSuccess: () => ({ handleLoginSuccess: (...args) => loginSuccessHandler.run(...args) }) }
      if (name.endsWith('/CodeLogin.vue') && !realCodeLogin) return Vue.defineComponent({ props: ['providers', 'type'], setup: props => () => Vue.h('code-login', { providers: props.providers, type: props.type }) })
      if (name.endsWith('/WechatScanLogin.vue') || name.endsWith('/MobileWechatLogin.vue')) return box('wechat')
      if (name.endsWith('.png')) return '/login-image.png'
      if (name.startsWith('@jetlinks-web-core/')) return load(resolve(root, 'src', `${name.slice('@jetlinks-web-core/'.length)}.ts`))
      if (name.startsWith('.')) return load(resolve(dirname(filename), /\.(vue|ts)$/.test(name) ? name : `${name}.ts`))
      return require(name)
    }, module, module.exports)
    cache.set(filename, module.exports)
    return module.exports
  }
  const container = node('root')
  const app = renderer.createApp(load(resolve(root, page ? 'src/views/login/index.vue' : 'src/views/login/components/Login.vue')).default)
  app.component('AIcon', box('icon'))
  app.component('a-button', ui.Button)
  app.component('a-popover', ui.Popover)
  let unmounted = false
  const unmount = () => {
    if (unmounted) return
    unmounted = true
    app.unmount()
  }
  t.after(() => {
    unmount()
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  })
  app.mount(container)
  await flush()
  return { app: { unmount }, container, calls, successes, route, system, loginSuccessHandler, loginResponse, all: () => descendants(container), redirect: () => sessionStorage.getItem('saas-manager-ui:login-redirect') }
}

for (const environment of ['saas', '']) {
  for (const background of ['', 'images/login/login.png', '/images/login/login.png', 'https://files.example/custom.png']) {
    test(`${environment || 'private'} login renders configured background or the compatible default: ${background || 'unset'}`, async t => {
      const f = await fixture(t, { environment, page: true, base: '/runtime/', front: { background, recordNumber: '粤ICP备12345678号', showRecordNumber: true } })
      const layout = () => f.all().find(element => element.props.class?.includes('login-container'))
      const style = layout().props.style['--login-bg-image']
      const custom = background.startsWith('https:') || !environment && !!background
      assert.equal(style.includes('var(--jet-login-bg-image'), !custom)
      assert.ok(style.includes(background.startsWith('https:') ? background : environment ? '/login-image.png' : '/runtime/images/login/login.png'), style)
      assert.ok(f.all().some(element => element.props.class === 'login-record' && element.text.includes('粤ICP备12345678号')))
      f.system.systemInfo.front = { background: '/api/upload/new.png', recordNumber: 'hidden', showRecordNumber: false }
      await flush()
      assert.equal(layout().props.style['--login-bg-image'], 'url("/api/upload/new.png")')
      assert.equal(f.all().some(element => element.props.class === 'login-record'), false)
      assert.equal(f.calls.some(call => call.type === 'login'), false)
    })
  }
}

for (const entry of [
  { pathname: '/' },
  { pathname: '/ht_device/' },
  { pathname: '/application-a/' },
  { pathname: '/iot/', environment: '' },
]) {
  test(`new login remains visible at ${entry.pathname} (${entry.environment ?? 'saas'})`, async t => {
    const f = await fixture(t, entry)
    assert.equal(f.all().filter(element => element.type === 'form').length, 1)
    assert.ok(f.all().some(element => element.type === 'h2' && element.text === messages['Login.passwordTitle']))
    assert.equal(f.calls.filter(call => call.type === 'captcha').length, 1)
    assert.ok(f.all().some(element => element.type === 'img' && element.props.src.startsWith('data:image/')))
    assert.ok(f.all().some(element => element.props['aria-label'] === messages['Login.codeTab']))
    const redirect = f.redirect()
    f.route.value = { fullPath: '/login?redirect=%2Foverview' }
    await flush()
    assert.equal(f.all().filter(element => element.type === 'form').length, 1)
    assert.equal(f.redirect(), redirect)
  })
}

test('login background and SSO icon use the current API before sign-in without changing public URLs', async t => {
  const background = 'http://old.example/proxy/file/login.jpg?accessKey=a%2Bb'
  const ssoLogo = 'http://old.example/file/provider.png'
  const bindings = [{ id: 'enterprise', name: 'SSO', provider: 'oauth2', logoUrl: ssoLogo }]
  const f = await fixture(t, { page: true, front: { background }, bindings })
  const layout = f.all().find(element => element.props.class?.includes('login-container'))
  const expected = url => '/current-api/file/_read?' + new URLSearchParams({ url })
  assert.equal(layout.props.style['--login-bg-image'], 'url("' + expected(background) + '")')
  assert.ok(f.all().some(element => element.type === 'img' && element.props.src === expected(ssoLogo)))
  assert.equal(f.system.systemInfo.front.background, background)
  assert.equal(f.calls.some(call => call.type === 'login'), false)
})

test('login background and logo fall back once to no-referrer external URLs and then restore defaults', async t => {
  const background = 'https://other.example/api/file/login-bg.jpg?accessKey=bg'
  const logo = 'https://other.example/api/file/brand-logo.jpg?accessKey=logo'
  const expected = url => '/current-api/file/_read?' + new URLSearchParams({ url })
  const f = await fixture(t, { origin: 'http://localhost:9200', page: true, front: { background, logo } })

  const layout = () => f.all().find(element => element.props.class?.includes('login-container'))
  const backdrop = () => f.all().find(element => element.props.class?.includes('login-backdrop'))
  const bgImg = () => f.all().find(element => element.type === 'img' && element.props.class === 'login-backdrop__image')
  const logoImg = () => f.all().find(element => element.type === 'img' && element.props.class === 'login-brand__logo')

  assert.equal(bgImg().props.src, expected(background))
  assert.equal(bgImg().props.referrerpolicy, undefined)
  assert.ok(backdrop().props.class.includes('login-backdrop--image'))
  assert.equal(logoImg().props.src, expected(logo))
  assert.equal(logoImg().props.referrerpolicy, undefined)

  // First failure falls back once to the raw external URL with no-referrer.
  bgImg().props.onError()
  logoImg().props.onError()
  await flush()
  assert.equal(bgImg().props.src, background)
  assert.equal(bgImg().props.referrerpolicy, 'no-referrer')
  assert.equal(layout().props.style['--login-bg-image'], `url("${background}")`)
  assert.equal(logoImg().props.src, logo)
  assert.equal(logoImg().props.referrerpolicy, 'no-referrer')

  // Second failure restores the default dot-grid background and /logo.png without retry loops.
  bgImg().props.onError()
  logoImg().props.onError()
  await flush()
  assert.equal(bgImg(), undefined)
  assert.equal(layout().props.class.includes('login-container--custom-bg'), false)
  assert.ok(layout().props.style['--login-bg-image'].includes('var(--jet-login-bg-image'))
  assert.equal(logoImg().props.src, '/logo.png')
  assert.equal(logoImg().props.referrerpolicy, undefined)
  logoImg().props.onError()
  await flush()
  assert.equal(logoImg().props.src, '/logo.png')

  // Updating front config resets both images back to primary /file/_read.
  const nextBg = 'https://other.example/api/file/next-bg.jpg?accessKey=bg2'
  const nextLogo = 'https://other.example/api/file/next-logo.jpg?accessKey=logo2'
  f.system.systemInfo.front = { background: nextBg, logo: nextLogo }
  await flush()
  assert.equal(bgImg().props.src, expected(nextBg))
  assert.equal(bgImg().props.referrerpolicy, undefined)
  assert.equal(logoImg().props.src, expected(nextLogo))
  assert.equal(logoImg().props.referrerpolicy, undefined)
})

test('login background and logo block unsafe HTTPS-to-HTTP downgrade and same-origin fallback retries', async t => {
  const httpBg = 'http://legacy.example/api/file/login-bg.jpg?accessKey=bg'
  const sameOriginLogo = 'https://runtime.example.com/api/file/logo.jpg?accessKey=logo'
  const f = await fixture(t, {
    origin: 'https://runtime.example.com',
    page: true,
    front: { background: httpBg, logo: sameOriginLogo },
  })
  const bgImg = () => f.all().find(element => element.type === 'img' && element.props.class === 'login-backdrop__image')
  const logoImg = () => f.all().find(element => element.type === 'img' && element.props.class === 'login-brand__logo')

  bgImg().props.onError()
  logoImg().props.onError()
  await flush()
  assert.equal(bgImg(), undefined)
  assert.equal(logoImg().props.src, '/logo.png')
  assert.equal(logoImg().props.referrerpolicy, undefined)
})

test('switching login methods keeps the project entry and its saved redirect', async t => {
  const f = await fixture(t, {
    bindings: [
      { id: 'wx-main', name: '主公众号', provider: 'wechat-official-account', config: { appId: 'wx123' } },
      { id: 'enterprise', name: '企业 SSO', provider: 'oauth2' },
    ],
  })
  const redirect = f.redirect()
  f.all().find(element => element.props['aria-label'] === messages['Login.codeTab']).props.onClick()
  await flush()
  assert.ok(f.all().some(element => element.type === 'code-login' && element.props.providers?.mobile && element.props.providers?.email))
  f.all().find(element => element.props['aria-label'] === messages['Login.wechatScanAction']).props.onClick()
  await flush()
  assert.ok(f.all().some(element => element.type === 'wechat'))
  f.all().find(element => element.type === 'button' && element.props.class === 'back-button').props.onClick()
  await flush()
  assert.equal(f.all().filter(element => element.type === 'form').length, 1)
  assert.equal(f.redirect(), redirect)
  assert.equal(location.pathname, '/ht_device/')
})

test('code login auto-detects mobile and email providers and submits the resolved provider', async t => {
  const f = await fixture(t, { realCodeLogin: true })
  f.all().find(element => element.props['aria-label'] === messages['Login.codeTab']).props.onClick()
  await flush()

  const identityInput = f.all().find(element => element.type === 'input' && element.props.name === 'login-identity')
  identityInput.props.onInput({ target: { value: '13800138000' } })
  await flush()
  const sendBtn = f.all().find(element => element.type === 'button' && element.props.class?.includes('code-btn'))
  sendBtn.props.onClick()
  await flush()
  assert.deepEqual(f.calls.find(call => call.type === 'identity')?.data, { provider: 'mobile', identity: '13800138000' })

  identityInput.props.onInput({ target: { value: 'ops@jetlinks.cn' } })
  await flush()
  sendBtn.props.onClick()
  await flush()
  const identityCalls = f.calls.filter(call => call.type === 'identity')
  assert.deepEqual(identityCalls.at(-1)?.data, { provider: 'email', identity: 'ops@jetlinks.cn' })
})

test('code login submits the current challenge and does not send an expired one', async t => {
  const f = await fixture(t, { realCodeLogin: true })
  f.all().find(element => element.props['aria-label'] === messages['Login.codeTab']).props.onClick()
  await flush()
  const enter = (name, value) => f.all().find(element => element.props.name === name).props.onInput({ target: { value } })
  enter('login-identity', 'ops@jetlinks.cn')
  await flush()
  f.all().find(element => element.type === 'button' && element.props.class?.includes('code-btn')).props.onClick()
  await flush()
  enter('login-code', '123456')
  await flush()
  const submit = () => f.all().find(element => element.type === 'form').props.onSubmit()
  const challenge = sessionStorage.getItem('identity')
  sessionStorage.removeItem('identity')
  submit()
  await flush()
  assert.equal(f.calls.some(call => call.type === 'confirm'), false)
  sessionStorage.setItem('identity', challenge)
  submit()
  await flush()
  assert.deepEqual(f.calls.filter(call => call.type === 'confirm').map(call => call.data), [{
    requestId: 'request', token: 'challenge', context: { channel: 'email' }, params: { code: '123456' }, provider: 'email',
  }])
  assert.deepEqual(f.successes, [['identity-token', { username: undefined }]])
})

for (const [count, expectedLayout] of [[0, null], [1, '1'], [2, '2'], [3, '3'], [5, 'more']]) {
  test(`other login methods adapt centered grid layout for ${count} SSO bindings`, async t => {
    const bindings = Array.from({ length: count }, (_, idx) => ({
      id: `sso-${idx + 1}`,
      name: `SSO-${idx + 1}`,
      provider: 'oauth2',
    }))
    const f = await fixture(t, { bindings })
    const list = f.all().find(element => element.props.class === 'method-list')
    if (expectedLayout === null) {
      assert.equal(list, undefined)
    } else {
      assert.equal(list?.props['data-layout'], expectedLayout)
    }
  })
}

for (const username of ['operator', 'operator@ht_device']) {
  test(`unified password login submits ${username} with its image verification`, async t => {
    const f = await fixture(t)
    for (const [name, value] of [['login-account', username], ['login-password', 'fixture-password'], ['login-verify-code', '1234']]) {
      f.all().find(element => element.type === 'input' && element.props.name === name).props.onInput({ target: { value } })
    }
    await flush()
    f.all().find(element => element.type === 'form').props.onSubmit()
    await flush()
    assert.ok(f.calls.some(call => call.type === 'login'), JSON.stringify(f.calls))
    assert.deepEqual(f.calls.find(call => call.type === 'login').data, {
      username, password: 'fixture-password', verifyCode: '1234', verifyKey: 'image-key', expires: 7 * 24 * 60 * 60 * 1000,
    })
    assert.deepEqual(f.successes, [['new-token', { username }]])
  })
}

test('post-login initialization failure reports error instead of fake success and blocks duplicate submits', async t => {
  const f = await fixture(t)
  let release
  const originalError = console.error
  console.error = () => {}
  t.after(() => { console.error = originalError })
  f.loginSuccessHandler.run = () => new Promise((_, reject) => { release = () => reject(new Error('detail timeout')) })
  for (const [name, value] of [['login-account', 'operator'], ['login-password', 'fixture-password'], ['login-verify-code', '1234']]) {
    f.all().find(element => element.type === 'input' && element.props.name === name).props.onInput({ target: { value } })
  }
  await flush()
  const form = f.all().find(element => element.type === 'form')
  form.props.onSubmit()
  form.props.onSubmit()
  await flush()
  assert.equal(f.calls.filter(call => call.type === 'login').length, 1)
  release()
  await flush()
  assert.equal(f.calls.some(call => call.type === 'success'), false)
  assert.equal(f.calls.some(call => call.type === 'error' && call.text === messages['Login.loginFailed']), true)
})

test('HTTP 200 login business failure shows feedback and refreshes captcha', async t => {
  const f = await fixture(t)
  f.loginResponse.next = () => Promise.resolve({ success: false, message: '账号已锁定', result: {} })
  for (const [name, value] of [['login-account', 'operator'], ['login-password', 'fixture-password'], ['login-verify-code', '1234']]) {
    f.all().find(element => element.type === 'input' && element.props.name === name).props.onInput({ target: { value } })
  }
  await flush()
  const captchaBefore = f.calls.filter(call => call.type === 'captcha').length
  f.all().find(element => element.type === 'form').props.onSubmit()
  await flush()
  assert.equal(f.successes.length, 0)
  assert.equal(f.calls.some(call => call.type === 'error' && call.text === '账号已锁定'), true)
  assert.equal(f.calls.filter(call => call.type === 'captcha').length, captchaBefore + 1)
})

test('unmounting the login component cancels late login completion and feedback', async t => {
  const f = await fixture(t)
  let resolveLogin
  f.loginResponse.next = () => new Promise(resolve => { resolveLogin = resolve })
  for (const [name, value] of [['login-account', 'operator'], ['login-password', 'fixture-password'], ['login-verify-code', '1234']]) {
    f.all().find(element => element.type === 'input' && element.props.name === name).props.onInput({ target: { value } })
  }
  await flush()
  f.all().find(element => element.type === 'form').props.onSubmit()
  await flush()
  f.app.unmount()
  resolveLogin({ success: true, result: { token: 'late-token' } })
  await flush()
  assert.equal(f.successes.length, 0)
  assert.equal(f.calls.some(call => call.type === 'success' || call.type === 'error'), false)
})

test('aborted login initialization suppresses success feedback', async t => {
  const f = await fixture(t)
  f.loginSuccessHandler.run = async () => false
  for (const [name, value] of [['login-account', 'operator'], ['login-password', 'fixture-password'], ['login-verify-code', '1234']]) {
    f.all().find(element => element.type === 'input' && element.props.name === name).props.onInput({ target: { value } })
  }
  await flush()
  f.all().find(element => element.type === 'form').props.onSubmit()
  await flush()
  assert.equal(f.calls.some(call => call.type === 'success'), false)
})

test('another tab logging in during submit prevents late response from overwriting session or showing success', async t => {
  const f = await fixture(t, { environment: '', pathname: '/iot/' })
  let resolveLogin
  f.loginResponse.next = () => new Promise(resolve => { resolveLogin = resolve })
  for (const [name, value] of [['login-account', 'operator'], ['login-password', 'fixture-password'], ['login-verify-code', '1234']]) {
    f.all().find(element => element.type === 'input' && element.props.name === name).props.onInput({ target: { value } })
  }
  await flush()
  f.all().find(element => element.type === 'form').props.onSubmit()
  await flush()
  globalThis.localStorage.setItem('X-Access-Token', 'other-tab-session-b')
  resolveLogin({ success: true, result: { token: 'late-session-a' } })
  await flush()
  assert.equal(f.successes.length, 0)
  assert.equal(globalThis.localStorage.getItem('X-Access-Token'), 'other-tab-session-b')
  assert.equal(f.calls.some(call => call.type === 'success'), false)
})

test('cross-project password login aborts when another tab establishes the target project session during submit', async t => {
  const f = await fixture(t, { environment: 'saas', pathname: '/' })
  let resolveLogin
  f.loginResponse.next = () => new Promise(resolve => { resolveLogin = resolve })
  for (const [name, value] of [['login-account', 'operator@beta'], ['login-password', 'fixture-password'], ['login-verify-code', '1234']]) {
    f.all().find(element => element.type === 'input' && element.props.name === name).props.onInput({ target: { value } })
  }
  await flush()
  f.all().find(element => element.type === 'form').props.onSubmit()
  await flush()
  globalThis.localStorage.setItem('project_beta', JSON.stringify({ domain: 'beta', token: 'other-tab-beta-token' }))
  resolveLogin({ success: true, result: { token: 'late-beta-token' } })
  await flush()
  assert.equal(f.successes.length, 0)
  assert.equal(JSON.parse(globalThis.localStorage.getItem('project_beta')).token, 'other-tab-beta-token')
  assert.equal(f.calls.some(call => call.type === 'success'), false)
})
