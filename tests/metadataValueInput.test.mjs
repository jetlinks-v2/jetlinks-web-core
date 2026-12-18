import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { transformSync } from 'esbuild'
import { compileScript, parse } from 'vue/compiler-sfc'
import { computed, effectScope, ref, watch } from 'vue'
import dayjs from 'dayjs'

const require = createRequire(import.meta.url)
const file = new URL('../src/components/MetadataValueItem/index.vue', import.meta.url)
const source = compileScript(parse(readFileSync(file, 'utf8'), { filename: file.pathname }).descriptor, { id: 'metadata-input' }).content
const module = { exports: {} }
new Function('require', 'module', 'exports', 'ref', 'computed', 'watch', transformSync(source, { loader: 'js', format: 'cjs' }).code)(id => {
  if (id === 'vue-i18n') return { useI18n: () => ({ t: key => key }) }
  if (id === './InputMonacoEditor.vue') return {}
  if (id === '@jetlinks-web-core/services/file-address') return { FileStaticPath: () => '' }
  if (id === '../../utils/request-context') return { getUploadHeaders: () => ({}) }
  return require(id)
}, module, module.exports, ref, computed, watch)

test('enum input uses the metadata text while retaining zero values and multiple selection', t => {
  const scope = effectScope(), events = []
  t.after(() => scope.stop())
  const elements = [{ value: 0, text: '消防泵房' }, { value: 1, text: '消防泵组' }]
  const view = scope.run(() => module.exports.default.setup({ item: { valueType: { type: 'enum', elements, multi: true } }, modelValue: [0] }, {
    expose() {}, emit: (...event) => events.push(event),
  }))
  assert.equal(view.componentsProps.value.options, elements)
  assert.deepEqual(view.componentsProps.value.fieldNames, { label: 'text', value: 'value' })
  assert.equal(view.componentsProps.value.mode, 'multiple')
  view._value.value = [0, 1]
  view.onChange([0, 1])
  assert.deepEqual(events.find(([event]) => event === 'update:modelValue')[1], [0, 1])
})

for (const format of ['yyyy-MM-dd', 'hh:mm:ss']) {
  test(`date/time input uses the selected event value before v-model catches up (${format})`, t => {
    const scope = effectScope(), events = []
    t.after(() => scope.stop())
    const view = scope.run(() => module.exports.default.setup({ item: { valueType: { type: 'date', format } }, modelValue: 0 }, {
      expose() {}, emit: (...event) => events.push(event),
    }))
    const selected = dayjs('2030-04-05T16:17:18')
    view.onChange(selected)
    assert.equal(events.find(([event]) => event === 'update:modelValue')[1], selected.valueOf())
    view.onChange(null)
    assert.equal(events.at(-1)[1], null, 'clearing a date must not become the current timestamp')
  })
}
