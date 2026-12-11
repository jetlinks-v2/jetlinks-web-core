import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  getWorkbenchSettings_api,
  saveWorkbenchSettings_api,
} from '@jetlinks-web-core/api/account/workbench'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import {
  getDefaultViewCards,
  WORKBENCH_CARD_DEFINITIONS,
} from './workbenchCards'
import { packWorkbenchCards } from './workbenchPack'
import type {
  WorkbenchCardItem,
  WorkbenchCardSize,
  WorkbenchToastState,
  WorkbenchViewConfig,
} from './types'

export const AI_VIEW_ID = 'ai'

interface PersistedWorkbenchSettings {
  views: WorkbenchViewConfig[]
  homeViewId: string
  aiSideCollapsed: boolean
}

const isValidCardItem = (item: unknown): item is WorkbenchCardItem => {
  if (!item || typeof item !== 'object') return false
  const rec = item as WorkbenchCardItem
  const def = WORKBENCH_CARD_DEFINITIONS[rec.k]
  return !!def && def.sizes.includes(rec.z)
}

const parsePersistedSettings = (raw: unknown): PersistedWorkbenchSettings | null => {
  let payload: unknown = raw
  if (typeof payload === 'string') {
    const trimmed = payload.trim()
    if (!trimmed) return null
    try {
      payload = JSON.parse(trimmed)
    } catch {
      return null
    }
  }
  if (!payload || typeof payload !== 'object') return null
  const record = payload as Record<string, unknown>
  const views = Array.isArray(record.views)
    ? record.views
      .filter((v): v is Partial<WorkbenchViewConfig> & { id: string } => (
        !!v && typeof v === 'object' && typeof (v as WorkbenchViewConfig).id === 'string'
      ))
      .map(v => ({
        id: v.id,
        name: typeof v.name === 'string' && v.name.trim() ? v.name.trim() : v.id,
        cards: Array.isArray(v.cards) ? v.cards.filter(isValidCardItem) : [],
      }))
    : []
  const homeViewId = typeof record.homeViewId === 'string' ? record.homeViewId : ''
  const aiSideCollapsed = record.aiSideCollapsed === true
  return { views, homeViewId, aiSideCollapsed }
}

const readTabActiveView = (key: string): string => {
  if (typeof sessionStorage === 'undefined') return ''
  try {
    return sessionStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

const writeTabActiveView = (key: string, id: string) => {
  if (typeof sessionStorage === 'undefined') return
  try {
    if (id) sessionStorage.setItem(key, id)
    else sessionStorage.removeItem(key)
  } catch {
    // ignore storage quota errors
  }
}

export function useWorkbenchViews() {
  const { t } = useI18n()
  const userStore = useUserStore()

  const settingKey = computed(() => {
    const projectCode = getProjectCodeFromLocation()
    return projectCode ? `views_${projectCode}` : 'views'
  })

  const tabActiveKey = computed(() => {
    const userId = userStore.userInfo?.id || userStore.userInfo?.username || 'anonymous'
    return `jl.workbench.activeTab.${settingKey.value}.${userId}`
  })

  // 仅「AI 助手」固定内置；其余自定义视图由 /user/settings/workbench/{key} 接口读取与保存。
  const views = ref<WorkbenchViewConfig[]>([])
  const activeViewId = ref<string>(AI_VIEW_ID)
  const homeViewId = ref<string>('')
  const aiSideCollapsed = ref<boolean>(false)
  const loadingSettings = ref<boolean>(false)

  const editing = ref(false)
  const editingViewId = ref('')
  const draftName = ref('')
  const draftCards = ref<WorkbenchCardItem[]>([])
  const freshView = ref(false)
  const galleryOpen = ref(false)
  const toast = ref<WorkbenchToastState | null>(null)
  let toastTimer: ReturnType<typeof setTimeout> | undefined
  let loadSeq = 0

  const showToast = (text: string, undo?: () => void) => {
    if (toastTimer) clearTimeout(toastTimer)
    toast.value = { text, undo }
    toastTimer = setTimeout(() => {
      toast.value = null
    }, undo ? 6000 : 2800)
  }

  const dismissToast = () => {
    if (toastTimer) clearTimeout(toastTimer)
    toast.value = null
  }

  const triggerUndo = () => {
    const fn = toast.value?.undo
    dismissToast()
    fn?.()
  }

  const persistSettings = async () => {
    const payload: PersistedWorkbenchSettings = {
      views: views.value.map(v => ({
        id: v.id,
        name: v.name,
        cards: v.cards.map(c => ({ k: c.k, z: c.z })),
      })),
      homeViewId: homeViewId.value,
      aiSideCollapsed: aiSideCollapsed.value,
    }
    try {
      await saveWorkbenchSettings_api(settingKey.value, JSON.stringify(payload))
    } catch (error) {
      console.warn('[Workbench] 保存工作台配置失败:', error)
    }
  }

  const loadSettings = async () => {
    const seq = ++loadSeq
    loadingSettings.value = true
    views.value = []
    homeViewId.value = ''
    aiSideCollapsed.value = false
    activeViewId.value = AI_VIEW_ID

    try {
      const resp = await getWorkbenchSettings_api(settingKey.value)
      if (seq !== loadSeq) return
      const parsed = parsePersistedSettings(resp?.result?.content ?? resp?.result)
      if (parsed) {
        views.value = parsed.views
        homeViewId.value = parsed.homeViewId === AI_VIEW_ID || views.value.some(v => v.id === parsed.homeViewId)
          ? parsed.homeViewId
          : ''
        aiSideCollapsed.value = parsed.aiSideCollapsed
      }
    } catch {
      if (seq !== loadSeq) return
    } finally {
      if (seq === loadSeq) {
        const candidate = homeViewId.value || readTabActiveView(tabActiveKey.value)
        activeViewId.value = candidate === AI_VIEW_ID || views.value.some(v => v.id === candidate)
          ? candidate
          : AI_VIEW_ID
        loadingSettings.value = false
      }
    }
  }

  watch([settingKey, () => userStore.userInfo?.id], () => {
    void loadSettings()
  }, { immediate: true })

  const currentView = computed<WorkbenchViewConfig | null>(() => (
    activeViewId.value === AI_VIEW_ID
      ? null
      : views.value.find(v => v.id === activeViewId.value) || null
  ))

  const isAiView = computed(() => activeViewId.value === AI_VIEW_ID || (!editing.value && !currentView.value))

  const activeCards = computed<WorkbenchCardItem[]>(() => (
    editing.value
      ? draftCards.value
      : (currentView.value?.cards || [])
  ))

  const packedLayout = computed(() => packWorkbenchCards(activeCards.value, !editing.value))

  const selectView = (id: string) => {
    if (editing.value) return
    activeViewId.value = id
    writeTabActiveView(tabActiveKey.value, id)
  }

  const setHomeView = (id: string) => {
    homeViewId.value = id
    void persistSettings()
    const label = id === AI_VIEW_ID
      ? t('projectWorkbench.views.aiAssistant')
      : views.value.find(v => v.id === id)?.name
    showToast(label
      ? t('projectWorkbench.toast.homeViewSet', { name: label })
      : t('projectWorkbench.toast.homeViewLast'))
  }

  const toggleAiSide = () => {
    aiSideCollapsed.value = !aiSideCollapsed.value
    void persistSettings()
  }

  const startEdit = () => {
    const view = currentView.value
    if (!view) return
    editing.value = true
    editingViewId.value = view.id
    draftName.value = view.name
    draftCards.value = view.cards.map(c => ({ ...c }))
    freshView.value = false
    galleryOpen.value = false
  }

  const createView = () => {
    let index = 1
    while (views.value.some(v => v.name === t('projectWorkbench.views.numbered', { n: index }))) {
      index += 1
    }
    const id = `v${Date.now().toString(36)}`
    const name = t('projectWorkbench.views.numbered', { n: index })
    const initialCards = getDefaultViewCards('new')
    views.value = [...views.value, { id, name, cards: initialCards }]
    activeViewId.value = id
    writeTabActiveView(tabActiveKey.value, id)

    editing.value = true
    editingViewId.value = id
    draftName.value = name
    draftCards.value = initialCards.map(c => ({ ...c }))
    freshView.value = true
    galleryOpen.value = true
  }

  const cancelEdit = () => {
    if (freshView.value) {
      views.value = views.value.filter(v => v.id !== editingViewId.value)
      activeViewId.value = AI_VIEW_ID
      writeTabActiveView(tabActiveKey.value, AI_VIEW_ID)
    }
    editing.value = false
    freshView.value = false
    galleryOpen.value = false
  }

  const saveEdit = () => {
    const snapshot = views.value.map(v => ({ ...v, cards: v.cards.map(c => ({ ...c })) }))
    const target = views.value.find(v => v.id === editingViewId.value)
    if (!target) {
      editing.value = false
      galleryOpen.value = false
      return
    }
    const wasFresh = freshView.value
    const nextName = draftName.value.trim() || target.name
    views.value = views.value.map(v => (
      v.id === target.id
        ? { ...v, name: nextName, cards: draftCards.value.map(c => ({ ...c })) }
        : v
    ))
    void persistSettings()
    editing.value = false
    freshView.value = false
    galleryOpen.value = false

    showToast(
      wasFresh
        ? t('projectWorkbench.toast.viewCreated', { name: nextName })
        : t('projectWorkbench.toast.viewSaved', { name: nextName }),
      () => {
        views.value = wasFresh ? snapshot.filter(v => v.id !== target.id) : snapshot
        void persistSettings()
        if (wasFresh) {
          activeViewId.value = AI_VIEW_ID
          writeTabActiveView(tabActiveKey.value, AI_VIEW_ID)
        }
      },
    )
  }

  const deleteCurrentEditView = () => {
    const snapshot = views.value.map(v => ({ ...v, cards: v.cards.map(c => ({ ...c })) }))
    const removed = views.value.find(v => v.id === editingViewId.value)
    if (!removed) return
    const wasHome = homeViewId.value === removed.id
    views.value = views.value.filter(v => v.id !== removed.id)
    activeViewId.value = views.value[0]?.id || AI_VIEW_ID
    writeTabActiveView(tabActiveKey.value, activeViewId.value)
    if (wasHome) homeViewId.value = ''
    void persistSettings()
    editing.value = false
    galleryOpen.value = false

    showToast(t('projectWorkbench.toast.viewDeleted', { name: removed.name }), () => {
      views.value = snapshot
      activeViewId.value = removed.id
      writeTabActiveView(tabActiveKey.value, removed.id)
      if (wasHome) homeViewId.value = removed.id
      void persistSettings()
    })
  }

  const addCard = (cardKey: string) => {
    const def = WORKBENCH_CARD_DEFINITIONS[cardKey]
    if (!def || draftCards.value.some(c => c.k === cardKey)) return
    draftCards.value = [...draftCards.value, { k: cardKey, z: def.sizes[0] }]
    showToast(t('projectWorkbench.toast.cardAdded', { name: t(def.titleKey) }))
  }

  const removeCard = (cardKey: string) => {
    const idx = draftCards.value.findIndex(c => c.k === cardKey)
    if (idx < 0) return
    const removed = draftCards.value[idx]
    const next = [...draftCards.value]
    next.splice(idx, 1)
    draftCards.value = next
    const def = WORKBENCH_CARD_DEFINITIONS[cardKey]
    showToast(
      t('projectWorkbench.toast.cardRemoved', { name: def ? t(def.titleKey) : cardKey }),
      () => {
        const restored = [...draftCards.value]
        restored.splice(idx, 0, removed)
        draftCards.value = restored
      },
    )
  }

  const resizeCard = (cardKey: string, size: WorkbenchCardSize) => {
    draftCards.value = draftCards.value.map(item => (
      item.k === cardKey ? { ...item, z: size } : item
    ))
  }

  const moveCardByOffset = (cardKey: string, delta: number) => {
    const i = draftCards.value.findIndex(c => c.k === cardKey)
    const j = i + delta
    if (i < 0 || j < 0 || j >= draftCards.value.length) return
    const next = [...draftCards.value]
    const [moved] = next.splice(i, 1)
    next.splice(j, 0, moved)
    draftCards.value = next
  }

  const reorderCard = (fromKey: string, toKey: string, insertAfter: boolean) => {
    if (fromKey === toKey) return
    const next = [...draftCards.value]
    const fromIdx = next.findIndex(c => c.k === fromKey)
    if (fromIdx < 0) return
    const [moved] = next.splice(fromIdx, 1)
    const toIdx = next.findIndex(c => c.k === toKey)
    if (toIdx < 0) return
    next.splice(insertAfter ? toIdx + 1 : toIdx, 0, moved)
    draftCards.value = next
  }

  onUnmounted(() => {
    if (toastTimer) clearTimeout(toastTimer)
  })

  return {
    views,
    activeViewId,
    homeViewId,
    aiSideCollapsed,
    loadingSettings,
    currentView,
    isAiView,
    editing,
    editingViewId,
    draftName,
    draftCards,
    freshView,
    galleryOpen,
    packedLayout,
    toast,
    showToast,
    dismissToast,
    triggerUndo,
    selectView,
    setHomeView,
    toggleAiSide,
    startEdit,
    createView,
    cancelEdit,
    saveEdit,
    deleteCurrentEditView,
    addCard,
    removeCard,
    resizeCard,
    moveCardByOffset,
    reorderCard,
  }
}
