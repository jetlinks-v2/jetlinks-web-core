interface SpacerProps {
  height: number
  columns: number
}

/** 在可见行前后保留未渲染区的完整滚动高度。 */
export function SpacerRow({ height, columns }: SpacerProps) {
  return (
    <tr
      aria-hidden="true"
      style={{ height: 0 }}
    >
      <td
        style={{ padding: 0, border: 0, height: height + 'px' }}
        colspan={columns}
      />
    </tr>
  )
}
SpacerRow.props = ['height', 'columns']
SpacerRow.inheritAttrs = false
