import type { MenuItem } from '../types/module'
import { applyMenuRouteTargets } from '../store/menuRouteTarget'

const clone = (menus: MenuItem[]): MenuItem[] => menus.map(item => ({
  ...item,
  ...(item.options && { options: { ...item.options } }),
  children: item.children && clone(item.children),
}))
const ownerOf = (item: MenuItem, inherited = '') => item.owner || inherited
const identity = (owner: string, code: string) => JSON.stringify([owner, code])
type Entry = { item: MenuItem; owner: string; parent?: Entry; siblings: MenuItem[] }
function entries(menus: MenuItem[], parent?: Entry): Entry[] {
  return menus.flatMap(item => {
    const entry = { item, owner: ownerOf(item, parent?.owner), parent, siblings: menus }
    return [entry, ...entries(item.children || [], entry)]
  })
}

/** Catalog composition never crosses owner boundaries; installed groups share one stable code/ID. */
export function mergeModuleMenuCatalog(catalog: MenuItem[], inheritedOwner = ''): MenuItem[] {
  const merged: MenuItem[] = []
  for (const source of clone(catalog)) {
    const owner = ownerOf(source, inheritedOwner)
    const existing = merged.find(item => item.code === source.code && ownerOf(item, inheritedOwner) === owner)
    if (existing && (existing.children?.length || source.children?.length)) {
      existing.children = mergeModuleMenuCatalog([...(existing.children || []), ...(source.children || [])], owner)
    } else if (!existing) merged.push(source)
  }
  return merged
}

export type ModuleMenuLayoutIssue = { sourceCode: string; target: string; type: 'id-collision' | 'missing-target' | 'circular-target' }

function groupShell(seed: MenuItem, owner: string): MenuItem {
  const group: MenuItem = {
    id: seed.id, code: seed.code, name: seed.name, i18nName: seed.i18nName,
    url: seed.url, icon: seed.icon, sortIndex: seed.sortIndex, owner, buttons: [], children: [],
  }
  if ('i18nMessages' in seed) Object.assign(group, { i18nMessages: seed.i18nMessages })
  return group
}

function isHidden(entry?: Entry): boolean {
  if (!entry) return false
  const { item, parent } = entry
  const meta = { ...item.options?.meta, ...item.meta }
  return !!item.appId || item.options?.show === false || !!meta.hideInMenu
    || (meta.options as { show?: boolean } | undefined)?.show === false || isHidden(parent)
}

// Only opt-in former defaults move. A partial grant can create the necessary group path,
// never its catalog siblings. Leave unrelated siblings in their original relative order.
function upgradeDefaultLayout(menus: MenuItem[], declarations: Entry[], issues: ModuleMenuLayoutIssue[]) {
  const current = entries(menus)
  const available = new Map(current.map(entry => [identity(entry.owner, entry.item.code), entry]))
  const ids = new Set(current.map(entry => entry.item.id).filter(Boolean))
  const oldParents = new Set<Entry>()
  const insert = (items: MenuItem[], item: MenuItem) => {
    const index = items.findIndex(other => (other.sortIndex ?? Infinity) > (item.sortIndex ?? Infinity))
    items.splice(index < 0 ? items.length : index, 0, item)
  }
  function ensureGroup(seed: Entry, source: Entry): Entry | undefined {
    if (seed.owner !== source.owner || isHidden(seed) || !seed.item.children?.length) return
    const key = identity(seed.owner, seed.item.code)
    const existing = available.get(key)
    if (existing) {
      if (isHidden(existing) || existing.parent?.item.code !== seed.parent?.item.code) return
      for (let entry: Entry | undefined = existing; entry; entry = entry.parent) {
        if (entry === source) return
      }
      return existing
    }
    if (seed.item.id && ids.has(seed.item.id)) {
      issues.push({ sourceCode: source.item.code, target: seed.item.code, type: 'id-collision' })
      return
    }
    const parent = seed.parent && ensureGroup(seed.parent, source)
    if (seed.parent && !parent) return
    const siblings = parent ? (parent.item.children ??= []) : menus
    const item = groupShell(seed.item, seed.owner)
    const entry = { item, owner: seed.owner, parent, siblings }
    insert(siblings, item)
    available.set(key, entry)
    if (item.id) ids.add(item.id)
    return entry
  }
  for (const seed of declarations) {
    const { previousParent, previousSortIndex } = seed.item.options || {}
    if (previousParent === undefined && previousSortIndex === undefined) continue
    const source = available.get(identity(seed.owner, seed.item.code))
    if (!source || source.item.options?.routeTarget || isHidden(source)) continue
    const { item, parent, siblings } = source
    if (item.id && seed.item.id && item.id !== seed.item.id) continue
    const move = parent?.item.code !== seed.parent?.item.code
    if (move && previousParent !== (parent?.item.code ?? '')) continue
    const reorder = typeof previousSortIndex === 'number' && item.sortIndex === previousSortIndex
    if (!move && !reorder) continue
    const target = move ? seed.parent && ensureGroup(seed.parent, source) : parent
    if (seed.parent && !target) continue
    if (reorder) item.sortIndex = seed.item.sortIndex
    siblings.splice(siblings.indexOf(item), 1)
    if (move) {
      if (parent) oldParents.add(parent)
      if (!target) item.owner = source.owner
      if ('parentId' in item) item.parentId = target?.item.id
    }
    source.parent = target
    source.siblings = target ? (target.item.children ??= []) : menus
    insert(source.siblings, item)
  }
  for (const parent of oldParents) {
    const { item, siblings } = parent
    if (item.children?.length || item.buttons?.length || item.component || item.options?.meta?.componentCode
      || item.meta?.componentCode || ('permissions' in item && Array.isArray(item.permissions) && item.permissions.length)) continue
    siblings.splice(siblings.indexOf(item), 1)
    if (parent.parent) oldParents.add(parent.parent)
  }
}

/**
 * Reconcile only backend-authorized nodes with installed declarations. Catalog leaves and permissions
 * never enter this tree; a missing target may contribute only a declared, permission-free parent shell.
 */
export function reconcileAuthorizedMenuLayout(authorized: MenuItem[], catalog: MenuItem[]): { menus: MenuItem[]; issues: ModuleMenuLayoutIssue[] } {
  const menus = clone(authorized)
  const declarations = entries(mergeModuleMenuCatalog(catalog))
  const issues: ModuleMenuLayoutIssue[] = []
  upgradeDefaultLayout(menus, declarations, issues)
  const current = entries(menus)
  const declared = new Map(declarations.map(entry => [identity(entry.owner, entry.item.code), entry.item]))
  const available = new Map(current.map(entry => [identity(entry.owner, entry.item.code), entry.item]))
  for (const entry of current) {
    const declaration = declared.get(identity(entry.owner, entry.item.code))
    if (!declaration) continue
    // Only known previous defaults are renamed; tenant-authored group titles remain intact.
    const previousNames = declaration.options?.previousNames
    if (Array.isArray(previousNames) && previousNames.includes(entry.item.name)
      && (!declaration.id || !entry.item.id || entry.item.id === declaration.id)) {
      entry.item.name = declaration.name
      entry.item.i18nName = declaration.i18nName
      if ('i18nMessages' in declaration) Object.assign(entry.item, { i18nMessages: declaration.i18nMessages })
    }
    // Upgrade declared former defaults without replacing administrator-selected icons.
    const previousIcons = declaration.options?.previousIcons
    if (declaration.icon && Array.isArray(previousIcons) && previousIcons.includes(entry.item.icon)) {
      entry.item.icon = declaration.icon
    }
    const targetCode = declaration.options?.routeTarget
    if (typeof targetCode !== 'string' || !targetCode || entry.item.children?.length) continue
    const targetKey = identity(entry.owner, targetCode)
    let target = available.get(targetKey)
    if (!target) {
      const seed = declared.get(targetKey)
      if (!seed?.children?.length || seed.code === entry.item.code) continue
      if (seed.id && [...available.values()].some(candidate => candidate.id === seed.id)) {
        issues.push({ sourceCode: entry.item.code, target: targetCode, type: 'id-collision' })
        continue
      }
      target = groupShell(seed, entry.owner)
      menus.push(target)
      available.set(targetKey, target)
    }
    entry.item.options = { ...entry.item.options, routeTarget: target.code }
  }
  // The existing reparenting implementation also owns cycle detection and stable target ordering.
  const result = applyMenuRouteTargets(menus, true)
  return { menus: result.menus, issues: [...issues, ...result.issues] }
}
