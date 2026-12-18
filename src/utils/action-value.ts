/** 表格和卡片动作都接受静态值或按当前行派生的显示值。 */
export function handleFuncValue<T, Row>(item: T | ((row: Row) => T), row: Row): T {
  return typeof item === 'function' ? (item as (row: Row) => T)(row) : item
}

export function actionIcon(item: unknown, row: Record<string, unknown>): string {
  const icon = handleFuncValue(item, row)
  return typeof icon === 'string' ? icon : ''
}
