/** Original metadata structures; editing drafts may omit identifiers and value types. */
export type MetadataType = 'properties' | 'functions' | 'events' | 'tags'
export type MetadataSection = MetadataType
export interface MetadataValueType {
  type?: string
  properties?: MetadataItem[]
  elementType?: MetadataValueType
  elements?: Array<{value: unknown; text?: string}>
  expands?: Record<string, any>
  [key: string]: any
}
export interface MetadataItem {
  id?: string
  name?: string
  description?: string
  // Keep the existing draft extension contract; each declared value type is validated at acceptance.
  [key: string]: any
}
export interface MetadataDocument {
  properties?: MetadataItem[]
  functions?: MetadataItem[]
  events?: MetadataItem[]
  tags?: MetadataItem[]
  expands?: Record<string, unknown>
  [key: string]: unknown
}
