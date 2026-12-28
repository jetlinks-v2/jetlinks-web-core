export interface ObjectPreviewAnchor {
  x: number
  y: number
}

export interface ObjectPreviewBox {
  width: number
  height: number
}

/** Keep a floating preview beside its anchor while staying inside its host bounds. */
export function resolveObjectPreviewPosition(
  anchor: ObjectPreviewAnchor,
  popover: ObjectPreviewBox,
  bounds: ObjectPreviewBox,
  gap = 12,
  margin = 12,
): ObjectPreviewAnchor {
  const width = Math.max(0, popover.width)
  const height = Math.max(0, popover.height)
  const boundsWidth = Math.max(0, bounds.width)
  const boundsHeight = Math.max(0, bounds.height)
  const right = anchor.x + gap
  const left = anchor.x - gap - width
  const preferredX = right + width <= boundsWidth - margin
    ? right
    : left >= margin
      ? left
      : anchor.x - width / 2
  const preferredY = anchor.y + gap + height <= boundsHeight - margin
    ? anchor.y + gap
    : anchor.y - gap - height
  const maxX = Math.max(margin, boundsWidth - width - margin)
  const maxY = Math.max(margin, boundsHeight - height - margin)
  return {
    x: Math.max(margin, Math.min(preferredX, maxX)),
    y: Math.max(margin, Math.min(preferredY, maxY)),
  }
}
