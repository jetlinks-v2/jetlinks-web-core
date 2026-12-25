/** 类型语义独立于对象身份和使用权限。旧服务可以省略新增字段。 */
export interface BusinessTypeSemantics {
  typeKind?: 'business' | 'classification' | 'propertyValue'
  classificationScheme?: string
  objectTypes?: string[]
  /** registry 由原归属注册表解析，property 由原对象属性维护，application 由类型应用维护。 */
  membershipMode?: 'registry' | 'property' | 'application'
  nativeProperty?: string
  catalogVisible?: boolean | null
}

export interface BusinessTypeDefinition extends BusinessTypeSemantics {
  id: string
  name: string
  description?: string
  revision: number
  metadata?: string
  sourceId?: string
  codeDeclared?: boolean
  available?: boolean
  managedCreation?: boolean
  availableSources?: string[]
  bindingSources?: string[]
  others?: Record<string, unknown>
}

/** 只用于独立类型导航，字段条件、归属与用途查询不使用此过滤。 */
export function isBusinessTypeCatalogVisible(type: BusinessTypeSemantics): boolean {
  return type.catalogVisible !== false
}
