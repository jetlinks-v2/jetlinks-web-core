const RESOURCE_LOAD_ERROR_PATTERN = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading CSS chunk|Outdated Optimize Dep|ERR_OUTDATED_OPTIMIZED_DEP/i

/** 只匹配会阻断动态页面资源的错误，普通接口失败不应触发整页刷新提示。 */
export const isResourceLoadError = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error || '')
  return RESOURCE_LOAD_ERROR_PATTERN.test(message)
}
