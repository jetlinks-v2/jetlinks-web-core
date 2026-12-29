import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import type { ProjectTopbarTab } from './useProjectShellNavigation'

interface PartitionOptions {
  gap?: number
  padding?: number
  moreWidth?: number
}

export interface HeaderContextTabsPartition {
  visibleTabs: ProjectTopbarTab[]
  overflowTabs: ProjectTopbarTab[]
}

/**
 * 纯函数计算顶栏三级页签的可见槽位与溢出集合：
 * - 优先从左到右放入可用宽度；
 * - 若当前激活页签落入溢出区，则替换可见区最右侧非激活页签，始终保证激活项在顶栏可见。
 */
export function partitionHeaderContextTabs(
  tabs: readonly ProjectTopbarTab[],
  activeKey: string,
  widths: ReadonlyMap<string, number>,
  availableWidth: number,
  options?: PartitionOptions,
): HeaderContextTabsPartition {
  if (!tabs.length) {
    return { visibleTabs: [], overflowTabs: [] }
  }

  const gap = options?.gap ?? 2
  const padding = options?.padding ?? 8
  const moreWidth = options?.moreWidth ?? 76

  const getTabWidth = (tab: ProjectTopbarTab) => Math.max(40, Math.ceil(widths.get(tab.key) ?? 88))

  // 容器宽度尚未完成首次测量时全量展示，避免首帧闪烁。
  if (availableWidth <= 0) {
    return { visibleTabs: [...tabs], overflowTabs: [] }
  }

  const totalWidth = padding + tabs.reduce(
    (sum, tab, index) => sum + getTabWidth(tab) + (index > 0 ? gap : 0),
    0,
  )

  if (totalWidth <= availableWidth) {
    return { visibleTabs: [...tabs], overflowTabs: [] }
  }

  const budget = Math.max(0, availableWidth - padding - moreWidth - gap)
  const visible: ProjectTopbarTab[] = []
  const overflow: ProjectTopbarTab[] = []
  let used = 0

  tabs.forEach((tab) => {
    const width = getTabWidth(tab)
    const nextUsed = used + (visible.length > 0 ? gap : 0) + width
    if (visible.length === 0 || nextUsed <= budget) {
      visible.push(tab)
      used = nextUsed
    } else {
      overflow.push(tab)
    }
  })

  // 若激活项在溢出列表中，将其换入可见区尾部并把原可见尾项移回溢出区。
  const activeOverflowIndex = overflow.findIndex(tab => tab.key === activeKey)
  if (activeOverflowIndex >= 0 && visible.length > 0) {
    const [activeTab] = overflow.splice(activeOverflowIndex, 1)
    const activeWidth = getTabWidth(activeTab)

    while (visible.length > 1) {
      const candidateUsed = used + gap + activeWidth
      if (candidateUsed <= budget) break
      const displaced = visible.pop()!
      used -= getTabWidth(displaced) + (visible.length > 0 ? gap : 0)
      overflow.unshift(displaced)
    }

    if (visible.length === 1 && used + gap + activeWidth > budget) {
      const displaced = visible.pop()!
      overflow.unshift(displaced)
    }
    visible.push(activeTab)
  }

  return { visibleTabs: visible, overflowTabs: overflow }
}

/**
 * 监听顶栏左侧可用宽度与隐形测量轨宽度，自适应计算可见页签与溢出「更多」列表。
 */
export function useHeaderContextTabs(
  hostRef: Ref<HTMLElement | undefined>,
  measureRef: Ref<HTMLElement | undefined>,
  tabs: Ref<readonly ProjectTopbarTab[]>,
  activeKey: Ref<string>,
  reserveWidth?: Ref<number>,
  partitionOptions?: PartitionOptions,
) {
  const hostWidth = ref(0)
  const measuredGap = ref(partitionOptions?.gap)
  const tabWidths = ref<Map<string, number>>(new Map())
  let resizeObserver: ResizeObserver | undefined

  const measure = () => {
    const host = hostRef.value
    if (host) {
      hostWidth.value = host.clientWidth ? Math.max(1, Math.floor(host.clientWidth - (reserveWidth?.value ?? 0))) : 0
    }
    const measureEl = measureRef.value
    if (!measureEl) return

    // 超宽屏会放大根字号，使用测量轨的实际 rem 间距。
    if (partitionOptions?.gap !== undefined) {
      const gap = Number.parseFloat(getComputedStyle(measureEl).columnGap)
      measuredGap.value = Number.isFinite(gap) ? gap : partitionOptions.gap
    }
    const nextWidths = new Map<string, number>()
    measureEl.querySelectorAll<HTMLElement>('[data-tab-measure-key]').forEach((el) => {
      const key = el.dataset.tabMeasureKey
      if (!key) return
      const width = Math.ceil(el.getBoundingClientRect().width)
      if (width > 0) nextWidths.set(key, width)
    })
    tabWidths.value = nextWidths
  }

  const scheduleMeasure = () => {
    void nextTick(measure)
  }

  const partition = computed(() => partitionHeaderContextTabs(
    tabs.value,
    activeKey.value,
    tabWidths.value,
    hostWidth.value,
    { ...partitionOptions, gap: measuredGap.value },
  ))

  const visibleTabs = computed(() => partition.value.visibleTabs)
  const overflowTabs = computed(() => partition.value.overflowTabs)
  const hasOverflow = computed(() => overflowTabs.value.length > 0)
  const moreOpen = ref(false)
  watch(hasOverflow, (overflow) => {
    if (!overflow) moreOpen.value = false
  })

  const bindObservers = (host: HTMLElement | undefined, measureEl: HTMLElement | undefined) => {
    resizeObserver?.disconnect()
    resizeObserver = undefined
    if (typeof ResizeObserver !== 'undefined' && (host || measureEl)) {
      resizeObserver = new ResizeObserver(() => measure())
      if (host) resizeObserver.observe(host)
      if (measureEl) resizeObserver.observe(measureEl)
    }
    scheduleMeasure()
  }

  watch(
    [tabs, activeKey, () => reserveWidth?.value ?? 0],
    scheduleMeasure,
    { flush: 'post', deep: true },
  )
  watch(
    [hostRef, measureRef],
    ([host, measureEl]) => bindObservers(host, measureEl),
    { flush: 'post', immediate: true },
  )

  onMounted(() => {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(() => measure())
    }
  })

  onBeforeUnmount(() => {
    resizeObserver?.disconnect()
  })

  return {
    hostWidth,
    visibleTabs,
    overflowTabs,
    hasOverflow,
    moreOpen,
    measure: scheduleMeasure,
  }
}
