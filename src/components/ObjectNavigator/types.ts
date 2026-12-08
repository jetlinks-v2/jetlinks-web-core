import type { CapabilityContext } from '../../data-capability/types'
import type { ObjectReference } from '../../object-capability/types'
import type { ObjectPresentation } from '../../types/object-presentation'
import type { ObjectHierarchy } from '../../object-capability/hierarchy'
import type { RelationObjectData, RelationObjectPage } from '../../types/relation'

/** A finite source page; an array endpoint can omit total and report hasMore instead. */
export type ObjectNavigatorPage = Pick<RelationObjectPage, 'data'> & { total?: number; hasMore?: boolean }
export type ObjectNavigatorSource = NonNullable<ObjectPresentation['directory']> | {
  mode: 'list'
  query(query: Record<string, unknown>, signal: AbortSignal): Promise<ObjectNavigatorPage>
}
export interface ObjectNavigatorInput {
  type: string
  value?: ObjectReference
  source?: ObjectNavigatorSource
  context?: CapabilityContext
  /** Interprets a complete source-owned flat directory; it never enables a full-table read. */
  hierarchy?: ObjectHierarchy
  search?: { text: string; field: 'name' | 'id' }
}
export interface ObjectNavigatorResolution {
  status: 'empty' | 'pending' | 'ready' | 'unavailable' | 'error'
  reference?: ObjectReference
  row?: RelationObjectData
}
