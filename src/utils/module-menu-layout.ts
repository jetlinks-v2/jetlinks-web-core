import type { MenuItem } from '../types/module'
import { applyMenuRouteTargets } from '../store/menuRouteTarget'

const clone = (menus: MenuItem[]): MenuItem[] => menus.map(item => ({
  ...item,
  ...(item.options && { options: { ...item.options } }),
  children: item.children && clone(item.children),
}))
const ownerOf = (item: MenuItem, inherited = '') => item.owner || inherited
const identity = (owner: string, code: string) => JSON.stringify([owner, code])
type Entry = { item: MenuItem; owner: string }
function entries(menus: MenuItem[], owner = ''): Entry[] {
  return menus.flatMap(item => {
    const resolvedOwner = ownerOf(item, owner)
    return [{ item, owner: resolvedOwner }, ...entries(item.children || [], resolvedOwner)]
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
  const declared = new Map(declarations.map(entry => [identity(entry.owner, entry.item.code), entry.item]))
  const available = new Map(current.map(entry => [identity(entry.owner, entry.item.code), entry.item]))
  for (const entry of current) {
    const declaration = declared.get(identity(entry.owner, entry.item.code))
    if (!declaration) continue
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
