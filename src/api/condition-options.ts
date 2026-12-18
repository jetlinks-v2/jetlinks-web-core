import { request } from '@jetlinks-web/core'

export async function dictionaryItems(id: string): Promise<Record<string, unknown>[]> {
  const response = await request.get(`/dictionary/${id}/items`)
  const items = response?.result || response?.data
  return Array.isArray(items) ? items : []
}

export function queryConditionOptions(url: string, query: Record<string, unknown>) {
  return request.post(url, query)
}
