export type ViewSection = 'plan' | 'model' | 'label'
export type ViewAsset = { kind: 'file'; id: string; name: string } | { kind: 'resource'; id: string; version: number; name: string }

export interface PlanView {
  glyph: string
  color: string
  image?: ViewAsset
  fieldOfView: boolean
}
export const viewModelShapes = ['marker', 'probe', 'camera', 'bullet', 'gateway', 'building'] as const
export interface ModelView {
  shape: typeof viewModelShapes[number]
  color: string
  asset?: ViewAsset
  preserveMaterial?: boolean
  scale: number
  elevation: number
  fieldOfView: boolean
}
export interface ViewLabel {
  visible?: boolean
  content: 'name' | 'code' | 'property' | 'none'
  property?: string
  status: boolean
}
export interface ObjectAppearance {
  plan: PlanView
  model: ModelView
  label: ViewLabel
}
export type ViewOverrides = Partial<ObjectAppearance>
export interface AppearanceOwner {
  typeId: string
  id: string
  name?: string
  defaults: ViewOverrides
}
export interface AppearanceSnapshot {
  revision: number
  own: ViewOverrides
  /** 原始覆盖项仅用于整份替换时保留未编辑的 JSON。 */
  rawOwn?: Record<string, unknown>
  owners?: AppearanceOwner[]
  product?: Omit<AppearanceOwner, 'typeId'>
  writable: boolean
}
/** The owner resolves project, object access, product membership and the expected revision. */
export interface AppearanceStore {
  read(type: string, id: string, signal: AbortSignal): Promise<AppearanceSnapshot>
  save(type: string, id: string, revision: number, own: Record<string, unknown>): Promise<AppearanceSnapshot>
}
export interface LabelProperty {
  id: string
  name: string
  unit?: string
}

export type AppearanceResolver = (type: string, own?: ViewOverrides, inherited?: ViewOverrides) => ObjectAppearance
export type AppearanceLabel = (subject: {
  type: string
  row: { id: string; name?: string; channelId?: string }
  fields: unknown[]
  status?: string
}, label: ViewLabel, property: LabelProperty | undefined, current: unknown, missing: string) => string
