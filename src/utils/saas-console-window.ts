const consoleWindowName = 'jetlinks-saas-console'
const expansionChannel = 'jetlinks-saas-project-expansion'
let consoleWindow: Window | null = null
let consoleWindowOrigin = ''
let consoleWindowKey = ''

function navigateInOpenConsole(destination: URL): Promise<boolean> {
  if (destination.origin !== window.location.origin || typeof BroadcastChannel === 'undefined') {
    return Promise.resolve(false)
  }

  return new Promise(resolve => {
    const channel = new BroadcastChannel(expansionChannel)
    const requestId = window.crypto.randomUUID?.() ?? Math.random().toString(36)
    const timeout = window.setTimeout(() => {
      channel.close()
      resolve(false)
    }, 180)
    channel.onmessage = ({ data }) => {
      if (data?.type !== 'available' || data.requestId !== requestId || typeof data.windowId !== 'string') return
      window.clearTimeout(timeout)
      channel.postMessage({ type: 'navigate', windowId: data.windowId, hash: destination.hash })
      channel.close()
      resolve(true)
    }
    channel.postMessage({ type: 'find', requestId })
  })
}

export async function openSaasConsoleProject(destination: URL) {
  if (consoleWindow && !consoleWindow.closed && consoleWindowOrigin === destination.origin) {
    if (destination.origin === window.location.origin) {
      consoleWindow.location.href = destination.href
    } else {
      consoleWindow.postMessage({
        type: 'jetlinks-saas-expansion', key: consoleWindowKey, hash: destination.hash,
      }, destination.origin)
    }
    consoleWindow.focus()
    return true
  }
  if (await navigateInOpenConsole(destination)) return true

  const address = new URL(destination)
  consoleWindowOrigin = address.origin
  consoleWindowKey = ''
  if (address.origin !== window.location.origin) {
    // 跨域只通过当前窗口创建时授予的随机标识请求控制台内导航。
    consoleWindowKey = Array.from(window.crypto.getRandomValues(new Uint8Array(16)), part => part.toString(16).padStart(2, '0')).join('')
    address.hash += '&expansionWindowKey=' + consoleWindowKey
  }
  consoleWindow = window.open(address.href, consoleWindowName)
  if (!consoleWindow) return false
  try {
    consoleWindow.opener = null
  } catch {
    // 已打开的跨域窗口可能已经完成导航。
  }
  consoleWindow.focus()
  return true
}
