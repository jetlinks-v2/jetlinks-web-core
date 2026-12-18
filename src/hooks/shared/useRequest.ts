import { onUnmounted, ref } from 'vue'
import type { Ref } from 'vue'
import { isFunction, get, isArray } from 'lodash-es'
import type { AxiosResponseRewrite } from '@jetlinks-web/types'

export interface UseRequestResult<S> {
  data: Ref<S>
  loading: Ref<boolean>
  run: (...args: any[]) => Promise<S>
  reload: Reload
  stopPolling: StopPolling
}

export interface RequestOptions<T, S, U = S> {
  immediate: boolean
  /**
   * 成功回调
   * @param data
   * @returns
   */
  onSuccess: (data: AxiosResponseRewrite<T>) => U | void | Promise<U | void>
  /**
   * 返回参数处理
   * @returns
   */
  formatName: string | string[]
  onError: (e: any) => void

  onWarn: (e: any) => void

  defaultParams: unknown

  defaultValue?: S

  /**
   * 轮询间隔，单位毫秒，小于等于 0 时不启用
   */
  pollingInterval?: number
}

const defaultOptions = {
  immediate: true,
  formatName: 'result',
  pollingInterval: 0
}

type Reload = () => void
type StopPolling = () => void

export const useRequest = <T = any, S = any>(
  request: (...args: any[]) => Promise<AxiosResponseRewrite<T>>,
  options: Partial<RequestOptions<T, S>> = defaultOptions
): UseRequestResult<S> => {
  const _options = {
    ...defaultOptions,
    ...options
  }

  const loading = ref(false)
  const data = ref<S>(_options.defaultValue as S) as Ref<S>
  let pollingTimer: ReturnType<typeof setTimeout> | undefined
  let lastRunArgs: any[] = []
  let hasLastRunArgs = false
  let pending = 0
  let isUnmounted = false
  let isPollingStopped = false

  const clearPollingTimer = () => {
    if (pollingTimer) {
      clearTimeout(pollingTimer)
      pollingTimer = undefined
    }
  }

  const resolveDefaultArgs = (): any[] => {
    if (_options.defaultParams === undefined) {
      return []
    }

    return isArray(_options.defaultParams) ? _options.defaultParams : [_options.defaultParams]
  }

  const resolvePollingArgs = (): any[] => {
    return hasLastRunArgs ? lastRunArgs : resolveDefaultArgs()
  }

  const schedulePolling = () => {
    clearPollingTimer()

    const interval = Number(_options.pollingInterval ?? 0)

    if (isUnmounted || isPollingStopped || !Number.isFinite(interval) || interval <= 0) {
      return
    }

    pollingTimer = setTimeout(() => {
      if (isUnmounted) {
        return
      }

      void run(...resolvePollingArgs()).catch(() => undefined)
    }, interval)
  }

  async function run(this: unknown, ...arg: any[]): Promise<S> {
    if (!request || !isFunction(request)) {
      return Promise.reject('request is not a function')
    }

    hasLastRunArgs = true
    lastRunArgs = arg
    clearPollingTimer()
    pending++
    loading.value = true

    try {
      const resp = await request.apply(this, arg)

      if (resp?.success) {
        const successData = await _options.onSuccess?.(resp)
        const value = successData ?? get(resp, _options.formatName!)
        if (!isUnmounted) data.value = value
        return value as S
      }

      _options.onError?.(resp)
      return Promise.reject(resp)
    } catch (e) {
      console.warn(e)
      _options.onWarn?.(e)
      throw e
    } finally {
      // 手动刷新可能与上次请求重叠。所有在途请求结束后再恢复轮询。
      pending--
      loading.value = pending > 0
      if (pending === 0) schedulePolling()
    }
  }

  function reload() {
    // 重新触发
    const args = resolveDefaultArgs()

    void run(...args).catch(() => undefined)
  }

  function stopPolling() {
    isPollingStopped = true
    clearPollingTimer()
  }

  if (_options.immediate) {
    // 主动触发
    reload()
  }

  onUnmounted(() => {
    isUnmounted = true
    stopPolling()
  })

  return {
    data: data as Ref<S>,
    loading,
    run,
    reload,
    stopPolling
  }
}
