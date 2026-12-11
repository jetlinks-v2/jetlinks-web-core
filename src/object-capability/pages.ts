import type { ModuleResource } from '../types/module'
import type { ObjectPageContext, RegisteredObjectPage } from '../types/object-page'

export function objectPageRegistry(modules: Iterable<ModuleResource>): Map<string, RegisteredObjectPage> {
  const pages = new Map<string, RegisteredObjectPage>(), conflicts = new Set<string>()
  for (const module of modules) {
    for (const [id, definition] of Object.entries(module.objectPages || {})) {
      if (pages.has(id)) conflicts.add(id)
      else pages.set(id, { ...definition, id, moduleId: module.moduleId })
    }
  }
  for (const id of conflicts) {
    pages.delete(id)
    console.warn('Conflicting object page registrations', { id })
  }
  return pages
}

export function objectPageApplies(page: RegisteredObjectPage, context: ObjectPageContext): boolean {
  return (!page.objectTypes || page.objectTypes.includes(context.objectType))
    && (!page.businessTypes || !!context.businessTypeId && page.businessTypes.includes(context.businessTypeId))
}

/** Multiple matches deliberately return to the generic host instead of depending on module load order. */
export function defaultObjectPage(pages: Iterable<RegisteredObjectPage>, context: ObjectPageContext): RegisteredObjectPage | undefined {
  const matches = [...pages].filter(page => page.default === true && objectPageApplies(page, context))
  return matches.length === 1 ? matches[0] : undefined
}
