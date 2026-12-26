import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'
import { effectScope } from 'vue'

const src = fileURLToPath(new URL('../src/', import.meta.url))
const require = createRequire(import.meta.url)
const zhMessages = JSON.parse(readFileSync(resolve(src, 'locales/lang/zh.json'), 'utf8'))

function loadTs(filename, stubs = {}) {
  const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', code)((id) => {
    if (Object.hasOwn(stubs, id)) return stubs[id]
    return require(id)
  }, mod, mod.exports)
  return mod.exports
}

function createI18nStub() {
  const t = (key, params = {}) => {
    const raw = zhMessages[key] ?? key
    return String(raw).replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''))
  }
  return {
    __esModule: true,
    default: {
      global: {
        t,
        te: (key) => Object.hasOwn(zhMessages, key),
      },
    },
  }
}

function loadIdentityModules(apiStub = {}) {
  const cooldownStore = loadTs(resolve(src, 'views/verify/identityCooldownStore.ts'))
  const identityVerify = loadTs(resolve(src, 'views/verify/useIdentityVerify.ts'), {
    vue: require('vue'),
    '@jetlinks-web-core/api/verify': apiStub,
    '@jetlinks-web-core/locales': createI18nStub(),
    './identityCooldownStore': cooldownStore,
  })
  return { cooldownStore, identityVerify }
}

test('sortIdentitiesEmailFirst prefers email over mobile and falls back to mobile when only mobile exists', () => {
  const { identityVerify } = loadIdentityModules()
  const mixed = identityVerify.sortIdentitiesEmailFirst([
    { id: 'm1', provider: 'mobile', identity: '138****0000', isPrimary: true },
    { id: 'e2', provider: 'email', identity: 'second@example.com' },
    { id: 'e1', provider: 'email', identity: 'first@example.com', isPrimary: true },
  ])
  assert.deepEqual(mixed.map((item) => item.id), ['e1', 'e2', 'm1'])

  const mobileOnly = identityVerify.sortIdentitiesEmailFirst([
    { id: 'm1', provider: 'mobile', identity: '138****0000' },
  ])
  assert.deepEqual(mobileOnly.map((item) => item.id), ['m1'])
})

test('cooldown store persists per-identity cooldown & validation across sessions and expires after TTL', () => {
  const { cooldownStore } = loadIdentityModules()
  const emailKey = cooldownStore.buildIdentitySessionKey('mail-1', 'u1')
  const mobileKey = cooldownStore.buildIdentitySessionKey('phone-1', 'u1')
  const start = 1_700_000_000_000

  cooldownStore.recordIdentityCodeSent(emailKey, {
    intervalSeconds: 60,
    now: start,
    validation: {
      requestId: 'req-1',
      token: 'tok-1',
      target: 'a@jetlinks.cn',
      displayTarget: 'a@jetlinks.cn',
      sentAt: start,
    },
  })

  // 20 秒后重开弹窗：邮箱仍在冷却且保留未消费凭证，手机不受影响
  const emailMid = cooldownStore.getIdentitySessionSnapshot(emailKey, start + 20_000)
  assert.equal(emailMid.remainingSeconds, 40)
  assert.equal(emailMid.hasSentOnce, true)
  assert.equal(emailMid.validation?.requestId, 'req-1')

  const mobileMid = cooldownStore.getIdentitySessionSnapshot(mobileKey, start + 20_000)
  assert.equal(mobileMid.remainingSeconds, 0)
  assert.equal(mobileMid.hasSentOnce, false)
  assert.equal(mobileMid.validation, null)

  // 65 秒后：冷却结束但凭证 5 分钟内仍有效
  const emailReadyToResend = cooldownStore.getIdentitySessionSnapshot(emailKey, start + 65_000)
  assert.equal(emailReadyToResend.remainingSeconds, 0)
  assert.equal(emailReadyToResend.hasSentOnce, true)
  assert.equal(emailReadyToResend.validation?.requestId, 'req-1')

  // 超过 5 分钟 TTL：旧凭证自动失效，恢复全新状态
  const emailExpired = cooldownStore.getIdentitySessionSnapshot(
    emailKey,
    start + cooldownStore.VALIDATION_SESSION_TTL_MS + 1000,
  )
  assert.equal(emailExpired.remainingSeconds, 0)
  assert.equal(emailExpired.hasSentOnce, false)
  assert.equal(emailExpired.validation, null)
})

test('useIdentityVerify enforces disabled-before-send, email-first default, cross-modal cooldown, and mobile edit protection', async () => {
  const sendCalls = []
  const confirmCalls = []
  const contacts = [
    { id: 'phone-1', userId: 'u1', provider: 'mobile', identity: '138****0000' },
    { id: 'mail-1', userId: 'u1', provider: 'email', identity: 'xieyh@jetlinks.cn' },
  ]
  const { cooldownStore, identityVerify } = loadIdentityModules({
    getSelfIdentitiesForVerify: async () => ({ result: contacts }),
    requestIdentityVerify: async (id, payload) => {
      sendCalls.push({ id, payload })
      return {
        result: {
          requestId: `req-${sendCalls.length}`,
          token: `tok-${sendCalls.length}`,
          intervalSeconds: 60,
        },
      }
    },
    confirmIdentityVerify: async (payload) => {
      confirmCalls.push(payload)
      return { result: { token: 'verified-token' } }
    },
  })

  const scope1 = effectScope()
  const v1 = scope1.run(() => identityVerify.useIdentityVerify({ getVerifyKey: () => 'verify-key-1' }))
  await v1.loadIdentities()

  // 1. 默认优先选中邮箱；未发码前验证码输入框和确认按钮均禁用
  assert.equal(v1.selectedIdentity.value?.id, 'mail-1')
  assert.equal(v1.codeInputDisabled.value, true)
  assert.equal(v1.canConfirm.value, false)
  assert.equal(v1.canSendCode.value, true)
  assert.equal(v1.sendButtonText.value, '获取验证码')

  // 2. 点击获取验证码：解锁输入框、进入倒计时、防止重复获取
  const sentEmail = await v1.sendCode()
  assert.equal(sentEmail, true)
  assert.equal(sendCalls[0].payload.key, 'verify-key-1')
  assert.equal(sendCalls.length, 1)
  assert.equal(v1.codeInputDisabled.value, false)
  assert.equal(v1.canSendCode.value, false)
  assert.ok(v1.countdown.value > 0)
  assert.match(v1.sendButtonText.value, /^\d+s 后重发$/)
  assert.equal(v1.sentTargetDisplay.value, 'xieyh@jetlinks.cn')

  // 冷却期内再次点击发码被拦截
  assert.equal(await v1.sendCode(), false)
  assert.equal(sendCalls.length, 1)

  // 3. 切到手机：手机可独立发码，未填 11 位完整手机号前按钮禁用
  v1.handleIdentityChange('phone-1')
  assert.equal(v1.isMobileProvider.value, true)
  assert.equal(v1.canSendCode.value, false)
  assert.equal(v1.codeInputDisabled.value, true)
  v1.formState.identityValue = '13800000000'
  assert.equal(v1.canSendCode.value, true)
  assert.equal(await v1.sendCode(), true)
  assert.equal(sendCalls.length, 2)
  assert.equal(v1.codeInputDisabled.value, false)

  // 修改已发码的手机号：立即锁定验证码框并提示重新获取，不提交错配码
  v1.formState.identityValue = '13900000000'
  assert.equal(v1.phoneChangedAfterSend.value, true)
  assert.equal(v1.codeInputDisabled.value, true)
  assert.equal(v1.canConfirm.value, false)

  // 4. 模拟关闭弹窗并重新打开：邮箱冷却与未消费凭证保持有效，不重置也不死锁
  v1.dispose()
  scope1.stop()

  const otherScope = effectScope()
  const other = otherScope.run(() => identityVerify.useIdentityVerify({ getVerifyKey: () => 'verify-key-2' }))
  await other.loadIdentities()
  assert.ok(other.countdown.value > 0)
  assert.equal(other.codeInputDisabled.value, true)
  other.dispose()
  otherScope.stop()

  const scope2 = effectScope()
  const v2 = scope2.run(() => identityVerify.useIdentityVerify({ getVerifyKey: () => 'verify-key-1' }))
  await v2.loadIdentities()

  assert.equal(v2.selectedIdentity.value?.id, 'mail-1')
  assert.ok(v2.countdown.value > 0)
  assert.equal(v2.canSendCode.value, false)
  assert.equal(v2.codeInputDisabled.value, false)
  assert.equal(v2.canConfirm.value, false)

  v2.formState.code = '123456'
  assert.equal(v2.canConfirm.value, true)
  const token = await v2.confirm()
  assert.equal(token, 'verified-token')
  assert.equal(confirmCalls.length, 1)
  assert.equal(confirmCalls[0].key, 'verify-key-1')
  assert.equal(confirmCalls[0].provider, 'email')
  assert.equal(confirmCalls[0].params.code, '123456')

  // 确认成功后，凭证已消费，但冷却期仍然保留以防紧接着刷码
  const afterConfirm = cooldownStore.getIdentitySessionSnapshot(
    cooldownStore.buildIdentitySessionKey('mail-1', 'u1'),
  )
  assert.equal(afterConfirm.validation, null)
  assert.ok(afterConfirm.remainingSeconds > 0)

  v2.dispose()
  scope2.stop()
  cooldownStore.clearIdentityVerifySessions()
})

test('useIdentityVerify distinguishes load error from empty identities and handles mobile-only accounts', async () => {
  let failLoad = true
  const { identityVerify } = loadIdentityModules({
    getSelfIdentitiesForVerify: async () => {
      if (failLoad) throw new Error('network error')
      return {
        result: [{ id: 'only-phone', userId: 'u2', provider: 'mobile', identity: '139****1234' }],
      }
    },
  })

  const scope = effectScope()
  const v = scope.run(() => identityVerify.useIdentityVerify({ getVerifyKey: () => 'k' }))

  await v.loadIdentities()
  assert.equal(v.loadError.value, true)
  assert.equal(v.isEmpty.value, false)
  assert.equal(v.isReady.value, false)

  failLoad = false
  await v.loadIdentities()
  assert.equal(v.loadError.value, false)
  assert.equal(v.isEmpty.value, false)
  assert.equal(v.isReady.value, true)
  assert.equal(v.hasMultipleIdentities.value, false)
  assert.equal(v.selectedIdentity.value?.id, 'only-phone')
  assert.equal(v.isMobileProvider.value, true)

  v.dispose()
  scope.stop()
})
