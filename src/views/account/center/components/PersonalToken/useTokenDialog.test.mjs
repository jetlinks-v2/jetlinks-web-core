import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import dayjs from 'dayjs'

const moduleRoot = new URL('../../../../../../', import.meta.url)
const apiPath = fileURLToPath(new URL('src/api/account/center.ts', moduleRoot))
const fixtures = {
  '@jetlinks-web/constants': 'export const TOKEN_KEY = "X-Access-Token"',
  '@jetlinks-web-core/locales': 'export default { global: { t: key => key } }',
  '@jetlinks-web/core': 'export const ndJson = { get: () => { throw new Error("Unexpected SSO request in token tests") } }; export const request = { post: (...args) => globalThis.personalTokenFixture.post(...args) }',
  '@jetlinks-web/utils': `
    export const getToken = () => undefined;
    export const randomString = () => 'generated-source';
    export const onlyMessage = (...args) => globalThis.personalTokenFixture.messages.push(args);
  `,
  '@jetlinks-web-core/store/user': 'export const useUserStore=()=>({userInfo:{}})',
  '@jetlinks-web-core/store/auth': 'export const useAuthStore=()=>({permissions:{}})',
}

const bundle = await build({
  stdin: {
    contents: `
      export { useTokenDialog } from './src/views/account/center/components/PersonalToken/components/useTokenDialog.ts';
      export { savePersonalToken_api } from '@jetlinks-web-core/api/account/center';
      export { effectScope, reactive, nextTick } from 'vue';
    `,
    resolveDir: fileURLToPath(moduleRoot),
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  plugins: [{
    name: 'personal-token-api-boundary',
    setup(builder) {
      builder.onResolve({ filter: /.*/ }, args => {
        if (args.path === '@jetlinks-web-core/api/account/center') return { path: apiPath }
        if (Object.hasOwn(fixtures, args.path)) return { path: args.path, namespace: 'fixture' }
      })
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: fixtures[args.path] }))
    },
  }],
})

const { useTokenDialog, savePersonalToken_api, effectScope, reactive, nextTick } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text + '\n//# sourceURL=personal-token-dialog-fixture.mjs').toString('base64')}`
)

const token = {
  id: 'existing-record',
  name: 'API access',
  description: 'original description',
  expires: -1,
  sourceType: 'account-center',
  sourceId: 'original-source',
  scope: { permissions: [{ id: 'device', actions: ['query'] }] },
}

function createDialog(mode = 'edit', post = async () => ({ success: true, result: { accessToken: 'fixture-new-token' } }), existingToken = token) {
  const fixture = { calls: [], messages: [] }
  fixture.post = (...args) => {
    fixture.calls.push(args)
    return post(...args)
  }
  globalThis.personalTokenFixture = fixture
  const events = []
  const scope = effectScope()
  const props = reactive({ visible: true, mode, token: mode === 'add' ? null : structuredClone(existingToken) })
  const dialog = scope.run(() => useTokenDialog(props, (...args) => events.push(args)))
  dialog.formRef.value = { validate: async () => {}, clearValidate: () => {} }
  dialog.permissionsReady.value = true
  if (mode === 'add') {
    dialog.formData.value.name = 'new token'
    dialog.formData.value.expires = -1
    dialog.formData.value.scope.permissions = [{ id: 'device', actions: ['query'] }]
  }
  return { dialog, props, events, fixture, dispose: () => scope.stop() }
}

test('永久有效的零和负数回填不改变原值，当天可选未来时间', async () => {
  for (const expires of [0, '0', -1, '-1']) {
    const { dialog, fixture, dispose } = createDialog('edit', async () => ({ success: true }), { ...token, expires })
    try {
      assert.equal(dialog.expireType.value, -1)
      assert.equal(dialog.formData.value.expires, expires)
      await dialog.handleOk(false)
      assert.equal(fixture.calls[0][1].expires, expires)
    } finally { dispose() }
  }
  const { dialog, dispose } = createDialog()
  try {
    assert.equal(dialog.disabledDate(dayjs().subtract(1, 'day')), true)
    assert.equal(dialog.disabledDate(dayjs()), false)
    assert.equal(dialog.disabledDate(dayjs().add(1, 'day')), false)
    assert.equal(dialog.disabledTime(dayjs().add(1, 'day')).disabledHours, undefined)
  } finally { dispose() }
})

test('刷新保存更新原记录，吊销旧凭证并等待用户复制新令牌后刷新列表', async () => {
  const { dialog, events, fixture, dispose } = createDialog()
  try {
    dialog.formData.value.scope.permissions = [{ id: 'device', actions: ['add'] }]
    await dialog.handleOk(true)
    const [url, data, options] = fixture.calls[0]
    assert.equal(url, '/personal/token/me/_save')
    assert.equal(data.id, token.id)
    assert.deepEqual(data.scope.permissions, [{ id: 'device', actions: ['add'] }])
    assert.deepEqual(options, { params: { revokeAccessTokens: true } })
    assert.equal(dialog.generatedToken.value, 'fixture-new-token')
    assert.equal(dialog.showSuccessModal.value, true)
    assert.equal(dialog.visible.value, false)
    assert.equal(dialog.loading.value, false)
    assert.deepEqual(events, [])
    dialog.handleSuccessClose()
    assert.equal(events[0][0], 'save')
    assert.equal(events[0][1].id, token.id)
  } finally {
    dispose()
  }
})

test('不刷新保存保留原记录，直接刷新列表并传递原令牌生效的反馈语义', async () => {
  const { dialog, events, fixture, dispose } = createDialog('edit', async () => ({ success: true }))
  try {
    await dialog.handleOk(false)
    assert.equal(fixture.calls.length, 1)
    assert.equal(fixture.calls[0][1].id, token.id)
    assert.equal(fixture.calls[0][1].sourceId, token.sourceId)
    assert.deepEqual(fixture.calls[0][2], { params: { revokeAccessTokens: false } })
    assert.equal(dialog.generatedToken.value, '')
    assert.equal(dialog.showSuccessModal.value, false)
    assert.equal(dialog.visible.value, false)
    assert.equal(dialog.loading.value, false)
    assert.equal(events[0][0], 'save')
    assert.equal(events[0][2], false)
  } finally {
    dispose()
  }
})

test('独立重新生成只变更有效期并轮换凭证，完整保留原名称、说明和权限范围', async () => {
  const original = { ...token, scope: { ...token.scope, dimensions: [{ type: 'organization', id: 'original-org' }], attributes: { stored: 'keep' } } }
  const { dialog, props, fixture, dispose } = createDialog('regenerate', async () => ({ success: true, result: { accessToken: 'isolated-regenerated-token' } }), original)
  try {
    dialog.permissionsReady.value = false
    props.existingNames = [original.name]
    assert.equal(dialog.canSubmit.value, true)
    assert.equal(dialog.expireType.value, 30)
    assert.ok(Number(dialog.formData.value.expires) > Date.now())
    await dialog.handleOk(false)
    const [, data, options] = fixture.calls[0]
    assert.equal(data.id, original.id)
    assert.equal(data.name, original.name)
    assert.equal(data.description, original.description)
    assert.equal(data.sourceId, original.sourceId)
    assert.deepEqual(data.scope, original.scope)
    assert.deepEqual(options, { params: { revokeAccessTokens: true } })
    assert.equal(dialog.generatedToken.value, 'isolated-regenerated-token')
    assert.equal(dialog.showSuccessModal.value, true)
  } finally { dispose() }
})

test('新增和共享 API 的既有调用继续使用后端默认值并展示新令牌', async () => {
  const { dialog, props, fixture, dispose } = createDialog('add')
  try {
    props.existingNames = [dialog.formData.value.name]
    assert.equal(dialog.canSubmit.value, false)
    await dialog.handleOk()
    assert.equal(fixture.calls.length, 0)
    props.existingNames = []
    await dialog.handleOk()
    assert.equal(fixture.calls[0][1].id, undefined)
    assert.equal(fixture.calls[0][2], undefined)
    assert.equal(dialog.showSuccessModal.value, true)
    await savePersonalToken_api({ name: 'other caller' })
    assert.equal(fixture.calls[1][2], undefined)
  } finally {
    dispose()
  }
})

test('查看模式关闭弹窗，不提交保存请求', async () => {
  const { dialog, events, fixture, dispose } = createDialog('view')
  try {
    await dialog.handleOk(false)
    assert.deepEqual(fixture.calls, [])
    assert.deepEqual(events, [['close']])
  } finally {
    dispose()
  }
})

test('校验失败保留输入，释放加载状态并阻止保存', async () => {
  const { dialog, events, fixture, dispose } = createDialog()
  try {
    dialog.formRef.value.validate = async () => { throw { errorFields: [{ name: ['name'] }] } }
    await dialog.handleOk(false)
    assert.deepEqual(fixture.calls, [])
    assert.deepEqual(events, [])
    assert.deepEqual(fixture.messages, [])
    assert.equal(dialog.formData.value.id, token.id)
    assert.equal(dialog.visible.value, true)
    assert.equal(dialog.loading.value, false)
  } finally {
    dispose()
  }
})

test('接口拒绝或网络错误保留表单并提供失败反馈，可重试另一个保存方式', async () => {
  for (const failure of [async () => ({ success: false }), async () => { throw new Error('request failed') }]) {
    let attempt = 0
    const { dialog, events, fixture, dispose } = createDialog('edit', async () => (
      attempt++ === 0 ? failure() : { success: true, result: { accessToken: 'fixture-retry-token' } }
    ))
    try {
      await dialog.handleOk(false)
      assert.equal(dialog.formData.value.id, token.id)
      assert.equal(dialog.visible.value, true)
      assert.equal(dialog.loading.value, false)
      assert.equal(dialog.showSuccessModal.value, false)
      assert.deepEqual(events, [])
      assert.deepEqual(fixture.messages, [['PersonalToken.TokenDialog.saveFailed', 'error']])
      await dialog.handleOk(true)
      assert.equal(fixture.calls.length, 2)
      assert.deepEqual(fixture.calls[1][2], { params: { revokeAccessTokens: true } })
      assert.equal(dialog.generatedToken.value, 'fixture-retry-token')
    } finally {
      dispose()
    }
  }
})

test('校验和请求期间连续点击只执行首次保存，不能取消正在提交的表单', async () => {
  let finishValidation
  let finishRequest
  const { dialog, events, fixture, dispose } = createDialog('edit', () => new Promise(resolve => { finishRequest = resolve }))
  try {
    dialog.formRef.value.validate = () => new Promise(resolve => { finishValidation = resolve })
    const saving = dialog.handleOk(false)
    await dialog.handleOk(true)
    dialog.handleCancel()
    assert.equal(dialog.loading.value, true)
    assert.equal(dialog.savingWithRefresh.value, false)
    assert.deepEqual(events, [])
    assert.deepEqual(fixture.calls, [])
    finishValidation()
    await nextTick()
    await dialog.handleOk(true)
    assert.equal(fixture.calls.length, 1)
    assert.deepEqual(fixture.calls[0][2], { params: { revokeAccessTokens: false } })
    finishRequest({ success: true })
    await saving
    assert.equal(dialog.loading.value, false)
    assert.equal(events.length, 1)
  } finally {
    dispose()
  }
})

test('保存反馈中英文资源同步，原令牌提示与新令牌失效说明明确', () => {
  const zh = JSON.parse(readFileSync(new URL('src/locales/lang/zh.json', moduleRoot)))
  const en = JSON.parse(readFileSync(new URL('src/locales/lang/en.json', moduleRoot)))
  const keys = Object.keys(zh).filter(key => key.startsWith('PersonalToken.TokenDialog.')).sort()
  assert.deepEqual(keys, Object.keys(en).filter(key => key.startsWith('PersonalToken.TokenDialog.')).sort())
  assert.ok(keys.length >= 6)
  assert.match(zh['PersonalToken.TokenDialog.savedWithoutRefresh'], /权限已在原令牌生效/)
  assert.match(zh['PersonalToken.TokenDialog.refreshDescription'], /原令牌失效/)
})

test('新建和重新生成支持自定义到期时间，按毫秒保存，清空时不能提交', async () => {
  for (const mode of ['add', 'regenerate']) {
    const { dialog, fixture, dispose } = createDialog(mode)
    try {
      dialog.expireType.value = 'custom'
      dialog.handleExpireTypeChange('custom')
      assert.equal(dialog.canSubmit.value, false)
      assert.equal(dialog.customExpires.value, undefined)
      const expires = String(Date.now() + 86400000)
      dialog.handleCustomExpireChange(expires)
      assert.equal(dialog.customExpires.value, expires)
      assert.equal(dialog.canSubmit.value, true)
      dialog.handleCustomExpireChange(null)
      assert.equal(dialog.formData.value.expires, null)
      assert.equal(dialog.canSubmit.value, false)
      await dialog.handleOk(false)
      assert.equal(fixture.calls.length, 0)
      dialog.handleCustomExpireChange(expires)
      await dialog.handleOk(false)
      assert.equal(fixture.calls[0][1].expires, expires)
      assert.deepEqual(fixture.calls[0][2], mode === 'regenerate' ? { params: { revokeAccessTokens: true } } : undefined)
    } finally {
      dispose()
    }
  }
})
