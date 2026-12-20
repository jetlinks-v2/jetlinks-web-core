import { computed, shallowRef, watch } from 'vue'
import { cloneDeep, isEqual } from 'lodash-es'
import { applyGridLayout, getGridSettings, normalizeGridItem, toGridLayout, toStoredLayout } from '../utils/layout'
import { readDashboardLayout } from '../utils/layoutStorage'
import { applyWidgetDraft } from '../utils/config'
import { createDashboardId } from '../utils/id'
import type {
  DashboardCatalog, DashboardCanvasConfig, DashboardLayoutItem, DashboardValue, DashboardWidget,
} from '../types'

interface DashboardStateOptions {
  value: () => DashboardValue
  catalog: () => DashboardCatalog
  editable: () => boolean
  onChange: (value: DashboardValue) => void
  layoutEditable: () => boolean
  storageKey?: () => string | undefined
  legacyStorageKeys?: () => readonly string[] | undefined
  appendMissingLayoutIds?: () => readonly string[] | undefined
}

/** One state per canvas. Neither input configuration nor catalog defaults are mutated. */
export function useDashboardState(options: DashboardStateOptions) {
  function restoreLayout(input: DashboardValue): DashboardValue {
    const next = cloneDeep(input)
    const key = options.storageKey?.()
    if (!options.layoutEditable() || !key) return next
    try {
      if (typeof localStorage === 'undefined') return next
      const saved = readDashboardLayout(localStorage, key, options.legacyStorageKeys?.())
      if (saved) {
        const activeIds = new Set(next.components.map(c => c.id))
        const savedIds = new Set(saved.map(item => item.i))
        const missing = next.components.filter(widget => !savedIds.has(widget.id))
        const appendable = new Set(options.appendMissingLayoutIds?.())
        if (saved.some(item => !activeIds.has(item.i)) || missing.some(widget => !appendable.has(widget.id))) {
          localStorage.removeItem(key)
        } else {
          const columns = getGridSettings(next.canvas).columns
          next.components = applyGridLayout(next.components, saved, columns)
          if (missing.length) {
            // Stable additions must not collide with, or replace, the user's saved coordinates.
            let bottom = toGridLayout(next.components.filter(widget => savedIds.has(widget.id)), columns)
              .reduce((y, item) => Math.max(y, item.y + item.h), 0)
            next.components = next.components.map(widget => {
              if (savedIds.has(widget.id) || widget.visible === false) return widget
              const gridItem = normalizeGridItem({ ...widget.componentProps.gridItem, y: bottom }, columns)
              bottom += gridItem.h
              return { ...widget, componentProps: { ...widget.componentProps, gridItem } }
            })
          }
        }
      }
    } catch { /* 存储不可用时沿用调用方默认布局。 */ }
    return next
  }
  const value = shallowRef(restoreLayout(options.value()))
  const gridSettings = computed(() => getGridSettings(value.value.canvas))

  watch(options.value, next => {
    const nextValue = restoreLayout(next)
    if (!isEqual(nextValue, value.value)) value.value = nextValue
  }, { deep: true })

  function commit(next: DashboardValue) {
    if ((!options.editable() && !options.layoutEditable()) || isEqual(next, value.value)) return
    value.value = cloneDeep(next)
    if (options.editable()) options.onChange(cloneDeep(next))
  }

  function addWidget(type: string, position?: { x: number; y: number }, settledLayout?: DashboardLayoutItem[]) {
    const definition = options.catalog().components[type]
    if (!options.editable() || !definition || definition.addable === false) return
    const defaults = cloneDeep(definition.defaultConfig)
    const components = settledLayout
      ? applyGridLayout(value.value.components, settledLayout, gridSettings.value.columns)
      : value.value.components
    const layout = toGridLayout(components, gridSettings.value.columns)
    const bottom = Math.max(0, ...layout.map(item => item.y + item.h))
    const id = `${type}_${createDashboardId()}`
    const gridItem = normalizeGridItem({
      ...defaults.componentProps.gridItem,
      ...definition.defaultGridItem,
      x: position?.x ?? 0,
      y: position?.y ?? bottom,
    }, gridSettings.value.columns)
    const widget: DashboardWidget = {
      ...defaults, id, type,
      componentProps: { ...defaults.componentProps, gridItem },
    }
    commit({ ...value.value, components: [...components, widget] })
    return id
  }

  function removeWidget(id: string) {
    if (value.value.components.find(widget => widget.id === id)?.isLocked) return
    commit({ ...value.value, components: value.value.components.filter(widget => widget.id !== id) })
  }

  function updateWidget(initial: DashboardWidget, draft: DashboardWidget) {
    commit({
      ...value.value,
      components: value.value.components.map(widget => widget.id === initial.id && !widget.isLocked
        ? applyWidgetDraft(widget, initial, draft) : widget),
    })
  }

  function updateLayout(layout: DashboardLayoutItem[]) {
    if (!options.layoutEditable()) return
    const next = { ...value.value, components: applyGridLayout(value.value.components, layout, gridSettings.value.columns) }
    commit(next)
    const key = options.storageKey?.()
    if (key && typeof localStorage !== 'undefined') {
      // 隐藏组件仍属于画布；保留其网格项，避免下次恢复布局时把用户的调整判为缺项。
      const hidden = next.components.filter(widget => widget.visible === false).map(widget => ({
        ...normalizeGridItem(widget.componentProps.gridItem, gridSettings.value.columns), i: widget.id,
      }))
      try { localStorage.setItem(key, JSON.stringify(toStoredLayout([...layout, ...hidden]))) } catch { /* Storage may be unavailable or full. */ }
    }
  }

  function updateCanvas(canvas: DashboardCanvasConfig) {
    commit({ ...value.value, canvas: cloneDeep(canvas) })
  }

  return { value, gridSettings, addWidget, removeWidget, updateWidget, updateLayout, updateCanvas }
}
