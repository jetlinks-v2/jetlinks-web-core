import { computed, onBeforeUnmount, onMounted, ref, type Component } from 'vue'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'

export function useWorkbenchAiDrawer() {
  const askQuery = ref('')
  const drawerOpen = ref(false)
  const pendingPrompt = ref('')
  const askInputEl = ref<HTMLInputElement | null>(null)
  const registryRevision = ref(0)

  const disposeRegistry = moduleRegistry.onChange(() => {
    registryRevision.value += 1
  })

  const aiWorkspaceComponent = computed<Component | undefined>(() => {
    registryRevision.value
    return moduleRegistry.getResourceItem<Component>(
      'jetlinks-ai-ui',
      'components',
      'AiDialogueWorkspace',
    )
  })

  const isAiAvailable = computed(() => Boolean(aiWorkspaceComponent.value))

  const focusAskInput = () => {
    askInputEl.value?.focus()
  }

  const openDrawer = (question = '') => {
    const trimmed = question.trim()
    if (trimmed) {
      pendingPrompt.value = trimmed
    }
    askQuery.value = ''
    drawerOpen.value = true
  }

  const submitAskQuery = () => {
    const trimmed = askQuery.value.trim()
    if (!trimmed) {
      focusAskInput()
      return
    }
    openDrawer(trimmed)
  }

  const closeDrawer = () => {
    drawerOpen.value = false
    setTimeout(() => {
      focusAskInput()
    }, 0)
  }

  const handleGlobalKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && drawerOpen.value) {
      closeDrawer()
      return
    }
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target as HTMLElement | null
    if (
      target
      && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return
    }
    if (askInputEl.value) {
      event.preventDefault()
      focusAskInput()
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', handleGlobalKeydown)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleGlobalKeydown)
    disposeRegistry()
  })

  return {
    askQuery,
    askInputEl,
    drawerOpen,
    pendingPrompt,
    aiWorkspaceComponent,
    isAiAvailable,
    focusAskInput,
    openDrawer,
    submitAskQuery,
    closeDrawer,
  }
}
