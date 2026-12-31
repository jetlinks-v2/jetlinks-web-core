import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { transformSync } from 'esbuild'

const input = readFileSync(new URL('../src/layout/components/AiChat/agentHandoff.ts', import.meta.url), 'utf8')
const js = transformSync(input, { loader: 'ts', format: 'cjs' }).code

function harness() {
  const storage = new Map()
  const sessionStorage = {
    get length() { return storage.size },
    key: n => [...storage.keys()][n], getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key),
  }
  const window = Object.assign(new EventTarget(), { sessionStorage, localStorage: sessionStorage })
  const module = { exports: {} }
  new Function('module', 'exports', 'window', js)(module, module.exports, window)
  return { window, ...module.exports }
}

test('draft-preserving handoff keeps the existing conversation identity and refuses a different scope or subject', () => {
  const store = harness()
  const target = { clientId: 'deviceDetailChat', subjectType: 'device', subjectId: 'd1', scopeKey: 'project-1' }
  const key = store.resolveAiAgentConversationHandoffKey(target)
  let changes = 0
  store.window.addEventListener(store.AI_AGENT_HANDOFF_CHANGED, () => { changes++ })
  assert.equal(store.saveAiAgentHandoff({ ...target, handoffKey: key, prompt: 'Check the alarm', preserveDraft: true, autoOpen: false }), true)
  assert.equal(changes, 1)
  assert.equal(store.resolveAiAgentConversationHandoffKey(target), key)
  const record = store.readAiAgentHandoff(target)
  assert.equal(record.prompt, 'Check the alarm')
  assert.equal(record.preserveDraft, true)
  assert.equal(record.autoOpen, false)
  assert.equal(store.readAiAgentHandoff({ ...target, handoffKey: key, scopeKey: 'project-2' }), undefined)
  assert.equal(store.readAiAgentHandoff({ ...target, handoffKey: key, subjectId: 'd2' }), undefined)
  store.clearAiAgentHandoff(target)
  assert.equal(store.readAiAgentHandoff(target), undefined)
})
