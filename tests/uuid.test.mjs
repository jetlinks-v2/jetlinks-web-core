import assert from 'node:assert/strict'
import test from 'node:test'
import { createUuid } from '../src/utils/uuid.ts'

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function withCrypto(t, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
  Object.defineProperty(globalThis, 'crypto', { value, configurable: true, writable: true })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'crypto', original)
    else delete globalThis.crypto
  })
}

test('createUuid 优先使用 crypto.randomUUID 并返回其结果', t => {
  const expected = '12345678-1234-4123-8123-123456789abc'
  let calls = 0
  withCrypto(t, {
    randomUUID() {
      calls++
      return expected
    },
  })
  assert.equal(createUuid(), expected)
  assert.equal(calls, 1)
})

test('HTTP 非安全上下文缺少 crypto.randomUUID 时回退 getRandomValues 生成标准 UUID v4', t => {
  const nativeGetRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto)
  withCrypto(t, { getRandomValues: nativeGetRandomValues })

  const generated = new Set()
  for (let i = 0; i < 64; i++) {
    const id = createUuid()
    assert.match(id, UUID_V4_PATTERN)
    generated.add(id)
  }
  assert.equal(generated.size, 64)
})

test('crypto.randomUUID 抛错时回退 getRandomValues 生成标准 UUID v4', t => {
  const nativeGetRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto)
  withCrypto(t, {
    randomUUID() {
      throw new Error('Not in a secure context')
    },
    getRandomValues: nativeGetRandomValues,
  })

  assert.match(createUuid(), UUID_V4_PATTERN)
})

test('getRandomValues 输出极值字节时严格按 RFC 4122 设置版本位、变体位并补齐前导零', t => {
  withCrypto(t, {
    getRandomValues(bytes) {
      bytes.fill(0x00)
      return bytes
    },
  })
  assert.equal(createUuid(), '00000000-0000-4000-8000-000000000000')

  withCrypto(t, {
    getRandomValues(bytes) {
      bytes.fill(0xff)
      return bytes
    },
  })
  assert.equal(createUuid(), 'ffffffff-ffff-4fff-bfff-ffffffffffff')
})

test('crypto.getRandomValues 抛错时降级到 Math.random 生成标准 UUID v4', t => {
  withCrypto(t, {
    getRandomValues() {
      throw new Error('QuotaExceededError')
    },
  })

  assert.match(createUuid(), UUID_V4_PATTERN)
})

test('极端环境缺少 crypto 时仍降级生成标准 UUID v4 且不抛错', t => {
  withCrypto(t, undefined)

  const generated = new Set()
  for (let i = 0; i < 32; i++) {
    const id = createUuid()
    assert.match(id, UUID_V4_PATTERN)
    generated.add(id)
  }
  assert.equal(generated.size, 32)
})
