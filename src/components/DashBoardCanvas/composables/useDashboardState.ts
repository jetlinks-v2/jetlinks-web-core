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
  templates?: () => readonly DashboardWidget[] | undefined
  catalog: () => DashboardCatalog
  editable: () => boolean
  onChange: (value: DashboardValue) => void
  layoutEditable: () => boolean
  storageKey?: () => string | undefined
  legacyStorageKeys?: () => readonly string[] | undefined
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
        if (saved.some(item => !activeIds.has(item.i)) || next.components.some(c => !savedIds.has(c.id))) {
          localStorage.removeItem(key)
        } else {
          next.components = applyGridLayout(next.components, saved, getGridSettings(next.canvas).columns)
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
    const templates = options.templates?.()
    const template = templates?.find(widget => widget.id === type && !widget.isLocked && widget.visible !== false)
    if (templates && !template) return
    const widgetType = template?.type ?? type
    const definition = options.catalog().components[widgetType]
    if (!options.editable() || !definition) return
    const defaults = cloneDeep(template ?? definition.defaultConfig)
    const components = settledLayout
      ? applyGridLayout(value.value.components, settledLayout, gridSettings.value.columns)
      : value.value.components
    const layout = toGridLayout(components, gridSettings.value.columns)
    const bottom = Math.max(0, ...layout.map(item => item.y + item.h))
    const id = template && !components.some(widget => widget.id === template.id) ? template.id : `${type}_${createDashboardId()}`
    const gridItem = normalizeGridItem({
      ...defaults.componentProps.gridItem,
      ...(template ? undefined : definition.defaultGridItem),
      x: position?.x ?? 0,
      y: position?.y ?? bottom,
    }, gridSettings.value.columns)
    const widget: DashboardWidget = {
      ...defaults, id, type: widgetType, ...(template ? { sourceId: template.id } : {}),
      componentProps: { ...defaults.componentProps, gridItem },
    }
    commit({ ...value.value, components: [...components, widget] })
    return id
  }

  function removeWidget(id: string) {
    if (!options.editable() || value.value.components.find(widget => widget.id === id)?.isLocked) return
    commit({ ...value.value, components: value.value.components.filter(widget => widget.id !== id) })
  }

  function updateWidget(initial: DashboardWidget, draft: DashboardWidget) {
    if (!options.editable()) return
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
    if (!options.editable()) return
    commit({ ...value.value, canvas: cloneDeep(canvas) })
  }

  return { value, gridSettings, addWidget, removeWidget, updateWidget, updateLayout, updateCanvas }
}
