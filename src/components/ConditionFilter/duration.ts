export const durationUnits = [
  { value: 86400000, labelKey: 'components.ConditionFilter.duration.units.day' },
  { value: 3600000, labelKey: 'components.ConditionFilter.duration.units.hour' },
  { value: 60000, labelKey: 'components.ConditionFilter.duration.units.minute' },
  { value: 1000, labelKey: 'components.ConditionFilter.duration.units.second' },
  { value: 1, labelKey: 'components.ConditionFilter.duration.units.millisecond' },
] as const

export function durationUnit(value: unknown): number {
  const values = (Array.isArray(value) ? value : [value]).filter((item): item is number => typeof item === 'number' && Number.isSafeInteger(item) && item >= 0)
  return values.some(item => item > 0) ? durationUnits.find(unit => values.every(item => item % unit.value === 0))!.value : 3600000
}

export function durationMillis(value: unknown, unit: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || !durationUnits.some(item => item.value === unit)) return undefined
  const millis = value * unit
  const rounded = Math.round(millis)
  return Number.isSafeInteger(rounded) && Math.abs(millis - rounded) < 0.000001 ? rounded : undefined
}

export function durationText(value: unknown, t: (key: string, plural?: number) => string): string {
  if (Array.isArray(value)) return value.map(item => durationText(item, t)).join(' ~ ')
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return ''
  const unit = durationUnits.find(item => item.value === durationUnit(value))!
  const amount = value / unit.value
  return `${amount} ${t(unit.labelKey, amount)}`
}
