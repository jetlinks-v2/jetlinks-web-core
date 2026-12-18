import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  defaultFetchCapabilityVersions,
  defaultFetchResources,
  defaultFetchTagClassifiers,
  pickLatestCapabilityVersion
} from './defaultMarketplaceClient'
import { buildSidebarSections, normalizeTagClassifiersResponse, type SidebarSection, type TagChipItem } from './sidebar'
import type {
  CapabilityVersionOption,
  FetchCapabilityVersions,
  MarketplaceResourceFetcher,
  MarketplaceResourcePickerLabels,
  ResourceTypeOption,
  SelectionMode,
  TagClassifiersFetcher
} from './types'

export interface MarketplacePickerProps {
  /** 资源类型 Tab */
  typeOptions: ResourceTypeOption[]
  /** 是否展示顶部类型 Tab（单类型时可设 false 并配合 defaultType） */
  showTypeTabs?: boolean
  /** showTypeTabs 为 false 时使用的固定类型 */
  defaultType?: string
  /**
   * 不传则默认使用 MarketplaceClientController：
   * {@code GET /marketplace/tag-classifiers?type=}
   */
  fetchTagClassifiers?: TagClassifiersFetcher
  /**
   * 不传则默认使用 MarketplaceClientController：
   * {@code POST /marketplace/capabilities/_search}（NDJSON 流）
   */
  fetchResources?: MarketplaceResourceFetcher
  labels?: MarketplaceResourcePickerLabels
  /** 打开时预填的搜索关键字 */
  defaultKeyword?: string
  selectionMode?: SelectionMode
  modelValue?: string | string[] | null
  pageSize?: number
  pageSizeOptions?: string[]
  showPagination?: boolean
  /** 卡片内状态文案（可选，走 i18n 时由业务传入） */
  enabledLabel?: string
  disabledLabel?: string
  /** 选中卡片后在卡片下方展示版本选择（仅 selectionMode=single） */
  enableVersionSelect?: boolean
  /** 与 enableVersionSelect 配合：当前选中的版本号 */
  version?: string | null
  /** 不传则 GET /marketplace/capabilities/{id}/versions */
  fetchVersions?: FetchCapabilityVersions
  /**
   * 固定整体高度（如弹层内 `100%` 配合外层 height），内部列表区域可滚动并触发加载更多。
   * 不设则按内容撑开，列表区使用 max-height 限制并仍可滚动加载。
   */
  panelHeight?: string
}

export type MarketplacePickerEvents = {
  'update:modelValue': [v: string | string[] | null | undefined]
  'update:version': [v: string | undefined]
  change: [record: any]
  'card-click': [record: any]
}

/** 维护资源、分类及版本查询，各自隔离过期响应。 */
export function useMarketplacePicker(
  props: Readonly<
    MarketplacePickerProps &
      Required<
        Pick<
          MarketplacePickerProps,
          | 'showTypeTabs'
          | 'defaultType'
          | 'selectionMode'
          | 'defaultKeyword'
          | 'pageSize'
          | 'showPagination'
          | 'enableVersionSelect'
        >
      >
  >,
  emit: import('vue').SetupContext<MarketplacePickerEvents>['emit']
) {
  const { t: $t } = useI18n()

  const defaultLabels = computed<Required<MarketplaceResourcePickerLabels>>(() => ({
    all: $t('components.MarketplaceResourcePicker.all'),
    tags: $t('components.MarketplaceResourcePicker.tags'),
    selectedTags: $t('components.MarketplaceResourcePicker.selectedTags'),
    clearSelected: $t('components.MarketplaceResourcePicker.clearSelected'),
    searchPlaceholder: $t('components.MarketplaceResourcePicker.searchPlaceholder'),
    empty: $t('components.MarketplaceResourcePicker.empty'),
    noMore: $t('components.MarketplaceResourcePicker.noMore'),
    noResourceTypes: $t('components.MarketplaceResourcePicker.noResourceTypes'),
    version: $t('components.MarketplaceResourcePicker.version'),
    versionPlaceholder: $t('components.MarketplaceResourcePicker.versionPlaceholder'),
    viewReleaseNotes: $t('components.MarketplaceResourcePicker.viewReleaseNotes'),
    releaseNotesTitle: $t('components.MarketplaceResourcePicker.releaseNotesTitle'),
    viewDocument: $t('components.MarketplaceResourcePicker.viewDocument'),
    resourceDocumentTitle: $t('components.MarketplaceResourcePicker.resourceDocumentTitle'),
    versionSummary: $t('components.MarketplaceResourcePicker.versionSummary')
  }))

  const mergedLabels = computed(() => ({ ...defaultLabels.value, ...props.labels }))

  const activeType = ref('')
  const selectedTagIds = ref<string[]>([])
  const keyword = ref(typeof props.defaultKeyword === 'string' ? props.defaultKeyword.trim() : '')
  /** 分页模式：与 CorePagination 同步，从 1 开始 */
  const pageIndex = ref(1)
  /** 滚动加载：请求下一页时使用的 0-based 页码 */
  const pageIndexScroll = ref(0)
  const pageSize = ref(props.pageSize)
  const total = ref(0)
  const totalKnown = ref(false)
  const records = ref<any[]>([])
  const listLoading = ref(false)
  const loadingMore = ref(false)
  const hasMore = ref(true)
  const tagsLoading = ref(false)
  const sidebarSections = ref<SidebarSection[]>([])
  const expandedClassifierIds = ref<string[]>([])

  const versionOptions = ref<CapabilityVersionOption[]>([])
  const versionsLoading = ref(false)
  let listLoadSeq = 0
  let tagLoadSeq = 0
  let versionLoadSeq = 0

  const selectedVersion = computed({
    get: () => (props.version == null || props.version === '' ? undefined : String(props.version)),
    set: (v: string | undefined) => emit('update:version', v)
  })

  function resolveFetchTagClassifiers(): TagClassifiersFetcher {
    return props.fetchTagClassifiers ?? defaultFetchTagClassifiers
  }

  function resolveFetchResources(): MarketplaceResourceFetcher {
    return props.fetchResources ?? defaultFetchResources
  }

  function buildResourceQuery(pageIndexValue: number) {
    return {
      type: activeType.value,
      pageIndex: pageIndexValue,
      pageSize: pageSize.value,
      keyword: keyword.value?.trim() ?? '',
      selectedTagIds: [...selectedTagIds.value]
    }
  }

  async function loadTagSidebar() {
    const ty = activeType.value
    const seq = ++tagLoadSeq
    if (!ty) {
      sidebarSections.value = []
      expandedClassifierIds.value = []
      tagsLoading.value = false
      return
    }
    tagsLoading.value = true
    try {
      const res: any = await resolveFetchTagClassifiers()(ty)
      if (seq !== tagLoadSeq || activeType.value !== ty) return
      const roots = normalizeTagClassifiersResponse(res)
      const sections = buildSidebarSections(roots)
      sidebarSections.value = sections
      expandedClassifierIds.value = defaultExpandedSections(sections)
    } finally {
      if (seq === tagLoadSeq) {
        tagsLoading.value = false
      }
    }
  }

  /** 底部分页：接口不返回 total，用本页条数推断（满页则假定可能还有下一页） */
  async function fetchPage() {
    if (!activeType.value) {
      records.value = []
      total.value = 0
      return
    }

    const seq = ++listLoadSeq
    loadingMore.value = false
    listLoading.value = true

    try {
      const { list } = await resolveFetchResources()(buildResourceQuery(pageIndex.value - 1))
      if (seq !== listLoadSeq) return

      records.value = list
      const pi = pageIndex.value
      totalKnown.value = list.length > 0 && list.length < pageSize.value
      if (list.length < pageSize.value) {
        // 探测到空的下一页时保留返回上一页的入口，不显示推断值。
        total.value = (pi - 1) * pageSize.value + (pi > 1 ? Math.max(1, list.length) : list.length)
      } else {
        total.value = pi * pageSize.value + 1
      }
    } catch {
      if (seq !== listLoadSeq) return
      records.value = []
      total.value = 0
    } finally {
      if (seq === listLoadSeq) {
        listLoading.value = false
      }
    }
  }

  /** 滚动加载：reset=true 重新拉第一页；分页模式请用 fetchPage */
  async function fetchList(reset = true) {
    if (!activeType.value) {
      pageIndexScroll.value = 0
      records.value = []
      hasMore.value = false
      listLoading.value = false
      loadingMore.value = false
      return
    }
    if (props.showPagination) {
      await fetchPage()
      return
    }

    if (reset) {
      pageIndexScroll.value = 0
      records.value = []
      hasMore.value = true
      loadingMore.value = false
    } else if (!hasMore.value || loadingMore.value || listLoading.value) {
      return
    }

    const seq = ++listLoadSeq
    const pi = pageIndexScroll.value
    const initial = reset || records.value.length === 0
    if (initial) listLoading.value = true
    else loadingMore.value = true

    try {
      const { list } = await resolveFetchResources()(buildResourceQuery(pi))
      if (seq !== listLoadSeq) return

      if (reset) {
        records.value = list
      } else {
        records.value = [...records.value, ...list]
      }
      pageIndexScroll.value = pi + 1
      // 本页无数据，或条数不足一页 → 已是最后一页；满页则可能还有下一页（再请求为空则结束）
      hasMore.value = list.length > 0 && list.length >= pageSize.value
    } catch {
      if (seq !== listLoadSeq) return
      if (reset) {
        records.value = []
      }
      hasMore.value = false
    } finally {
      if (seq === listLoadSeq) {
        listLoading.value = false
        loadingMore.value = false
      }
    }
  }

  async function loadMore() {
    if (props.showPagination) return
    await fetchList(false)
  }

  let scrollGate = false
  function onListScroll(e: Event) {
    if (props.showPagination) return
    const el = e.target as HTMLElement
    const threshold = 72
    if (el.scrollHeight - el.scrollTop - el.clientHeight > threshold) return
    if (scrollGate || listLoading.value || loadingMore.value || !hasMore.value) return
    scrollGate = true
    loadMore().finally(() => {
      requestAnimationFrame(() => {
        scrollGate = false
      })
    })
  }

  function isTagSelected(id: string) {
    return selectedTagIds.value.includes(id)
  }

  const selectedTagSet = computed(() => new Set(selectedTagIds.value))
  const sectionParentMap = computed(() => {
    const map = new Map<string, string | undefined>()
    for (const section of sidebarSections.value) {
      map.set(section.id, section.parentId)
    }
    return map
  })
  const tagMap = computed(() => {
    const map = new Map<string, TagChipItem>()
    for (const section of sidebarSections.value) {
      for (const tag of section.tags) {
        if (!map.has(tag.id)) map.set(tag.id, tag)
      }
    }
    return map
  })
  const tagOwnerMap = computed(() => {
    const map = new Map<string, string>()
    for (const section of sidebarSections.value) {
      for (const tag of section.tags) {
        if (!map.has(tag.id)) map.set(tag.id, section.id)
      }
    }
    return map
  })
  const selectedTagItems = computed(() =>
    selectedTagIds.value.map((id) => tagMap.value.get(id)).filter((item): item is TagChipItem => !!item)
  )

  function defaultExpandedSections(sections: SidebarSection[]) {
    return sections.filter((section) => section.depth === 0).map((section) => section.id)
  }

  function isClassifierExpanded(id: string) {
    return expandedClassifierIds.value.includes(id)
  }

  function toggleClassifier(id: string) {
    const next = [...expandedClassifierIds.value]
    const index = next.indexOf(id)
    if (index >= 0) next.splice(index, 1)
    else next.push(id)
    expandedClassifierIds.value = next
  }

  function ensureClassifierExpanded(id: string) {
    const next = new Set(expandedClassifierIds.value)
    let current: string | undefined = id
    while (current) {
      next.add(current)
      current = sectionParentMap.value.get(current)
    }
    expandedClassifierIds.value = [...next]
  }

  function isSectionVisible(section: SidebarSection) {
    let parentId = section.parentId
    while (parentId) {
      if (!expandedClassifierIds.value.includes(parentId)) return false
      parentId = sectionParentMap.value.get(parentId)
    }
    return true
  }

  function sectionSelectedCount(section: SidebarSection) {
    let count = 0
    for (const tag of section.tags) {
      if (selectedTagSet.value.has(tag.id)) count += 1
    }
    return count
  }

  function toggleTag(id: string) {
    const next = [...selectedTagIds.value]
    const i = next.indexOf(id)
    if (i >= 0) next.splice(i, 1)
    else {
      next.push(id)
      const owner = tagOwnerMap.value.get(id)
      if (owner) ensureClassifierExpanded(owner)
    }
    selectedTagIds.value = next
    pageIndex.value = 1
    if (props.showPagination) fetchPage()
    else fetchList(true)
  }

  function clearTagFilter() {
    selectedTagIds.value = []
    pageIndex.value = 1
    if (props.showPagination) fetchPage()
    else fetchList(true)
  }

  function onSearch() {
    pageIndex.value = 1
    if (props.showPagination) fetchPage()
    else fetchList(true)
  }

  function selectedIdsNormalized(): string[] {
    if (props.selectionMode === 'single' && props.modelValue != null && props.modelValue !== '') {
      return [String(props.modelValue)]
    }
    if (props.selectionMode === 'multiple' && Array.isArray(props.modelValue)) {
      return [...props.modelValue]
    }
    return []
  }

  function isRecordSelected(row: any): boolean {
    const id = row?.id
    if (id == null) return false
    return selectedIdsNormalized().includes(String(id))
  }

  function showVersionRow(row: any) {
    return props.enableVersionSelect && props.selectionMode === 'single' && isRecordSelected(row)
  }

  function emitVersion(v: string | undefined) {
    emit('update:version', v)
  }

  async function loadVersionsForCapability(capabilityId: string) {
    const seq = ++versionLoadSeq
    versionsLoading.value = true
    try {
      const fetcher = props.fetchVersions ?? defaultFetchCapabilityVersions
      const opts = await fetcher(capabilityId)
      if (seq !== versionLoadSeq) return
      versionOptions.value = Array.isArray(opts) ? opts : []
      const values = versionOptions.value.map((o) => o.value)
      const latest = pickLatestCapabilityVersion(values)
      emit('update:version', latest)
    } catch {
      if (seq !== versionLoadSeq) return
      versionOptions.value = []
      emit('update:version', undefined)
    } finally {
      if (seq === versionLoadSeq) versionsLoading.value = false
    }
  }

  function onCardClick(record: any) {
    if (props.selectionMode === 'none') {
      emit('card-click', record)
      return
    }
    const id = record?.id
    if (id == null) return
    if (props.selectionMode === 'single') {
      emit('update:modelValue', id)
      emit('change', record)
      return
    }
    const cur = new Set(selectedIdsNormalized())
    if (cur.has(String(id))) cur.delete(String(id))
    else cur.add(String(id))
    emit('update:modelValue', [...cur])
    emit('change', record)
  }

  watch(
    () => [props.typeOptions, props.showTypeTabs, props.defaultType] as const,
    () => {
      if (!props.showTypeTabs && props.defaultType) {
        activeType.value = props.defaultType
        return
      }
      const tabs = props.typeOptions
      if (!tabs?.length) {
        activeType.value = ''
        return
      }
      if (!tabs.some((x) => x.value === activeType.value)) {
        activeType.value = tabs[0].value
      }
    },
    { immediate: true, deep: true }
  )

  watch(
    () => props.defaultKeyword,
    (value) => {
      const next = typeof value === 'string' ? value.trim() : ''
      if (keyword.value === next) return
      keyword.value = next
      pageIndex.value = 1
      if (activeType.value) {
        if (props.showPagination) fetchPage()
        else fetchList(true)
      }
    },
    { immediate: true }
  )

  watch(
    activeType,
    async (ty, oldTy) => {
      if (!ty) {
        listLoadSeq += 1
        tagLoadSeq += 1
        versionLoadSeq += 1
        pageIndexScroll.value = 0
        sidebarSections.value = []
        expandedClassifierIds.value = []
        records.value = []
        total.value = 0
        hasMore.value = false
        versionOptions.value = []
        tagsLoading.value = false
        listLoading.value = false
        loadingMore.value = false
        versionsLoading.value = false
        return
      }
      if (oldTy !== undefined && oldTy !== '' && ty !== oldTy) {
        selectedTagIds.value = []
        keyword.value = ''
        pageIndex.value = 1
      }
      await loadTagSidebar()
      if (ty !== activeType.value) return
      if (props.showPagination) await fetchPage()
      else await fetchList(true)
    },
    { immediate: true }
  )

  watch(
    () => props.pageSize,
    (v) => {
      if (v != null && v > 0) pageSize.value = v
    }
  )

  watch(
    () => [props.modelValue, props.enableVersionSelect, props.selectionMode] as const,
    async () => {
      if (!props.enableVersionSelect || props.selectionMode !== 'single') {
        versionOptions.value = []
        return
      }
      const id = selectedIdsNormalized()[0]
      if (!id) {
        versionOptions.value = []
        emit('update:version', undefined)
        return
      }
      await loadVersionsForCapability(id)
    },
    { immediate: true }
  )

  onBeforeUnmount(() => {
    listLoadSeq += 1
    tagLoadSeq += 1
    versionLoadSeq += 1
  })
  const exposed = {
    refresh: () => (props.showPagination ? fetchPage() : fetchList(true))
  }

  return {
    mergedLabels,
    activeType,
    selectedTagIds,
    keyword,
    pageIndex,
    pageSize,
    total,
    totalKnown,
    records,
    listLoading,
    loadingMore,
    hasMore,
    tagsLoading,
    sidebarSections,
    versionOptions,
    versionsLoading,
    selectedVersion,
    fetchPage,
    onListScroll,
    isTagSelected,
    selectedTagItems,
    isClassifierExpanded,
    toggleClassifier,
    isSectionVisible,
    sectionSelectedCount,
    toggleTag,
    clearTagFilter,
    onSearch,
    isRecordSelected,
    showVersionRow,
    emitVersion,
    onCardClick,
    exposed
  }
}
