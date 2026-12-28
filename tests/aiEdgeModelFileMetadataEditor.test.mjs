import assert from 'node:assert/strict'
import test from 'node:test'
import { h, ref } from 'vue'
import { createComponentLoader, createComponentRenderer, passthrough } from './helpers/componentRuntime.mjs'

const Component = createComponentLoader()('components/ModelConfig/workspace/AiEdgeModelFileMetadataEditor.vue').default
const locale = {
  metadata: 'Metadata',
  fileName: 'File name',
  metadataSwitchText: 'Switch to text',
  metadataSwitchKv: 'Switch to key-value',
  metadataUnconfigured: 'Not configured',
  metadataKey: 'Key',
  metadataValue: 'Value',
  delete: 'Delete',
  metadataAdd: 'Add',
  metadataPlaceholder: 'Metadata',
  metadataKeyRequired: 'Key required',
  metadataKeyDuplicate: 'Key duplicated',
}

test('metadata key-value view preserves string values during validation', () => {
  const source = '{"code":"123","flag":"false","text":"null","cfg":[1],"zero":0}'
  const updates = []
  const editor = ref()
  const view = createComponentRenderer()
  const app = view.renderer.createApp({
    render: () => h(Component, {
      ref: editor,
      metadata: source,
      locale,
      'onUpdate:metadata': value => updates.push(value),
    }),
  })
  for (const [name, tag] of Object.entries({ 'a-button': 'button', 'a-space': 'space', 'a-alert': 'alert', 'a-input': 'input', 'a-textarea': 'textarea', AIcon: 'icon' })) {
    app.component(name, passthrough(tag))
  }
  app.mount(view.root)
  assert.equal(editor.value.validate(), true)
  assert.deepEqual(JSON.parse(updates.at(-1)), {
    code: '123',
    flag: 'false',
    text: 'null',
    cfg: [1],
    zero: 0,
  })
  app.unmount()
})
