import { computed, nextTick, ref, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { useMenuAppStore } from '@jetlinks-web-core/store/menuApp'
import {
  normalizeMenuAppPath,
  type MenuAppCustomTag,
  type MenuAppItem,
} from '@jetlinks-web-core/utils/menuApp'

interface UseAppLaunchpadOptions {
  newTagInputRef: Ref<HTMLInputElement | undefined>
  renameInputRef: Ref<HTMLInputElement | undefined>
  onClose: () => void
}

export function useAppLaunchpad({
  newTagInputRef,
  renameInputRef,
  onClose,
}: UseAppLaunchpadOptions) {
  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()
  const menuAppStore = useMenuAppStore()
  const { apps, categories, activeApp, favorites, customTags } = storeToRefs(menuAppStore)

  const keyword = ref('')
  const activeTag = ref<string>(favorites.value.length ? 'fav' : 'all')
  const creatingTag = ref(false)
  const newTagName = ref('')
  const renamingTagId = ref('')
  const renameValue = ref('')
  const pickingTagId = ref('')
  const tagError = ref('')
  const undoDeletedTag = ref<{ id: string; name: string; snapshot: MenuAppCustomTag[] } | null>(null)

  const isWorkbench = computed(() => normalizeMenuAppPath(route.path) === '/workbench')
  const favCount = computed(() => apps.value.filter(app => favorites.value.includes(app.code)).length)

  const selectedCustomTag = computed(() => (
    activeTag.value.startsWith('my:')
      ? customTags.value.find(tag => `my:${tag.id}` === activeTag.value) || null
      : null
  ))

  const isPicking = computed(() => (
    !!selectedCustomTag.value && pickingTagId.value === selectedCustomTag.value.id
  ))

  const displayedApps = computed(() => (
    isPicking.value
      ? menuAppStore.filterApps('all', keyword.value)
      : menuAppStore.filterApps(activeTag.value, keyword.value)
  ))

  const countValidApps = (codes: string[]) => (
    codes.filter(code => apps.value.some(app => app.code === code)).length
  )

  const isAppInSelectedTag = (code: string) => (
    !!selectedCustomTag.value?.appCodes.includes(code)
  )

  const buildAppTooltip = (app: MenuAppItem) => {
    const tags = menuAppStore.getAppTagLabels(app)
    const lines = [app.describe ? `${app.name}：${app.describe}` : app.name]
    if (tags.length) lines.push(`${t('projectHeader.appLauncher.tagsLabel')}：${tags.join('、')}`)
    return lines.join('\n')
  }

  const emptyMessage = computed(() => {
    if (keyword.value.trim()) return t('projectHeader.appLauncher.emptySearch', { keyword: keyword.value.trim() })
    if (activeTag.value === 'fav') return t('projectHeader.appLauncher.emptyFavorites')
    return t('projectHeader.appLauncher.emptyCategory')
  })

  const emptySubMessage = computed(() => {
    if (keyword.value.trim()) return ''
    if (activeTag.value === 'fav') return t('projectHeader.appLauncher.emptyFavoritesHint')
    if (selectedCustomTag.value) return t('projectHeader.appLauncher.emptyCustomTagHint')
    return ''
  })

  const resetTagEdit = () => {
    creatingTag.value = false
    newTagName.value = ''
    renamingTagId.value = ''
    renameValue.value = ''
    pickingTagId.value = ''
    tagError.value = ''
    undoDeletedTag.value = null
  }

  const selectTag = (key: string) => {
    activeTag.value = key
    resetTagEdit()
  }

  const startCreateTag = () => {
    resetTagEdit()
    creatingTag.value = true
    void nextTick(() => newTagInputRef.value?.focus())
  }

  const cancelNewTag = () => {
    creatingTag.value = false
    newTagName.value = ''
    tagError.value = ''
  }

  const submitNewTag = () => {
    const trimmed = newTagName.value.trim()
    if (!trimmed) {
      cancelNewTag()
      return
    }
    const checked = menuAppStore.validateTagName(trimmed)
    if (checked.error) {
      tagError.value = checked.error
      void nextTick(() => newTagInputRef.value?.focus())
      return
    }
    const created = menuAppStore.createCustomTag(trimmed)
    if (created) {
      cancelNewTag()
      activeTag.value = `my:${created.id}`
      pickingTagId.value = created.id
    }
  }

  const handleNewTagBlur = () => {
    if (!creatingTag.value) return
    if (newTagName.value.trim()) submitNewTag()
    else cancelNewTag()
  }

  const startRenameTag = (tag: MenuAppCustomTag) => {
    renamingTagId.value = tag.id
    renameValue.value = tag.name
    tagError.value = ''
    void nextTick(() => {
      renameInputRef.value?.focus()
      renameInputRef.value?.select()
    })
  }

  const cancelRenameTag = () => {
    renamingTagId.value = ''
    renameValue.value = ''
    tagError.value = ''
  }

  const submitRenameTag = () => {
    if (!selectedCustomTag.value) return
    const checked = menuAppStore.validateTagName(renameValue.value, selectedCustomTag.value.id)
    if (checked.error) {
      tagError.value = checked.error
      void nextTick(() => renameInputRef.value?.focus())
      return
    }
    menuAppStore.renameCustomTag(selectedCustomTag.value.id, renameValue.value)
    cancelRenameTag()
  }

  const handleDeleteTag = (tag: MenuAppCustomTag) => {
    const snapshot = menuAppStore.deleteCustomTag(tag.id)
    activeTag.value = 'all'
    pickingTagId.value = ''
    renamingTagId.value = ''
    undoDeletedTag.value = { id: tag.id, name: tag.name, snapshot }
  }

  const handleUndoDeleteTag = () => {
    if (!undoDeletedTag.value) return
    const { id, snapshot } = undoDeletedTag.value
    menuAppStore.restoreCustomTags(snapshot)
    activeTag.value = `my:${id}`
    undoDeletedTag.value = null
  }

  const handleTileClick = async (app: MenuAppItem) => {
    if (isPicking.value && selectedCustomTag.value) {
      menuAppStore.toggleAppInCustomTag(selectedCustomTag.value.id, app.code)
      return
    }
    onClose()
    await menuAppStore.enterApp(app.code)
  }

  const openFirstVisibleApp = () => {
    if (isPicking.value || !displayedApps.value.length) return
    void handleTileClick(displayedApps.value[0])
  }

  const goWorkbench = () => {
    onClose()
    if (!isWorkbench.value) void router.push('/workbench').catch(() => undefined)
  }

  return {
    apps,
    categories,
    activeApp,
    customTags,
    keyword,
    activeTag,
    creatingTag,
    newTagName,
    renamingTagId,
    renameValue,
    pickingTagId,
    tagError,
    undoDeletedTag,
    isWorkbench,
    favCount,
    selectedCustomTag,
    isPicking,
    displayedApps,
    emptyMessage,
    emptySubMessage,
    menuAppStore,
    countValidApps,
    isAppInSelectedTag,
    buildAppTooltip,
    selectTag,
    startCreateTag,
    cancelNewTag,
    submitNewTag,
    handleNewTagBlur,
    startRenameTag,
    cancelRenameTag,
    submitRenameTag,
    handleDeleteTag,
    handleUndoDeleteTag,
    handleTileClick,
    openFirstVisibleApp,
    goWorkbench,
  }
}
