export interface GeoPointValue {
  lon: number
  lat: number
}

/** Returns only the platform's explicitly declared GeoPoint shape. */
export function geoPointValue(value: unknown): GeoPointValue | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const { lon, lat } = value as Record<string, unknown>
  if (typeof lon !== 'number' || !Number.isFinite(lon)) return undefined
  if (typeof lat !== 'number' || !Number.isFinite(lat)) return undefined
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) return undefined
  return { lon, lat }
}
