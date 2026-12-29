const UUID_V4_BYTE_LENGTH = 16

function formatUuidV4(bytes: Uint8Array): string {
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * 生成标准 UUID v4。
 * 局域网/内网 HTTP 非安全上下文不提供 crypto.randomUUID，自动回退到 crypto.getRandomValues。
 */
export function createUuid(): string {
  const cryptoApi = globalThis.crypto
  if (typeof cryptoApi?.randomUUID === 'function') {
    try {
      return cryptoApi.randomUUID()
    } catch {
      // 部分受限运行环境会暴露但拒绝调用 randomUUID，继续回退到 getRandomValues。
    }
  }
  const bytes = new Uint8Array(UUID_V4_BYTE_LENGTH)
  if (typeof cryptoApi?.getRandomValues === 'function') {
    try {
      cryptoApi.getRandomValues(bytes)
      return formatUuidV4(bytes)
    } catch {
      // 受限环境无法读取随机源时降级生成同格式 UUID v4。
    }
  }
  for (let i = 0; i < UUID_V4_BYTE_LENGTH; i++) {
    bytes[i] = Math.floor(Math.random() * 256)
  }
  return formatUuidV4(bytes)
}
