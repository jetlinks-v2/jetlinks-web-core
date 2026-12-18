export const normalizeOptionTree = (options: Record<string, unknown>[] = []): Record<string, unknown>[] => {
  return options.map(item => {
    const id = item?.id ?? item?.value ?? item?.key
    const name = item?.name ?? item?.label ?? item?.title ?? id

    const children = Array.isArray(item?.children) ? normalizeOptionTree(item.children) : item?.children

    return {
      ...item,
      id,
      value: item?.value ?? id,
      name,
      label: item?.label ?? name,
      children
    }
  })
}
