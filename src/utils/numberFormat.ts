/** 紧凑读数默认最多两位小数；微小非零值保留两位有效数字，声明精度优先。 */
export function formatCompactNumber(value: number, locale?: string, scale?: number): string {
  const declared = typeof scale === 'number' && Number.isInteger(scale) && scale >= 0 && scale <= 20
  const options: Intl.NumberFormatOptions = declared ? { maximumFractionDigits: scale }
    : value !== 0 && Math.abs(value) < 0.01 ? { maximumSignificantDigits: 2 }
      : { maximumFractionDigits: 2 }
  return new Intl.NumberFormat(locale, options).format(value)
}
