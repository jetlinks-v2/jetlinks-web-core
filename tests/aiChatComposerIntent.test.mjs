import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { effectScope, nextTick, ref } from 'vue'
import { transformSync } from 'esbuild'

// Test the composable without loading unrelated business providers through the extensions registry.
const sourceUrl = new URL('../src/layout/components/AiChat/useAiChatComposerIntent.ts', import.meta.url)
const extensionsSource = readFileSync(new URL('../src/layout/components/AiChat/generalAgentExtensions.ts', import.meta.url), 'utf8')
const eventDeclaration = extensionsSource.match(/GENERAL_AGENT_COMPOSER_INTENT_EVENT = '([^']+)'/)
assert.ok(eventDeclaration)
const GENERAL_AGENT_COMPOSER_INTENT_EVENT = eventDeclaration[1]
const require = createRequire(import.meta.url)
const module = { exports: {} }
const { code } = transformSync(readFileSync(sourceUrl, 'utf8'), { loader: 'ts', format: 'cjs' })
new Function('require', 'module', 'exports', code)(
  id => id === './generalAgentExtensions' ? { GENERAL_AGENT_COMPOSER_INTENT_EVENT } : require(id),
  module, module.exports,
)
const { useAiChatComposerIntent } = module.exports

test('floating composer intent focuses the current input and scopes params to one send', async () => {
  const target = new EventTarget()
  const resetKey = ref('conversation-a')
  const focused = []
  const prefilled = []
  const scope = effectScope()
  const intent = scope.run(() => useAiChatComposerIntent({
    target: ref(target),
    resetKey: () => resetKey.value,
    focusInput: () => focused.push(true),
    prefillInput: value => prefilled.push(value),
  }))
  await nextTick()

  target.dispatchEvent(new CustomEvent(GENERAL_AGENT_COMPOSER_INTENT_EVENT, {
    detail: {
      action: 'focus',
      placeholder: '描述你想生成的大屏',
      nextSendParams: {
        bigscreenGenerationIntent: {
          strategy: 'requirement-compose',
          action: 'confirm-requirement',
        },
      },
    },
  }))
  await nextTick()

  assert.equal(intent.placeholder.value, '描述你想生成的大屏')
  assert.equal(focused.length, 1)
  assert.deepEqual(prefilled, [])
  assert.deepEqual(intent.consumeNextSendParams({
    content: '生成设备告警大屏',
    params: { existing: true },
  }).params, {
    existing: true,
    bigscreenGenerationIntent: {
      strategy: 'requirement-compose',
      action: 'confirm-requirement',
    },
  })
  assert.deepEqual(intent.consumeNextSendParams({ content: '下一条消息' }), {
    content: '下一条消息',
  })

  target.dispatchEvent(new CustomEvent(GENERAL_AGENT_COMPOSER_INTENT_EVENT, {
    detail: {
      action: 'prefill',
      value: '继续完善大屏',
      nextSendParams: { marker: 'pending' },
    },
  }))
  await nextTick()
  assert.deepEqual(prefilled, ['继续完善大屏'])

  resetKey.value = 'conversation-b'
  await nextTick()
  assert.equal(intent.placeholder.value, '')
  assert.equal(intent.consumeNextSendParams({ content: '新会话消息' }).params, undefined)
  scope.stop()
})
