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

test('importing FormRenderer alone does not include designer, example or business modules', async () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const entry = '\0form-renderer-consumer'
  const result = await build({
    configFile: false, root, logLevel: 'error', plugins: [vue(), {
      name: 'form-renderer-consumer',
      resolveId: id => id === 'form-renderer-consumer' ? entry : undefined,
      load: id => id === entry ? `export { FormRenderer } from ${JSON.stringify(`${root}/src/components/Form/index.ts`)}` : undefined,
    }],
    build: { write: false, rollupOptions: { input: 'form-renderer-consumer', preserveEntrySignatures: 'strict', external: ['vue', 'vue-i18n', 'lodash-es', 'dayjs', '@vueuse/core', 'ant-design-vue'] } },
  })
  const results = Array.isArray(result) ? result : [result]
  const modules = results.flatMap(result => result.output.filter(item => item.type === 'chunk').flatMap(chunk => Object.keys(chunk.modules)))
  assert.ok(modules.some(path => path.endsWith('/FormRenderer.vue')))
  assert.equal(modules.some(path => /FormDesigner|FormSettings|examples\/|object-capability|data-capability/.test(path)), false)
})

test('protected form values stay concealed and read-only content has no editing toolbar', async () => {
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
    values: {}, access: { secret: 'masked' },
  }
  async function render(props) {
    const app = createSSRApp({ render: () => h(Renderer, { ...base, ...props }) })
    app.use(createI18n({ legacy: false, locale: 'en', messages: {} }))
    return renderToString(app)
  }
  const hidden = await render({ values: { secret: 'never-render-this-secret' } })
  assert.equal(hidden.includes('never-render-this-secret'), false)
  assert.equal(hidden.includes('••••••'), false)
  assert.ok(hidden.includes('Protected content'))
  assert.equal(hidden.includes('class="fw-actions"'), false)
  const emptyReadOnly = await render({ access: { secret: { display: 'masked', writable: false, filled: false } } })
  assert.equal(emptyReadOnly.includes('fw-masked'), false)
  assert.ok(emptyReadOnly.includes('Not provided'))
  const replacement = await render({ access: { secret: { display: 'masked', writable: true, filled: true } } })
  assert.ok(replacement.includes('Protected content'))
  assert.ok(replacement.includes('Enter new content for Secret'))
  assert.ok(replacement.includes('class="fw-actions"'))
  const empty = await render({ access: { secret: { display: 'masked', writable: true, filled: false } } })
  assert.equal(empty.includes('fw-masked'), false)
  assert.ok(empty.includes('Not provided'))
  assert.ok(empty.includes('aria-label="Enter Secret"'))
  assert.equal(empty.includes('aria-label="Clear Secret"'), false)
  assert.ok((await render({ submit: async () => {} })).includes('class="fw-actions"'))
  const single = await render({ fieldLayout: 'inline', hideSingleSectionTitle: true })
  assert.ok(single.includes('fw-canvas-inline'))
  assert.equal(single.includes('fw-section-head'), false)
  const grouped = await render({ fieldLayout: 'inline', hideSingleSectionTitle: true,
    fields: [...base.fields, { key: 'other', label: 'Other', type: 'text' }],
    layout: { version: 1, sections: [...base.layout.sections, { id: 'second', label: 'Second group', items: [{ key: 'other' }] }] },
  })
  assert.ok(grouped.includes('Second group'))
  assert.ok(grouped.includes('fw-section-head'))
})
