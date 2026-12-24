import { defineStore } from 'pinia'
import { ref } from 'vue'
import { uiList } from "@jetlinks-web-core/api/application";
import { isSubApp } from '@jetlinks-web-core/utils/consts'

export type ApplicationItemType = {
  id: string
  path: string
  name: string
  version?: string
  description?: string
  provider?: string
  page?: {
    baseUrl?: string
    routeType?: 'hash' | 'history'
    parameters?: Array<{ key?: string; value?: string }>
    [key: string]: unknown
  }
  [key: string]: unknown
}

const normalizeApplicationPath = (item: ApplicationItemType) => {
  const configuredPath = typeof item.path === 'string' ? item.path.trim() : ''
  // 优先保留后端配置的独立资源目录路径，未配置时回退到同源应用前缀。
  if (configuredPath) return configuredPath
  const id = item.id?.trim().replace(/^\/+|\/+$/g, '')
  return id ? new URL(`/${encodeURIComponent(id)}`, window.location.origin).toString() : ''
}

export const useApplication = defineStore('application', () => {
  const appList = ref<Array<ApplicationItemType>>([])

  let loaded = false
  let loadPromise: Promise<void> | undefined
  let generation = 0

  /**
   * 合并当前上下文的应用发现请求；由 generation 隔离重置后的过期响应，失败不缓存且可重试。
   */
  const queryApplication = (): Promise<void> => {
    if (loaded) return Promise.resolve()
    if (loadPromise) return loadPromise

    const currentGeneration = generation
    const loading = (async () => {
      try {
        const resp = await uiList()
        if (currentGeneration !== generation) return
        if (!resp.success || !Array.isArray(resp.result)) {
          throw new Error(resp.message || '查询应用列表失败')
        }
        let result: ApplicationItemType[] = resp.result
        if (import.meta.env.VITE_MODULE_NAME && !isSubApp) { // 子模块编译之后独立运行时，排除自身
          result = result.filter(item => (item.name + '-ui') !== import.meta.env.VITE_MODULE_NAME)
        }

        result = result.map((item: ApplicationItemType) => ({
          ...item,
          path: normalizeApplicationPath(item),
        }))
        appList.value = result
        loaded = true
      } catch (error) {
        // reset 前的失败不属于当前上下文，也不能清除新一轮的加载状态。
        if (currentGeneration !== generation) return
        console.error('查询应用列表失败:', error)
        throw error
      }
    })().finally(() => {
      if (loadPromise === loading) loadPromise = undefined
    })
    loadPromise = loading
    return loading
  }

  /**
   * 根据ID查找应用
   */
  const findAppById = (appId: string) => appList.value.find((item: any) => item.id === appId)

  const init = () => {
    generation += 1
    loaded = false
    loadPromise = undefined
    appList.value = []
  }

  return {
    appList,
    queryApplication,
    findAppById,
    init,
  }
})
