import type { MenuItem } from '../types/module'
import { applyMenuRouteTargets } from '../store/menuRouteTarget'
import { findMatchingSiblingMenuIndex, normalizeMenuId, normalizeMenuUrl } from './menuIdentity'
import { BUSINESS_APP_META_KEY, getMenuBusinessAppCode } from './businessAppMenu'

const clone = (menus: MenuItem[]): MenuItem[] => menus.map(item => ({
  ...item,
  ...(item.options && {
    options: {
      ...item.options,
      ...(item.options.meta ? { meta: { ...item.options.meta } } : {}),
    },
  }),
  children: item.children && clone(item.children),
}))
const ownerOf = (item: MenuItem, inherited = '') => item.owner || inherited
const businessAppOf = (item: MenuItem, inherited = '') => getMenuBusinessAppCode(item, inherited)
const identity = (owner: string, businessAppCode: string, code: string) => JSON.stringify([owner, businessAppCode, code])
type Entry = { item: MenuItem; owner: string; businessAppCode: string }
function entries(menus: MenuItem[], owner = '', businessAppCode = ''): Entry[] {
  return menus.flatMap(item => {
    const resolvedOwner = ownerOf(item, owner)
    const resolvedApp = businessAppOf(item, businessAppCode)
    return [{ item, owner: resolvedOwner, businessAppCode: resolvedApp }, ...entries(item.children || [], resolvedOwner, resolvedApp)]
  })
}

const groupByIdentity = (list: Entry[]): Map<string, MenuItem[]> => {
  const grouped = new Map<string, MenuItem[]>()
  for (const entry of list) {
    const key = identity(entry.owner, entry.businessAppCode, entry.item.code)
    const bucket = grouped.get(key)
    if (bucket) bucket.push(entry.item)
    else grouped.set(key, [entry.item])
  }
  return grouped
}

const resolveDeclaredForEntry = (candidates: MenuItem[] | undefined, item: MenuItem): MenuItem | undefined => {
  if (!candidates?.length) return undefined
  const id = normalizeMenuId(item.id)
  if (id) {
    const byId = candidates.find(candidate => normalizeMenuId(candidate.id) === id)
    if (byId) return byId
  }
  const url = normalizeMenuUrl(item.url)
  if (url) {
    const byUrl = candidates.find(candidate => normalizeMenuUrl(candidate.url) === url)
    if (byUrl) return byUrl
  }
  return candidates.length === 1 ? candidates[0] : undefined
}

const pickContainerOrFirst = (candidates: MenuItem[] | undefined): MenuItem | undefined => (
  candidates?.find(item => Boolean(item.children?.length)) ?? candidates?.[0]
)

/** Catalog composition never crosses owner or business-app boundaries; installed groups share one stable code/ID. */
export function mergeModuleMenuCatalog(catalog: MenuItem[], inheritedOwner = '', inheritedBusinessApp = ''): MenuItem[] {
  const merged: MenuItem[] = []
  for (const source of clone(catalog)) {
    const owner = ownerOf(source, inheritedOwner)
    const businessApp = businessAppOf(source, inheritedBusinessApp)
    const existingIndex = findMatchingSiblingMenuIndex(
      merged,
      source,
      item => item,
      item => ownerOf(item, inheritedOwner) === owner && businessAppOf(item, inheritedBusinessApp) === businessApp,
    )
    const existing = existingIndex >= 0 ? merged[existingIndex] : undefined
    if (existing && (existing.children?.length || source.children?.length)) {
      existing.children = mergeModuleMenuCatalog(
        [...(existing.children || []), ...(source.children || [])],
        owner,
        businessApp,
      )
    } else if (!existing) merged.push(source)
  }
  return merged
}

export type ModuleMenuLayoutIssue = { sourceCode: string; target: string; type: 'id-collision' | 'missing-target' | 'circular-target' }

function groupShell(seed: MenuItem, owner: string, businessAppCode: string): MenuItem {
  const group: MenuItem = {
    id: seed.id, code: seed.code, name: seed.name, i18nName: seed.i18nName,
    url: seed.url, icon: seed.icon, sortIndex: seed.sortIndex, owner, buttons: [], children: [],
    ...(businessAppCode ? { options: { meta: { [BUSINESS_APP_META_KEY]: businessAppCode } } } : {}),
  }
  if ('i18nMessages' in seed) Object.assign(group, { i18nMessages: seed.i18nMessages })
  return group
}

/**
 * Reconcile only backend-authorized nodes with declared cross-module route targets.
 * Backend menu names, icons, parent hierarchy, and sort order are preserved as-is;
 * catalog leaves and permissions never enter this tree.
 */
export function reconcileAuthorizedMenuLayout(authorized: MenuItem[], catalog: MenuItem[]): { menus: MenuItem[]; issues: ModuleMenuLayoutIssue[] } {
  const menus = clone(authorized)
  const declarations = entries(mergeModuleMenuCatalog(catalog))
  const issues: ModuleMenuLayoutIssue[] = []
  const current = entries(menus)
  const existingIds = new Set(current.map(entry => normalizeMenuId(entry.item.id)).filter(Boolean))
  const declared = groupByIdentity(declarations)
  const available = groupByIdentity(current)
  for (const entry of current) {
    const declaration = resolveDeclaredForEntry(
      declared.get(identity(entry.owner, entry.businessAppCode, entry.item.code)),
      entry.item,
    )
    if (!declaration) continue
    const targetCode = declaration.options?.routeTarget
    if (typeof targetCode !== 'string' || !targetCode || entry.item.children?.length) continue
    const targetKey = identity(entry.owner, entry.businessAppCode, targetCode)
    let target = pickContainerOrFirst(available.get(targetKey))
    if (!target) {
      const seed = pickContainerOrFirst(declared.get(targetKey))
      if (!seed?.children?.length || seed.code === entry.item.code) continue
      const seedId = normalizeMenuId(seed.id)
      if (seedId && existingIds.has(seedId)) {
        issues.push({ sourceCode: entry.item.code, target: targetCode, type: 'id-collision' })
        continue
      }
      target = groupShell(seed, entry.owner, entry.businessAppCode)
      menus.push(target)
      if (seedId) existingIds.add(seedId)
      const bucket = available.get(targetKey)
      if (bucket) bucket.push(target)
      else available.set(targetKey, [target])
    }
    entry.item.options = { ...entry.item.options, routeTarget: target.code }
  }
  // The existing reparenting implementation also owns cycle detection and stable target ordering.
  const result = applyMenuRouteTargets(menus, true)
  return { menus: result.menus, issues: [...issues, ...result.issues] }
}
