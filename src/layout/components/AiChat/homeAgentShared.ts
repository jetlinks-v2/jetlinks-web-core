import type { HomeAgentCapabilityContext, MaybeArray } from './homeAgentContracts'

/** Keep the legacy route keys but never send the query or fragment to the agent. */
export const agentRouteSummary = ({ name, path, title }: HomeAgentCapabilityContext['currentRoute']) =>
  ({ name, title, path, fullPath: path })

export type HomeAgentProviderContribution =
  | 'capabilities'
  | 'pageFields'
  | 'skillBindings'
  | 'clientTools'
  | 'workflowGuides'
  | 'promptExamples'
  | 'systemPromptLines'

export const DEFAULT_HOME_AGENT_LIMIT = 20

export const toArray = <T>(value: MaybeArray<T>): T[] => {
  if (value === undefined || value === null) return []
  return (Array.isArray(value) ? value : [value]).filter((item): item is T => !!item)
}

/**
 * Keeps one optional capability provider from invalidating the base catalog or sibling providers.
 * Contract errors remain fail-closed because the rejected contribution is never advertised or executed.
 */
export const readHomeAgentProviderContribution = <T>(
  providerId: unknown,
  contribution: HomeAgentProviderContribution,
  read: () => MaybeArray<T>,
): T[] => {
  try {
    return toArray(read())
  } catch (cause) {
    console.error('[HomeAgentRuntime] Rejected provider contribution.', {
      providerId: normalizeText(providerId) || 'unknown',
      contribution,
    }, cause)
    return []
  }
}

export const resolveMaybeArray = <T>(
  value: MaybeArray<T> | (() => MaybeArray<T>) | undefined,
) => (typeof value === 'function' ? toArray((value as () => MaybeArray<T>)()) : toArray(value))

export const normalizeText = (value: unknown) => String(value || '').trim()
export const normalizeKeyword = (value: unknown) => normalizeText(value).toLowerCase()
export const normalizeRouteKey = (value: unknown) => normalizeKeyword(value)
  .replace(/^#/, '')
  .replace(/^\/+|\/+$/g, '')

export const resolveOptionText = (
  value?: string | (() => string | undefined),
) => normalizeText(typeof value === 'function' ? value() : value)

export const uniqueStrings = (items: unknown[]) => {
  const seen = new Set<string>()
  const result: string[] = []
  items.forEach((item) => {
    const text = normalizeText(item)
    if (!text || seen.has(text)) return
    seen.add(text)
    result.push(text)
  })
  return result
}

export const clampLimit = (value: unknown, defaultValue = DEFAULT_HOME_AGENT_LIMIT) => {
  const numberValue = Number(value)
  if (!Number.isFinite(numberValue)) return defaultValue
  return Math.min(100, Math.max(1, Math.floor(numberValue)))
}

export const isPlainRecord = (value: unknown): value is Record<string, any> => (
  !!value && typeof value === 'object' && !Array.isArray(value)
)

export const compactDefined = (value: Record<string, any>) => (
  Object.fromEntries(Object.entries(value).filter(([, item]) => {
    if (Array.isArray(item)) return item.length > 0
    return item !== undefined && item !== null && item !== ''
  }))
)
