import assert from 'node:assert/strict'
import test from 'node:test'
import { createModuleLoader } from './helpers/moduleRuntime.mjs'
import { createComponentRenderer, flush } from './helpers/componentRuntime.mjs'

test('appearance previews resolve through the current API and unrelated edits preserve original file addresses', async t => {
  const previous = globalThis.window
  globalThis.window = { location: new URL('https://current.example/') }
  t.after(() => { globalThis.window = previous })
  const load = createModuleLoader({
    'vue-i18n': { useI18n: () => ({ t: key => key }) },
    '@jetlinks-web-core/assets/login/login-bg.png': '/default.png',
    '@jetlinks-web-core/utils/components-registry': { componentsRegistry: { getRegistry: () => [] } },
    '@jetlinks-web-core/utils/request-context': { getApplicationAccessContext: () => ({ apiUrl: '/project/api', token: 'current' }) },
    '@jetlinks-web/constants': { TOKEN_KEY_URL: ':token' },
    '@jetlinks-web/utils': {},
  })
  const { usePlatformSettings } = load('hooks/usePlatformSettings.ts')
  const front = {
    title: 'Original',
    logo: 'http://old.example/api/file/brand.png?accessKey=brand',
    ico: '/file/brand.ico',
    background: 'http://old.example/file/background.jpg?accessKey=bg',
  }
  const { renderer, root } = createComponentRenderer()
  let state, saved
  const app = renderer.createApp({
    setup() {
      state = usePlatformSettings({
        load: async () => ({ front: saved || front, amap: {}, paths: {} }),
        save: async payload => { saved = payload[0].properties; return { success: true } },
      }, 'detail')
      return () => null
    },
  })
  app.mount(root)
  t.after(() => app.unmount())
  await flush()
  for (const key of ['logo', 'ico', 'background']) {
    const preview = new URL(state.assets.value[key], window.location)
    assert.equal(preview.pathname, '/project/api/file/_read')
    assert.equal(preview.searchParams.get('url'), front[key])
    assert.equal(preview.searchParams.get(':token'), key === 'ico' ? 'current' : null)
    assert.equal(state.model[key], front[key])
  }
  assert.equal((await state.persist({ title: 'Updated' })).ok, true)
  assert.deepEqual(saved, { ...front, title: 'Updated' })
})
