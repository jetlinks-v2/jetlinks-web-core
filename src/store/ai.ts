import {defineStore} from "pinia";
import {existsAiAgentSupport, queryAgentList} from "@jetlinks-web-core/api/comm";

const isForbiddenError = (error: any): boolean => {
  const data = error?.response?.data ?? error?.data
  if (data?.code === 'verify.required' || data?.message === 'error.verify.requred') return false
  return error?.response?.status === 403 || error?.status === 403
}

export const useAIStore = defineStore('ai', () => {
  const showAiButton = ref(false)
  const showAiDrawer = ref(false)
  const agentList = ref<any[]>([])
  const parameters = ref<any>({})
  const bubbleConfig = ref<Record<string, any>>({})
  const bubbleUnreadCount = ref(0)
  const activeClientId = ref('')
  const pendingClientId = ref('')
  const aiAgentSupported = ref<boolean | undefined>(undefined)
  const forbiddenClientIds = new Set<string>()
  let supportPromise: Promise<boolean> | undefined
  let queryVersion = 0
  let pendingQuery: {
    clientId: string;
    version: number;
    parameters: Record<string, any>;
    promise: Promise<void>;
  } | undefined

  const setBubbleConfig = (_parameters: Record<string, any> = {}) => {
    bubbleConfig.value = {
      icon: _parameters.bubbleIcon,
      iconBadge: _parameters.bubbleIconBadge,
      className: _parameters.bubbleClassName,
      tooltip: _parameters.bubbleTooltip,
    }
  }

  const clearBubbleUnread = () => {
    bubbleUnreadCount.value = 0
  }

  const incrementBubbleUnread = (step = 1) => {
    if (showAiDrawer.value) {
      clearBubbleUnread()
      return
    }
    bubbleUnreadCount.value = Math.min(99, bubbleUnreadCount.value + Math.max(1, step))
  }

  // 隐藏入口保留现有会话输入；真正释放由 releaseAgentConversation 清理。
  const hideAiButton = () => {
    queryVersion += 1
    activeClientId.value = ''
    pendingClientId.value = ''
    showAiButton.value = false
    showAiDrawer.value = false
    bubbleConfig.value = {}
    clearBubbleUnread()
  }

  const resetAgentState = (clearClient = true) => {
    if (clearClient) {
      activeClientId.value = ''
      pendingClientId.value = ''
    }
    showAiButton.value = false
    showAiDrawer.value = false
    agentList.value = []
    parameters.value = {}
    bubbleConfig.value = {}
    clearBubbleUnread()
  }

  const init = () => {
    queryVersion += 1
    forbiddenClientIds.clear()
    aiAgentSupported.value = undefined
    supportPromise = undefined
    pendingQuery = undefined
    resetAgentState()
  }

  // 关闭窗口/显示窗口
  const setDrawer = (bool: boolean) => {
    showAiDrawer.value = bool
    if (bool) {
      clearBubbleUnread()
    }
  }

  const prepareAgentConversation = (
    clientId: string,
    _parameters: Record<string, any> = {},
  ) => {
    const nextClientId = String(clientId || '')
    if (!nextClientId) return

    const nextParameters = _parameters || {}
    // 壳层对同一 pending client 的空 prepare 不得抬升 queryVersion，否则会丢弃页面正在进行的 queryAgent。
    if (pendingClientId.value === nextClientId) {
      const nextSubjectId = String(nextParameters.deviceId || nextParameters.subjectId || '')
      const currentSubjectId = String(parameters.value?.deviceId || parameters.value?.subjectId || '')
      const emptyPrepare = !Object.keys(nextParameters).length
      if (emptyPrepare || nextSubjectId === currentSubjectId) {
        if (!emptyPrepare) {
          parameters.value = nextParameters
          setBubbleConfig(parameters.value)
        }
        return
      }
    }

    queryVersion += 1
    pendingClientId.value = nextClientId
    if (activeClientId.value !== nextClientId) {
      activeClientId.value = ''
      showAiButton.value = false
      showAiDrawer.value = false
      agentList.value = []
      clearBubbleUnread()
    }
    parameters.value = nextParameters
    setBubbleConfig(parameters.value)
  }

  const releaseAgentConversation = (clientId: string) => {
    const nextClientId = String(clientId || '')
    if (!nextClientId) return

    if (pendingClientId.value === nextClientId) {
      queryVersion += 1
      pendingClientId.value = ''
    }
    if (activeClientId.value === nextClientId) {
      // 仅释放匹配 owner，避免隐藏窗口误卸载仍在执行的会话。
      queryVersion += 1
      resetAgentState()
    }
  }

  const openAgentConversation = (
    list: any[] = [],
    _parameters: Record<string, any> = {},
    open = true,
  ) => {
    queryVersion += 1
    activeClientId.value = String(_parameters?.clientId || _parameters?.subjectId || '')
    pendingClientId.value = ''
    agentList.value = Array.isArray(list) ? list : []
    parameters.value = _parameters || {}
    setBubbleConfig(parameters.value)
    showAiButton.value = agentList.value.length > 0
    showAiDrawer.value = Boolean(open && agentList.value.length)
    if (showAiDrawer.value) {
      clearBubbleUnread()
    }
  }

  const resolveSupportedResponse = (resp: any): boolean | undefined => {
    if (typeof resp === 'boolean') {
      return resp
    }
    if (typeof resp?.result === 'boolean') {
      return resp.result
    }
    if (typeof resp?.data === 'boolean') {
      return resp.data
    }
    return undefined
  }

  const ensureAiAgentSupport = async () => {
    if (aiAgentSupported.value !== undefined) {
      return aiAgentSupported.value
    }
    if (!supportPromise) {
      const request = existsAiAgentSupport()
        .then((resp) => {
          // 会话重置后，旧探测不能覆盖新会话的能力缓存。
          if (supportPromise !== request) return false
          const supported = resolveSupportedResponse(resp)
          if (supported !== undefined) {
            aiAgentSupported.value = supported
          }
          return supported === true
        })
        .catch(() => {
          // Transport, authentication, and startup failures are not authoritative
          // capability answers. Keep the state unknown so a later lifecycle sync can retry.
          return false
        })
        .finally(() => {
          if (supportPromise === request) supportPromise = undefined
        })
      supportPromise = request
    }
    return supportPromise
  }

  // 查询智能体列表
  const queryAgent = async (clientId: string, _parameters: Record<string, any> = {}) => {
    if (forbiddenClientIds.has(clientId)) {
      queryVersion += 1
      resetAgentState()
      return
    }
    // Route/context refreshes reuse the current deployment without hiding or unmounting the bubble.
    if (activeClientId.value === clientId && !pendingClientId.value && agentList.value.length) {
      if (Object.keys(_parameters).length) {
        parameters.value = _parameters
        setBubbleConfig(_parameters)
      }
      return
    }
    // Merge only the still-current request. A prepare/release or another owner invalidates it.
    if (pendingQuery?.clientId === clientId && pendingQuery.version === queryVersion) {
      if (Object.keys(_parameters).length) pendingQuery.parameters = _parameters
      return pendingQuery.promise
    }
    const currentVersion = queryVersion + 1
    queryVersion = currentVersion
    pendingClientId.value = clientId
    resetAgentState(false)
    const query = {
      clientId,
      version: currentVersion,
      parameters: _parameters,
      promise: Promise.resolve(),
    }
    pendingQuery = query
    query.promise = (async () => {
      const supported = await ensureAiAgentSupport()
      if (!supported || currentVersion !== queryVersion) {
        if (currentVersion === queryVersion) {
          pendingClientId.value = ''
          activeClientId.value = ''
        }
        return
      }

      try {
        const resp = await queryAgentList('pagePoint', clientId)
        if (currentVersion !== queryVersion) {
          return
        }
        pendingClientId.value = ''
        if (resp.success && Array.isArray(resp.result) && resp.result.length) {
          agentList.value = resp.result
          showAiButton.value = true
          parameters.value = query.parameters
          setBubbleConfig(query.parameters)
          activeClientId.value = clientId
        } else {
          activeClientId.value = ''
        }
      } catch (error) {
        if (currentVersion === queryVersion) {
          if (isForbiddenError(error)) forbiddenClientIds.add(clientId)
          resetAgentState()
        }
      }
    })().finally(() => {
      if (pendingQuery === query) pendingQuery = undefined
    })
    return query.promise
  }

  return {
    init,
    showAiButton,
    showAiDrawer,
    agentList,
    parameters,
    bubbleConfig,
    bubbleUnreadCount,
    activeClientId,
    pendingClientId,
    aiAgentSupported,
    hideAiButton,
    queryAgent,
    setDrawer,
    openAgentConversation,
    prepareAgentConversation,
    releaseAgentConversation,
    clearBubbleUnread,
    incrementBubbleUnread,
  }
})
