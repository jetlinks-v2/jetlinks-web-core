import type { Component } from 'vue'
import type { ObjectCreationRef, ObjectContentEntry, ObjectMemberPresentation, ObjectMemberRef, ObjectValuePresentation, ObjectReference, ObjectLink, ObjectValueContext, ObjectValueType } from '../object-capability/types'

/** Stable source bindings, independent of translated labels and instance values. */
export interface ObjectSectionRelation {
  objectType: string
  id: string
  targetType: string
  reverse: boolean
}
export interface ObjectSectionPresentation {
  id: string
  label: () => string
  /** Compact hosts select only explicitly declared summary sections. */
  surface?: 'summary' | 'detail' | 'both'
  /** Omit id to include the declared members of one source and kind, e.g. a dynamic thing model. */
  members?: Array<Omit<ObjectMemberRef, 'type' | 'id'> & { id?: string }>
  relations?: ObjectSectionRelation[]
  layout?: 'auto' | 'fields' | 'readings' | 'table'
  /** Body only. The host owns state feedback, visibility, navigation and execution. */
  component?: Component<ObjectSectionViewProps>
}
export interface ObjectSectionViewProps {
  object?: ObjectReference
  context: ObjectValueContext
  section: ObjectSectionPresentation
  entries: readonly ObjectContentEntry[]
  preview: boolean
}

/** An owning module supplies the complete authorized hierarchy, never inferred from graph relations. */
export interface ObjectDirectoryNode {
  id: string
  name?: string
  children?: ObjectDirectoryNode[]
  [key: string]: unknown
}

export interface ObjectDetailPresentationProps {
  object: { id: string; [key: string]: unknown }
  typeId: string
}

/** Compact, read-only content mounted by ObjectPreview. The host owns identity and cancellation. */
export interface ObjectPreviewProps {
  object: ObjectReference
  signal: AbortSignal
  projectId?: string
}

/** Read-only record content; the host retains querying, selection, navigation and tracing. */
export interface ObjectRecordPresentationProps {
  record: { id: string; [key: string]: unknown }
  typeId: string
  subject: { typeId: string; id: string }
  mode: 'list' | 'detail' | 'expanded'
  expanded?: boolean
  metadata?: ObjectValueType
  context?: ObjectValueContext
}

export interface ObjectLinkPresentation {
  relation: Omit<ObjectSectionRelation, 'reverse'>
  component: Component<{ link: ObjectLink; context: ObjectValueContext }>
}

/** Business modules contribute compact object fields; consumers own loading and layout. */
export interface ObjectPresentationField {
  key: string
  label: () => string
  order?: number
  icon?: string
  display?: 'status' | 'metric' | 'text' | 'context'
  /** Summary is the default; only detail/both fields contribute additional inspector content. */
  surface?: 'summary' | 'detail' | 'both'
  property?: string
  query?: { capability: string; subjectKey: string; valueKey: string }
  format?: (value: unknown) => { text: string; tone?: 'success' | 'warning' | 'error' | 'neutral' }
  /** Optional business navigation, supplied by the owning module. */
  open?: (object: { id: string; [key: string]: unknown }) => void
}

export interface ObjectGoalNavigation {
  label?: string
  open?: (owner: ObjectReference, key: string) => void | Promise<void>
  create?: () => void | Promise<void>
}

export interface ObjectCreationProps {
  objectType: string
  businessTypeId?: string
  member: ObjectCreationRef
  active: boolean
  preview: boolean
  /** The owning page confirms and submits through its own business API. */
  complete: (outcome?: 'accepted' | 'completed') => void
  cancel: () => void
}
export interface ObjectPresentation {
  /** Null in the resolved registry marks conflicting registrations and disables the entry. */
  create?: { component: Component<ObjectCreationProps> } | null
  /** Optional source-specific navigation, no rule module or business routing in the object host. */
  goals?: (target: ObjectReference) => ObjectGoalNavigation | Promise<ObjectGoalNavigation>
  /** '*' contributes source-wide member and section presentations, not an object type. */
  typeId: string
  /** Selected category only; neither identity nor authorization. */
  businessTypes?: readonly string[]
  /** Read-only relation content, independent of whether this module provides a maintainer. */
  links?: ObjectLinkPresentation[]
  fields: ObjectPresentationField[]
  /** Optional member-specific visuals; loading and execution remain with the host runtime. */
  members?: ObjectMemberPresentation[]
  /** Exact declared semantics; unknown or conflicting matches use the standard value display. */
  values?: ObjectValuePresentation[]
  /** The host owns the card, reading and execution; business modules contribute meaning and content. */
  sections?: ObjectSectionPresentation[]
  /** Query configuration/formatting belongs to its owner; the host retains execution and persistence. */
  queries?: Record<
    string,
    {
      icon?: string
      nodeField?: string
      parameters?: Component<{
        subject?: { typeId: string; id: string }
        parameters: Record<string, unknown>
        disabled?: boolean
      }>
      format?: (value: unknown) => { text: string; tone?: 'success' | 'warning' | 'error' | 'neutral' }
    }
  >
  /** The directory accepts exact ID matches alongside its name search. */
  directorySearchById?: boolean
  /** Secondary directory text from the authorized row; an empty result hides the subtitle. */
  directorySubtitle?: (object: { id: string; [key: string]: unknown }) => string | undefined
  directory?: { mode: 'tree'; load: (signal?: AbortSignal) => Promise<ObjectDirectoryNode[]> }
  detail?: {
    component: Component<ObjectDetailPresentationProps>
    available?: (object: { id: string; [key: string]: unknown }) => boolean
  }
  /** Optional compact read-only presentation used by map/canvas previews. */
  preview?: { component: Component<ObjectPreviewProps> }
  /** Execution tracing is opt-in; it never qualifies an otherwise empty inspector. */
  lineage?: boolean
  /** Owning-module content for derived records, with a fixed virtual row height. */
  record?: {
    component: Component<ObjectRecordPresentationProps>
    itemHeight?: number
    /** False when the compact record already contains its useful facts; host actions stay available. */
    expandable?: boolean
  }
  /** Business home for an object; consumers expose this as an explicit navigation action. */
  open?: (object: { id: string; [key: string]: unknown }) => void
}
