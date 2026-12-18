import test from 'node:test'
import assert from 'node:assert/strict'
import { defineComponent, effectScope, h, reactive, ref } from 'vue'
import { createComponentLoader, createComponentRenderer, walk, flush } from './helpers/componentRuntime.mjs'
import { createDashboardLoader } from './helpers/dashboardRuntime.mjs'

test('file values retain platform identity and historical metadata without persisting access credentials', () => {
  const { fileValue, fileValueType, isFileValueType } = createDashboardLoader()('object-capability/fileValue.ts')
  const original = {
    id: 'report-v1',
    name: '复测报告.pdf',
    length: 0,
    sha256: 'digest',
    createTime: 123,
    accessUrl: 'https://private/report?accessKey=secret',
    others: { accessKey: 'secret' }
  }
  const value = fileValue(original)
  assert.deepEqual(value, { id: original.id, name: original.name, length: 0, sha256: 'digest', createTime: 123 })
  assert.equal(isFileValueType(fileValueType()), true)
  assert.equal(isFileValueType({ type: 'object', properties: [{ id: 'fileName' }] }), false)
  assert.equal(fileValue({ name: 'unfinished.pdf' }), undefined)
  assert.equal(
    fileValueType().properties.some((field) => field.id === 'accessUrl'),
    false
  )
})

test('upload acquisition blocks confirmation until success; failed replacement preserves the original value', async () => {
  const Upload = defineComponent({ props: ['value'], setup: (props) => () => h('upload', { value: props.value }) })
  const load = createComponentLoader({
    'vue-i18n': { useI18n: () => ({ t: (key) => key }) },
    '../Upload/File/index.vue': { default: Upload, __esModule: true },
    '../../services/file-address': { getFileUrlById: (id) => `/file/${id}` }
  })
  const Component = load('components/ObjectOverview/ObjectFileInput.vue').default
  const value = ref({ id: 'v1', name: '原报告.pdf' }),
    errors = []
  const { renderer, root } = createComponentRenderer()
  const app = renderer.createApp({
    setup: () => () =>
      h(Component, {
        modelValue: value.value,
        'onUpdate:modelValue': (next) => {
          value.value = next
        },
        onValidation: (error) => errors.push(error)
      })
  })
  app.component('a-button', { render: () => h('button') })
  app.mount(root)
  const upload = () => walk(root, (node) => node.type === 'upload')[0]
  upload().props.onUploadChange({ file: { status: 'uploading' } })
  assert.equal(errors.at(-1), 'fileUploading')
  upload().props.onUploadChange({ file: { status: 'error' } })
  assert.equal(errors.at(-1), 'fileUploadFailed')
  assert.equal(value.value.id, 'v1')
  upload().props.onUploadChange({ file: { status: 'done', response: { result: { name: 'bad.pdf' } } } })
  assert.equal(value.value.id, 'v1')
  upload().props.onUploadChange({
    file: {
      status: 'done',
      response: { success: true, result: { id: 'v2', name: '复测.pdf', length: 42, accessUrl: 'secret' } }
    }
  })
  await flush()
  assert.deepEqual(value.value, { id: 'v2', name: '复测.pdf', length: 42 })
  assert.equal(errors.at(-1), undefined)
  assert.equal(upload().props.value[0].name, '复测.pdf')
  app.unmount()
  assert.equal(errors.at(-1), undefined)
})

test('form collection and field switching respect acquisition errors, including partial drafts', (t) => {
  const { useFormRenderer } = createDashboardLoader({
    './locale': {
      useFormLocale: () => ({
        t: (key) => key,
        text: (field) => field.label,
        label: (field) => field.label
      })
    }
  })('components/Form/useFormRenderer.ts')
  const props = reactive({
    fields: [
      { key: 'evidence', label: 'Report', type: 'custom', renderer: 'file' },
      { key: 'note', label: 'Note', type: 'text' }
    ],
    layout: { version: 1, sections: [{ id: 'main', label: '', items: [{ key: 'evidence' }, { key: 'note' }] }] },
    values: { evidence: { id: 'v1', name: 'original.pdf' } },
    readonly: false
  })
  const scope = effectScope()
  t.after(() => scope.stop())
  const state = scope.run(() =>
    useFormRenderer(
      props,
      { 'editor-file': () => [] },
      {
        change() {},
        saved() {},
        dirty() {},
        externalChange() {}
      }
    )
  )
  state.begin(props.fields[0])
  state.setEditorError('Uploading')
  assert.equal(state.collect(), undefined)
  assert.equal(state.collect({ partial: true }), undefined)
  state.begin(props.fields[1])
  assert.equal(state.active.value, 'evidence')
  state.updateDraft({ id: 'v2', name: 'replacement.pdf' })
  state.setEditorError()
  assert.equal(state.collect().evidence.id, 'v2')
  assert.equal(props.values.evidence.id, 'v1')
})
