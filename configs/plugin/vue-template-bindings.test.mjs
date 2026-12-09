import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadConfigFromFile } from 'vite'
import * as sfc from 'vue/compiler-sfc'

test('dev template recompilation retains imports used only by v-bind and v-if', async () => {
  const configFile = fileURLToPath(new URL('../../vite.config.ts', import.meta.url))
  const { config } = await loadConfigFromFile({ command: 'serve', mode: 'development' }, configFile)
  const vuePlugin = config.plugins.flat().find(plugin => plugin?.name === 'vite:vue')
  const compiler = vuePlugin.api.options.compiler ?? sfc
  const filename = 'ModelInspector.vue'
  const { descriptor } = compiler.parse(`
    <script setup lang="ts">
      import { limits } from './limits'
      import MaterialEditor from './MaterialEditor.vue'
      defineProps<{ selected: boolean }>()
    </script>
    <template><section><slot v-bind="limits.position" /><MaterialEditor v-if="selected" /></section></template>
  `, { filename })

  const { template } = descriptor
  const result = compiler.compileTemplate({ filename, id: 'inspector', source: template.content, ast: template.ast })
  assert.deepEqual(result.errors, [])
  const script = compiler.compileScript(descriptor, { id: 'inspector' })
  assert.equal(script.imports.limits.isUsedInTemplate, true)
  assert.equal(script.imports.MaterialEditor.isUsedInTemplate, true)
})
