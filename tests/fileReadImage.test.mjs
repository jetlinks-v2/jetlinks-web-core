import assert from 'node:assert/strict'
import test from 'node:test'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'

const loadHook = fallbackAvailable => {
  const loader = createModuleLoader({
    '@jetlinks-web-core/utils/request-context': { getApplicationAccessContext: () => ({ apiUrl: '/api', token: 't' }), getBaseApi: () => '/api' },
    '@jetlinks-web/constants': { TOKEN_KEY_URL: ':token' },
    '@jetlinks-web/utils': { getToken: () => 't' },
  })
  const file = loader('services/file-address.ts')
  const hook = loader('hooks/useFileReadImage.ts')
  return { hook, file }
}

test('useFileReadImage performs one safe fallback, fails closed, and resets when URL changes', async () => {
  const { hook } = loadHook(true)
  const { ref, nextTick } = await import('vue')
  const raw = ref('https://old.example/api/file/photo.jpg?accessKey=x')
  const image = hook.useFileReadImage(raw)
  assert.equal(image.phase.value, 'primary')
  assert.match(image.src.value, /file\/_read/)
  assert.equal(image.handleError(), false)
  assert.equal(image.phase.value, 'fallback')
  assert.equal(image.src.value, raw.value)
  assert.equal(image.referrerpolicy.value, 'no-referrer')
  assert.equal(image.handleError(), true)
  assert.equal(image.phase.value, 'failed')
  assert.equal(image.src.value, '')
  raw.value = 'https://old.example/api/file/next.jpg'
  await nextTick()
  assert.equal(image.phase.value, 'primary')
})

test('hook tolerates test mocks that only expose getFileReadUrl', async () => {
  const { createModuleLoader: create } = await import('./helpers/moduleRuntime.mjs')
  const loader = create({ '@jetlinks-web-core/services/file-address': { getFileReadUrl: value => value } })
  const hook = loader('hooks/useFileReadImage.ts')
  const image = hook.useFileReadImage('https://example.test/a.jpg')
  assert.equal(image.src.value, 'https://example.test/a.jpg')
  assert.equal(image.handleError(), true)
})

test('compiled IconBadge switches from current read to a no-referrer raw URL and then its icon fallback', async t => {
  const { createComponentLoader, createComponentRenderer, flush, walk } = await import('./helpers/componentRuntime.mjs')
  const { h } = await import('vue')
  const raw = 'https://catalog.example/api/file/photo.jpg?accessKey=private'
  const load = createComponentLoader({
    '@jetlinks-web-core/services/file-address': {
      getFileReadUrl: value => value && value.includes('/api/file/') ? '/current/file/_read?url=' + encodeURIComponent(value) : value || '',
      getFileReadFallbackUrl: value => value?.startsWith('https://catalog.example/') ? value : '',
    },
  })
  const Badge = load('components/IconBadge/index.vue').default
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp(Badge, { image: raw, icon: 'PictureOutlined' })
  app.component('AIcon', { props: ['type'], render() { return h('icon', { type: this.type }) } })
  app.mount(root)
  t.after(() => app.unmount())
  const image = () => walk(root, node => node.type === 'img')[0]
  assert.equal(image().props.src, '/current/file/_read?url=' + encodeURIComponent(raw))
  image().props.onError()
  await flush()
  assert.equal(image().props.src, raw)
  assert.equal(image().props.referrerpolicy, 'no-referrer')
  image().props.onError()
  await flush()
  assert.equal(walk(root, node => node.type === 'icon')[0].props.type, 'PictureOutlined')
})

test('compiled Image preserves its shared failure graphic after both attempts fail', async t => {
  const { createComponentLoader, createComponentRenderer, flush, walk } = await import('./helpers/componentRuntime.mjs')
  const { h } = await import('vue')
  const raw = 'https://catalog.example/api/file/image.png?accessKey=private'
  const load = createComponentLoader({
    '@jetlinks-web-core/services/file-address': {
      getFileReadUrl: value => value?.includes('/api/file/') ? '/current/file/_read?url=' + encodeURIComponent(value) : value || '',
      getFileReadFallbackUrl: value => value?.startsWith('https://catalog.example/') ? value : '',
    },
    'ant-design-vue/es/vc-image/src/Image': { imageProps: () => ({ src: { type: String }, alt: { type: String } }) },
  })
  const Image = load('components/Image/index.vue').default
  const previousWindow = globalThis.window
  globalThis.window = { setTimeout, clearTimeout }
  t.after(() => { if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow })
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp(Image, { src: raw })
  app.component('a-spin', { render() { return h('spin', this.$slots.default?.()) } })
  app.mount(root)
  t.after(() => app.unmount())
  const img = () => walk(root, node => node.type === 'img')[0]
  assert.equal(img().props.src, '/current/file/_read?url=' + encodeURIComponent(raw))
  img().props.onError()
  await flush()
  assert.equal(img().props.src, raw)
  assert.equal(img().props.referrerpolicy, 'no-referrer')
  img().props.onError()
  await flush()
  assert.match(img().props.src, /^data:image\/png;base64,/)
})

test('compiled IconValueView falls back from rewritten read URL to external raw URL and then fallback text', async t => {
  const { createComponentLoader, createComponentRenderer, flush, walk } = await import('./helpers/componentRuntime.mjs')
  const { h, shallowRef } = await import('vue')
  const raw = 'https://cloud-uat.jetlinks.cn/api/file/watermeter.jpg?accessKey=secret'
  const load = createComponentLoader({
    '@jetlinks-web-core/services/file-address': {
      getFileReadUrl: value => value?.includes('/api/file/') ? '/current/file/_read?url=' + encodeURIComponent(value) : value || '',
      getFileReadFallbackUrl: value => value?.startsWith('https://cloud-uat.jetlinks.cn/') ? value : '',
    },
    '../IconLibrary/useIconfontSymbols': { useIconfontSymbols: () => shallowRef([]) },
  })
  const IconValueView = load('components/IconValue/IconValueView.vue').default
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp(IconValueView, { value: raw, fallbackText: '亿码信诺' })
  app.component('AIcon', { props: ['type'], render() { return h('icon', { type: this.type }) } })
  app.mount(root)
  t.after(() => app.unmount())
  const img = () => walk(root, node => node.type === 'img')[0]
  assert.equal(img().props.src, '/current/file/_read?url=' + encodeURIComponent(raw))
  img().props.onError()
  await flush()
  assert.equal(img().props.src, raw)
  assert.equal(img().props.referrerpolicy, 'no-referrer')
  img().props.onError()
  await flush()
  assert.equal(walk(root, node => node.type === 'img').length, 0)
  assert.equal(walk(root, node => node.props?.class === 'icon-value-view__fallback').length, 1)
})

test('compiled CardAvatar retries external URL before AntDV Avatar falls back to icon', async t => {
  const { createComponentLoader, createComponentRenderer, flush, walk } = await import('./helpers/componentRuntime.mjs')
  const { h } = await import('vue')
  const raw = 'https://192-168-33-59-9000.proxy.jetlinks.cn/api/file/socket.jpg?accessKey=k'
  const load = createComponentLoader({
    '@jetlinks-web-core/services/file-address': {
      getFileReadUrl: value => value?.includes('/api/file/') ? '/current/file/_read?url=' + encodeURIComponent(value) : value || '',
      getFileReadFallbackUrl: value => value?.startsWith('https://192-168-33-59-9000.proxy.jetlinks.cn/') ? value : '',
    },
  })
  const CardAvatar = load('components/CardBox/CardAvatar.vue').default
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp(CardAvatar, { avatar: { src: raw, icon: 'ApiOutlined' } })
  app.component('a-avatar', { props: ['src', 'loadError'], render() { return h('avatar', { src: this.src, loadError: this.loadError }, this.$slots.default?.()) } })
  app.component('AIcon', { props: ['type'], render() { return h('icon', { type: this.type }) } })
  app.mount(root)
  t.after(() => app.unmount())
  const avatar = () => walk(root, node => node.type === 'avatar')[0]
  assert.equal(avatar().props.src, '/current/file/_read?url=' + encodeURIComponent(raw))
  assert.equal(avatar().props.loadError(), false)
  await flush()
  assert.equal(avatar().props.src, raw)
  assert.equal(avatar().props.loadError(), true)
  await flush()
  assert.equal(avatar().props.src, undefined)
})

test('compiled Image with empty src does not start a stuck loading spinner', async t => {
  const { createComponentLoader, createComponentRenderer, flush, walk } = await import('./helpers/componentRuntime.mjs')
  const { h } = await import('vue')
  let timersStarted = 0
  const load = createComponentLoader({
    '@jetlinks-web-core/services/file-address': {
      getFileReadUrl: value => value || '',
      getFileReadFallbackUrl: () => '',
    },
    'ant-design-vue/es/vc-image/src/Image': { imageProps: () => ({ src: { type: String }, alt: { type: String } }) },
  })
  const Image = load('components/Image/index.vue').default
  const previousWindow = globalThis.window
  globalThis.window = { setTimeout: () => { timersStarted += 1; return 1 }, clearTimeout: () => {} }
  t.after(() => { if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow })
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp(Image, { src: '' })
  app.component('a-spin', { props: ['spinning'], render() { return h('spin', { spinning: this.spinning }, this.$slots.default?.()) } })
  app.mount(root)
  t.after(() => app.unmount())
  await flush()
  assert.equal(timersStarted, 0)
  assert.equal(walk(root, node => node.type === 'spin')[0].props.spinning, false)
})
