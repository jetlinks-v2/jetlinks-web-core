import { isEqual } from 'lodash-es'
import { applyGridLayout, getGridSettings, parseStoredLayout } from './layout'
import type { DashboardCatalog, DashboardStoredLayoutItem, DashboardValue, DashboardWidget } from '../types'

type Fields = Record<string, unknown>
interface CardEdit {
  id: string
  source: string
  type: string
  props: Fields
  fields: Fields
  position?: DashboardStoredLayoutItem
}
export interface PersonalDashboard {
  removed: string[]
  cards: CardEdit[]
  canvas: Fields
}

const canvasFields = ['backgroundColor', 'backgroundImage']
const marginFields = ['marginHorizontal', 'marginVertical']
const safeField = (key: string) => !['__proto__', 'constructor', 'prototype', 'id', 'type', 'sourceId', 'isLocked', 'visible', 'componentProps', 'gridItem'].includes(key)
const record = (v: unknown): v is Fields => v != null && typeof v === 'object' && !Array.isArray(v)

export function parsePersonalDashboard(raw: string | null): PersonalDashboard | undefined {
  try {
    const value = JSON.parse(raw ?? 'null')
    if (record(value) && record(value.canvas) && Array.isArray(value.removed) && value.removed.every(id => typeof id === 'string')
      && Array.isArray(value.cards) && value.cards.every(card => record(card) && typeof card.id === 'string'
        && typeof card.source === 'string' && typeof card.type === 'string' && record(card.props) && record(card.fields)
        && (!card.position || parseStoredLayout([card.position])?.[0]?.i === card.id))) return value as unknown as PersonalDashboard
  } catch { /* 无效或过期的记录回退到当前页面默认配置。 */ }
}

function select(fields: Fields, keys: readonly string[]) {
  return Object.fromEntries(keys.filter(key => safeField(key) && Object.hasOwn(fields, key)).map(key => [key, fields[key]]))
}

function changed(fields: Fields, base: Fields, keys: readonly string[]) {
  return Object.fromEntries(Object.entries(select(fields, keys)).filter(([key, value]) => !isEqual(value, base[key])))
}

function configKeys(catalog: DashboardCatalog, widget: DashboardWidget) {
  const entries = catalog.components[widget.type]?.configs ?? []
  return {
    props: entries.flatMap(entry => [entry.name, ...(entry.inspector?.embeddedKeys ?? [])]),
    fields: ['caption', ...entries.flatMap(entry => entry.inspector?.embeddedRootKeys ?? [])],
  }
}

function gridPosition(widget: DashboardWidget) {
  const { x, y, w, h } = widget.componentProps.gridItem ?? {}
  return parseStoredLayout([{ i: widget.id, x, y, w, h }])?.[0]
}

/** 只保存用户可编辑字段。授权、模板类型、业务范围和尺寸约束始终由当前页面提供。 */
export function savePersonalDashboard(base: DashboardValue, value: DashboardValue, catalog: DashboardCatalog, previous?: PersonalDashboard): PersonalDashboard {
  const templates = new Map(base.components.map(widget => [widget.id, widget]))
  const editable = new Set(base.components.filter(widget => !widget.isLocked && widget.visible !== false).map(widget => widget.id))
  const present = new Set(value.components.map(widget => widget.id))
  const removed = [...(previous?.removed.filter(id => !editable.has(id)) ?? []), ...[...editable].filter(id => !present.has(id))]
  const cards = previous?.cards.filter(card => !editable.has(card.source)) ?? []
  for (const widget of value.components) {
    const source = widget.sourceId ?? widget.id
    const template = templates.get(source)
    if (!template || !editable.has(source) || template.type !== widget.type) continue
    const keys = configKeys(catalog, template)
    const props = changed(widget.componentProps, template.componentProps, keys.props)
    const fields = changed(widget, template, keys.fields)
    const grid = gridPosition(widget)
    const position = grid && !isEqual(grid, gridPosition(template)) ? grid : undefined
    if (position || source !== widget.id || Object.keys(props).length || Object.keys(fields).length) {
      cards.push({ source, id: widget.id, type: template.type, props, fields, position })
    }
  }
  const canvas = changed(value.canvas, base.canvas, canvasFields)
  const margins = changed(value.canvas.gridLayout ?? {}, base.canvas.gridLayout ?? {}, marginFields)
  if (Object.keys(margins).length) canvas.gridLayout = margins
  return { removed, cards, canvas }
}

export function restorePersonalDashboard(base: DashboardValue, catalog: DashboardCatalog, saved?: PersonalDashboard): DashboardValue {
  if (!saved) return base
  const canvas = { ...base.canvas, ...select(saved.canvas, canvasFields) }
  if (record(saved.canvas.gridLayout)) {
    canvas.gridLayout = { ...base.canvas.gridLayout, ...select(saved.canvas.gridLayout, marginFields) }
  }
  const templates = new Map(base.components.map(widget => [widget.id, widget]))
  const removed = new Set(saved.removed)
  const widgets = new Map(base.components.filter(widget => widget.isLocked || !removed.has(widget.id)).map(widget => [widget.id, widget]))
  const positions: DashboardStoredLayoutItem[] = []
  for (const card of saved.cards) {
    const template = templates.get(card.source)
    if (!template || template.visible === false || template.isLocked || template.type !== card.type
      || !catalog.components[template.type] || (card.id !== card.source && templates.has(card.id))
      || (card.id === card.source && removed.has(card.id))) continue
    const keys = configKeys(catalog, template)
    widgets.set(card.id, { ...template, ...select(card.fields, keys.fields), id: card.id, sourceId: card.source,
      componentProps: { ...template.componentProps, ...select(card.props, keys.props) } })
    if (card.position) positions.push(card.position)
  }
  return { canvas, components: applyGridLayout([...widgets.values()], positions, getGridSettings(canvas).columns) }
}
