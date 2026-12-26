import { createApp, h } from 'vue'
import andtv from 'ant-design-vue'
import { request } from '@jetlinks-web/core'
import i18n from '@jetlinks-web-core/locales'
import pinia from '@jetlinks-web-core/store/pinia'
import { useVerifyStore } from '@jetlinks-web-core/store/verify'
import VerifyDialog from '@jetlinks-web-core/views/verify/index.vue'
import type { VerifyRequiredResult } from '@jetlinks-web-core/api/verify'

/** 非一次性校验通过后缓存的 key/token，供请求头使用（避免拦截器内 pinia 未就绪） */
let verifyHeadersCache: { key: string; token: string } | null = null
let currentVerifyPromise: Promise<{ key: string; token: string; disposable: boolean } | null> | null = null
const OPTIONAL_SILENT_404_URLS = [
  '/organization/workspaces/_query',
  '/console/project/installed-applications',
]

export function getVerifyHeadersCache() {
  let cache = verifyHeadersCache
  if (!cache) {
    try {
      const raw = localStorage.getItem('jetlinks_verify_cache')
      if (raw) cache = JSON.parse(raw) as { key: string; token: string }
    } catch {
      // ignore
    }
  }
  return cache
}

export function clearVerifyCacheState() {
  verifyHeadersCache = null
  useVerifyStore(pinia).clearCache()
}

export function isVerifyCanceledError(description: unknown, err: any) {
  const data = err?.response?.data
  const errorMessage = err?.message || data?.message || description || ''
  const errorCode = err?.code || data?.code || ''
  return Boolean(
    errorMessage === 'verify_canceled' ||
    String(errorMessage).includes('verify_canceled') ||
    errorCode === 'verify_canceled' ||
    String(errorCode).includes('verify_canceled') ||
    String(description ?? '').includes('verify_canceled')
  )
}

export function isSilentErrorRequest(requestConfig: Record<string, any> | undefined, status?: number) {
  if (requestConfig?.hiddenError || requestConfig?.silent) {
    return true
  }
  const url = typeof requestConfig?.url === 'string' ? requestConfig.url : ''
  if (!url) return false
  if (status === 404 && OPTIONAL_SILENT_404_URLS.some(pattern => url.includes(pattern))) {
    return true
  }
  return false
}

export function resolveApiErrorDescription(
  description: unknown,
  key: unknown,
  err: any,
  t: (key: string) => string,
  te?: (key: string) => boolean,
) {
  if (key === 'timeout') {
    return t('comm.api.timeout')
  }

  const raw = typeof description === 'string' ? description.trim() : ''
  const isEmpty = !raw || raw === 'undefined' || raw === 'null' || raw === 'undefined undefined' || raw === 'Error'

  if (!isEmpty) {
    if (typeof te === 'function' && te(raw)) {
      return t(raw)
    }
    return raw
  }

  const status = Number(err?.response?.status ?? key)
  if (status >= 500) return t('comm.api.serverError')
  if (status === 404) return t('comm.api.notFound')
  if (status === 403) return t('comm.api.forbidden')
  return t('comm.api.requestFailed')
}

function openVerifyDialog(verifyResult: VerifyRequiredResult): Promise<{ key: string; token: string; disposable: boolean } | null> {
  if (currentVerifyPromise) {
    return currentVerifyPromise.then(payload =>
      !payload || (payload.key === verifyResult.key && !payload.disposable) ? payload : openVerifyDialog(verifyResult)
    )
  }
  currentVerifyPromise = new Promise((resolve) => {
    const wrapper = document.createElement('div')
    document.body.appendChild(wrapper)
    const app = createApp({
      render() {
        return h(VerifyDialog, {
          verifyResult,
          onSuccess: (payload: { key: string; token: string; disposable: boolean }) => {
            currentVerifyPromise = null
            resolve(payload)
            setTimeout(() => {
              app.unmount()
              wrapper.remove()
            }, 0)
          },
          onCancel: () => {
            currentVerifyPromise = null
            resolve(null)
            setTimeout(() => {
              app.unmount()
              wrapper.remove()
            }, 0)
          },
        })
      },
    })
    app.use(pinia).use(i18n).use(andtv)
    app.mount(wrapper)
  })
  return currentVerifyPromise
}

export function handleVerifyAndRetry(err: any): Promise<any> {
  const data = err?.response?.data
  const verifyResult: VerifyRequiredResult = {
    type: data.result.type,
    key: data.result.key,
    disposable: !!data.result.disposable,
  }
  const failedConfig = err?.config ?? err?.response?.config
  const doRetry = (ax: any, retryConfig: any): Promise<any> => {
    if (typeof ax === 'function') return Promise.resolve(ax(retryConfig))
    if (ax && typeof ax.request === 'function') return Promise.resolve(ax.request(retryConfig))
    if (ax && typeof ax === 'object' && typeof ax.default?.request === 'function') {
      return Promise.resolve(ax.default.request(retryConfig))
    }
    const method = (retryConfig.method || 'get').toLowerCase()
    const url = retryConfig.url || retryConfig.baseURL
    if (ax && url && typeof ax[method] === 'function') {
      const args = method === 'get' ? [url, retryConfig] : [url, retryConfig.data ?? retryConfig.params, retryConfig]
      return Promise.resolve(ax[method](...args))
    }
    return Promise.reject(new Error('no request instance'))
  }
  return openVerifyDialog(verifyResult).then((payload) => {
    if (!payload || payload.key !== verifyResult.key) return Promise.reject(new Error('verify_canceled'))
    if (!failedConfig) return Promise.reject(err)
    if (!payload.disposable) {
      useVerifyStore().setCache(payload.key, payload.token)
      verifyHeadersCache = { key: payload.key, token: payload.token }
    }
    const headers = { ...(failedConfig.headers || {}), 'x-verify-key': payload.key, 'x-verify-token': payload.token }
    return doRetry(request, { ...failedConfig, headers, verifyRetry: true })
  })
}
