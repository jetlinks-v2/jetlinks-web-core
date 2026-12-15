import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'

const require = createRequire(import.meta.url)
const { createI18n } = require('vue-i18n')

test('compact layout is opt-in for read-only records and preserves field access', async () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const result = await build({
    configFile: false, root, logLevel: 'error', plugins: [vue()],
    define: { __VUE_OPTIONS_API__: true, __VUE_PROD_DEVTOOLS__: false, __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false },
    build: { ssr: `${root}/src/components/Form/FormRenderer.vue`, write: false, rollupOptions: {
      external: ['vue', 'vue/server-renderer', 'vue-i18n', 'lodash-es', 'dayjs', '@vueuse/core', 'ant-design-vue'],
      output: { format: 'cjs', exports: 'named' },
    } },
  })
  const module = { exports: {} }
  const code = result.output.find(item => item.type === 'chunk' && item.isEntry).code
  new Function('require', 'module', 'exports', code)(require, module, module.exports)
  const Renderer = module.exports.default
  const base = {
    fields: [{ key: 'secret', label: 'Secret', type: 'text' }],
    layout: { version: 1, sections: [{ id: 'content', label: 'Content', items: [{ key: 'secret' }] }] },
    values: { secret: 'not-public' }, access: { secret: 'denied' },
  }
  async function render(props) {
    const app = createSSRApp({ render: () => h(Renderer, { ...base, ...props }) })
    app.use(createI18n({ legacy: false, locale: 'en', messages: {} }))
    return renderToString(app)
  }
  const compact = await render({ readonly: true, compact: true })
  assert.match(compact, /fw-compact/)
  assert.match(compact, /fw-wrap-label/)
  assert.match(compact, /Access restricted/)
  assert.doesNotMatch(compact, /not-public|fw-actions/)
  assert.doesNotMatch(await render({ compact: true }), /fw-compact/)
  assert.doesNotMatch(await render({ readonly: true }), /fw-compact/)
  const visible = await render({ readonly: true, compact: true, access: { secret: 'read' } })
  assert.match(visible, /not-public/)
})
