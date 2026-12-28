export interface ObjectPreviewAnchor {
  x: number
  y: number
}

export interface ObjectPreviewBox {
  width: number
  height: number
}

export type ObjectPreviewVerticalSide = 'below' | 'above'

export interface ObjectPreviewPositionOptions {
  /** Lock the vertical placement side while the same popover resizes during async loading. */
  preferredVertical?: ObjectPreviewVerticalSide
  /** Minimum expected height used to pick above/below up front so short loading states do not flip later. */
  reserveHeight?: number
}

export interface ResolvedObjectPreviewPlacement extends ObjectPreviewAnchor {
  vertical: ObjectPreviewVerticalSide
}

/** Resolve placement coordinates together with the chosen vertical side. */
export function resolveObjectPreviewPlacement(
  anchor: ObjectPreviewAnchor,
  popover: ObjectPreviewBox,
  bounds: ObjectPreviewBox,
  gap = 12,
  margin = 12,
  options?: ObjectPreviewPositionOptions,
): ResolvedObjectPreviewPlacement {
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
  const spaceBelow = boundsHeight - margin - (anchor.y + gap)
  const spaceAbove = anchor.y - gap - margin
  let vertical: ObjectPreviewVerticalSide
  if (options?.preferredVertical) {
    vertical = options.preferredVertical
  } else if (options?.reserveHeight !== undefined) {
    const needed = Math.max(height, Math.max(0, options.reserveHeight))
    if (spaceBelow >= needed) vertical = 'below'
    else if (spaceAbove >= needed) vertical = 'above'
    else vertical = spaceAbove > spaceBelow ? 'above' : 'below'
  } else {
    vertical = anchor.y + gap + height <= boundsHeight - margin ? 'below' : 'above'
  }
  const preferredY = vertical === 'below'
    ? anchor.y + gap
    : anchor.y - gap - height
  const maxX = Math.max(margin, boundsWidth - width - margin)
  const maxY = Math.max(margin, boundsHeight - height - margin)
  return {
    x: Math.max(margin, Math.min(preferredX, maxX)),
    y: Math.max(margin, Math.min(preferredY, maxY)),
    vertical,
  }
}

/** Keep a floating preview beside its anchor while staying inside its host bounds. */
export function resolveObjectPreviewPosition(
  anchor: ObjectPreviewAnchor,
  popover: ObjectPreviewBox,
  bounds: ObjectPreviewBox,
  gap = 12,
  margin = 12,
  options?: ObjectPreviewPositionOptions,
): ObjectPreviewAnchor {
  const { x, y } = resolveObjectPreviewPlacement(anchor, popover, bounds, gap, margin, options)
  return { x, y }
}
