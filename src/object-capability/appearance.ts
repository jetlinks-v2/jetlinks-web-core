import { viewModelShapes, type AppearanceOwner, type AppearanceSnapshot, type ModelView, type PlanView,
  type ViewAsset, type ViewLabel, type ViewOverrides, type ViewSection } from './objectAppearance'

export type { AppearanceSnapshot, ViewAsset, ViewOverrides, ViewSection, ObjectAppearance, AppearanceStore, AppearanceResolver, AppearanceLabel } from './objectAppearance'

// 公开的纯数据契约，空间模块直接请求外观时也能复用，不依赖页面或注册表初始化。
const fields = {
  plan: ['glyph', 'color', 'image', 'fieldOfView'],
  model: ['shape', 'color', 'asset', 'preserveMaterial', 'scale', 'elevation', 'fieldOfView'],
  label: ['visible', 'content', 'property', 'status']
} satisfies { [K in ViewSection]: (keyof NonNullable<ViewOverrides[K]>)[] }
export const viewSections = Object.keys(fields) as readonly ViewSection[]

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit
}

function validAsset(value: unknown): value is ViewAsset | undefined {
  if (value === undefined) return true
  if (!object(value) || !text(value.id, 128) || !text(value.name, 256)) return false
  if (value.id === '.' || value.id === '..' || /[/?#\\\x00-\x1f\x7f]/.test(value.id)) return false
  if (value.kind === 'file') return value.version == null
  return value.kind === 'resource' && typeof value.version === 'number' && Number.isSafeInteger(value.version) && value.version >= 0
}

function validStyle(value: Record<string, unknown>) {
  return typeof value.color === 'string' && /^#[a-f\d]{6}$/i.test(value.color) && typeof value.fieldOfView === 'boolean'
}

function validPlan(value: unknown): value is PlanView {
  return object(value) && validStyle(value) && text(value.glyph, 128) && validAsset(value.image)
}

function validModel(value: unknown): value is ModelView {
  return object(value) && validStyle(value) && validAsset(value.asset) &&
    viewModelShapes.some(shape => shape === value.shape) &&
    typeof value.scale === 'number' && value.scale >= 0.6 && value.scale <= 2 &&
    typeof value.elevation === 'number' && value.elevation >= 0 && value.elevation <= 5 &&
    (value.preserveMaterial === undefined || typeof value.preserveMaterial === 'boolean')
}

function validLabel(value: unknown): value is ViewLabel {
  if (!object(value) || typeof value.status !== 'boolean') return false
  if (value.visible !== undefined && typeof value.visible !== 'boolean') return false
  if (value.content === 'property') return text(value.property, 256)
  return (value.content === 'name' || value.content === 'code' || value.content === 'none') &&
    (value.property === undefined || (typeof value.property === 'string' && value.property.length <= 256))
}

const validators = { plan: validPlan, model: validModel, label: validLabel }
export function validViewSection(section: ViewSection, value: unknown): boolean {
  return validators[section](value)
}

/** 各分区独立校验，异常分区可继续继承，其他分区仍然可用。 */
function readOverrides(value: unknown): ViewOverrides {
  if (!object(value)) return {}
  const overrides: ViewOverrides = { ...value }
  for (const key of viewSections) {
    if (!validViewSection(key, value[key])) delete overrides[key]
  }
  return overrides
}

function validOverrides(value: unknown): value is ViewOverrides {
  return object(value) && viewSections.every(key => value[key] === undefined || validViewSection(key, value[key]))
}

/** 已符合契约的旧快照供空间批量缓存直接复用。 */
function isLegacySnapshot(type: string, value: Record<string, unknown>): value is AppearanceSnapshot & Record<string, unknown> {
  if ('owners' in value || 'rawOwn' in value || typeof value.writable !== 'boolean' || !validOverrides(value.own)) return false
  const product = value.product
  return product === undefined || (type === 'device' && object(product) && text(product.id, 128) &&
    (product.name === undefined || typeof product.name === 'string') && validOverrides(product.defaults))
}

function readOwner(value: unknown, legacy = false): AppearanceOwner | undefined {
  if (!object(value) || !text(value.id, 128)) return
  const typeId = legacy ? 'product' : value.typeId
  if (!text(typeId, 64)) return
  return { typeId, id: value.id, name: typeof value.name === 'string' ? value.name : undefined, defaults: readOverrides(value.defaults) }
}

/** 仅供设备进入产品配置；继承由实际提供各分区的归属决定。 */
export function appearanceProduct(type: string, snapshot?: AppearanceSnapshot) {
  if (type !== 'device' || !snapshot) return
  if (snapshot.owners === undefined) return snapshot.product
  const products = snapshot.owners.filter(owner => owner.typeId === 'product')
  return products.length === 1 ? products[0] : undefined
}

/** 各分区只接受一个有效来源，冲突时不依赖后端返回的顺序。 */
export function appearanceInheritance(type: string, snapshot?: AppearanceSnapshot) {
  const legacy = type === 'device' && snapshot?.product
  const owners = snapshot?.owners ?? (legacy ? [{ ...legacy, typeId: 'product' }] : [])
  const sources: Partial<Record<ViewSection, AppearanceOwner>> = {}
  const defaults: ViewOverrides = {}
  for (const section of viewSections) {
    const candidates = owners.filter(owner => owner.defaults?.[section])
    if (candidates.length !== 1) continue
    const owner = candidates[0]
    sources[section] = owner
    Object.assign(defaults, { [section]: owner.defaults[section] })
  }
  return { defaults, sources }
}

export function parseAppearanceSnapshot(type: string, value: unknown): AppearanceSnapshot {
  if (!object(value) || !object(value.own) || typeof value.revision !== 'number' ||
    !Number.isSafeInteger(value.revision) || value.revision < 0) throw new Error()
  if (isLegacySnapshot(type, value)) return value
  const snapshot: AppearanceSnapshot = {
    revision: value.revision, writable: value.writable === true,
    own: readOverrides(value.own), rawOwn: value.own
  }
  if ('owners' in value) {
    const owners = Array.isArray(value.owners) ? value.owners : []
    snapshot.owners = owners.map(owner => readOwner(owner)).filter((owner): owner is AppearanceOwner => !!owner)
    snapshot.product = appearanceProduct(type, snapshot)
  } else if (type === 'device') {
    snapshot.product = readOwner(value.product, true)
  }
  return snapshot
}

/** 仅输出已配置的分区，避免内置预览值覆盖空间点位原有的表示。 */
export function configuredAppearance(type: string, snapshot: AppearanceSnapshot,
  resolve?: (type: string, own: ViewOverrides, inherited?: ViewOverrides) => ViewOverrides): ViewOverrides {
  const { own } = snapshot
  const { defaults } = appearanceInheritance(type, snapshot)
  if (!viewSections.some(key => own[key] || defaults[key])) return {}
  const merged = resolve?.(type, own, defaults)
  return {
    ...(own.plan || defaults.plan ? { plan: merged?.plan ?? own.plan ?? defaults.plan } : {}),
    ...(own.model || defaults.model ? { model: merged?.model ?? own.model ?? defaults.model } : {}),
    ...(own.label || defaults.label ? { label: merged?.label ?? own.label ?? defaults.label } : {})
  }
}

/** PUT 替换整个 own。只改指定分区的已知字段，恢复继承时才删除整个分区。 */
export function updateAppearanceSection(own: Record<string, unknown>, section: ViewSection,
  value: ViewOverrides[ViewSection] | null): Record<string, unknown> {
  const next = { ...own }
  if (!value) {
    delete next[section]
    return next
  }
  const previous = own[section]
  const updated = object(previous) ? { ...previous } : {}
  const changes: Record<string, unknown> = { ...value }
  for (const key of fields[section]) {
    if (changes[key] === undefined) delete updated[key]
    else updated[key] = changes[key]
  }
  next[section] = updated
  return next
}
