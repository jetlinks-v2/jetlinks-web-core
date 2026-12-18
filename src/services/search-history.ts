import { deleteSearchHistory, getSearchHistory, saveSearchHistory } from '../api/comm'

/** 读操作时再取 target，组件复用且路由切换后不能继续写入上一个历史分组。 */
export function searchHistory(target: () => string) {
  return {
    request: (data: unknown) => saveSearchHistory(data, target()),
    historyRequest: () => getSearchHistory(target()),
    deleteRequest: (_target: string, id: string) => deleteSearchHistory(target(), id)
  }
}
