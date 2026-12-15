import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  getWorkbenchSettings_api,
  saveWorkbenchSettings_api,
} from '@jetlinks-web-core/api/account/workbench'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { getProjectCodeFromLocation } from '@jetlinks-web-core/utils/project-runtime'
import { DEFAULT_QUICK_LINK_IDS, WORKBENCH_HIDEABLE_BLOCKS } from '../constants'
import {
  createDefaultPreferences,
  parseWorkbenchPreferences,
  serializeWorkbenchPreferences,
} from '../services/workbenchHelpers'
import type {
  WorkbenchHideableBlockKey,
  WorkbenchPersistedPreferences,
  WorkbenchSetupStepKey,
  WorkbenchToastState,
} from '../types'

export function useWorkbenchPreferences() {
  const { t } = useI18n()
  const userStore = useUserStore()

  const preferences = ref<WorkbenchPersistedPreferences>(createDefaultPreferences())
  const loadingPreferences = ref(false)
  const toast = ref<WorkbenchToastState | null>(null)
  let toastTimer: ReturnType<typeof setTimeout> | undefined
  let loadSeq = 0

  const settingKey = computed(() => {
    const projectCode = getProjectCodeFromLocation()
    return projectCode ? `home_${projectCode}` : 'home'
  })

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

  const persistPreferences = async () => {
    try {
      await saveWorkbenchSettings_api(
        settingKey.value,
        serializeWorkbenchPreferences(preferences.value),
      )
    } catch (error) {
      console.warn('[Workbench] Failed to save workbench preferences:', error)
    }
  }

  const loadPreferences = async () => {
    const seq = ++loadSeq
    loadingPreferences.value = true
    preferences.value = createDefaultPreferences()

    try {
      const resp = await getWorkbenchSettings_api(settingKey.value)
      if (seq !== loadSeq) return
      preferences.value = parseWorkbenchPreferences(resp?.result?.content ?? resp?.result)
    } catch {
      if (seq !== loadSeq) return
    } finally {
      if (seq === loadSeq) loadingPreferences.value = false
    }
  }

  watch(
    [settingKey, () => userStore.userInfo?.id],
    () => {
      void loadPreferences()
    },
    { immediate: true },
  )

  const isBlockVisible = (key: WorkbenchHideableBlockKey): boolean => (
    !preferences.value.hiddenBlocks[key]
  )

  const hiddenCount = computed(() => (
    WORKBENCH_HIDEABLE_BLOCKS.filter(block => Boolean(preferences.value.hiddenBlocks[block.key])).length
  ))

  const blockLabel = (key: WorkbenchHideableBlockKey): string => {
    const found = WORKBENCH_HIDEABLE_BLOCKS.find(item => item.key === key)
    return found ? t(found.labelKey) : key
  }

  const hideBlock = (key: WorkbenchHideableBlockKey) => {
    const prev = { ...preferences.value.hiddenBlocks }
    preferences.value = {
      ...preferences.value,
      hiddenBlocks: { ...prev, [key]: true },
    }
    void persistPreferences()
    showToast(
      t('projectWorkbench.toast.blockHidden', { name: blockLabel(key) }),
      () => {
        preferences.value = {
          ...preferences.value,
          hiddenBlocks: prev,
        }
        void persistPreferences()
      },
    )
  }

  const setBlockVisible = (key: WorkbenchHideableBlockKey, visible: boolean) => {
    const next = { ...preferences.value.hiddenBlocks }
    if (visible) delete next[key]
    else next[key] = true
    preferences.value = {
      ...preferences.value,
      hiddenBlocks: next,
    }
    void persistPreferences()
  }

  const activeQuickLinkIds = computed<string[]>(() => (
    preferences.value.quickLinkIds ?? [...DEFAULT_QUICK_LINK_IDS]
  ))

  const removeQuickLink = (id: string) => {
    const nextIds = activeQuickLinkIds.value.filter(item => item !== id)
    preferences.value = {
      ...preferences.value,
      quickLinkIds: nextIds,
    }
    void persistPreferences()
  }

  const addQuickLink = (id: string) => {
    if (activeQuickLinkIds.value.includes(id)) return
    preferences.value = {
      ...preferences.value,
      quickLinkIds: [...activeQuickLinkIds.value, id],
    }
    void persistPreferences()
  }

  const setStepCompleted = (
    key: WorkbenchSetupStepKey,
    completed: boolean,
    stepTitle?: string,
  ) => {
    const prev = { ...preferences.value.completedSteps }
    preferences.value = {
      ...preferences.value,
      completedSteps: { ...prev, [key]: completed },
    }
    void persistPreferences()

    if (completed && stepTitle) {
      showToast(
        t('projectWorkbench.toast.stepDone', { name: stepTitle }),
        () => {
          preferences.value = {
            ...preferences.value,
            completedSteps: prev,
          }
          void persistPreferences()
        },
      )
    }
  }

  onUnmounted(() => {
    if (toastTimer) clearTimeout(toastTimer)
  })

  return {
    preferences,
    loadingPreferences,
    toast,
    hiddenCount,
    activeQuickLinkIds,
    showToast,
    dismissToast,
    triggerUndo,
    isBlockVisible,
    hideBlock,
    setBlockVisible,
    addQuickLink,
    removeQuickLink,
    setStepCompleted,
  }
}
