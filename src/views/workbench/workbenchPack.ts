import type {
  PackedWorkbenchCard,
  PackedWorkbenchLayout,
  WorkbenchCardItem,
  WorkbenchCardSize,
} from './types'

export const WORKBENCH_GRID_COLUMNS = 4

export const CARD_SIZE_DIMS: Record<WorkbenchCardSize, readonly [number, number]> = {
  s: [1, 1],
  m: [2, 1],
  t: [1, 2],
  l: [2, 2],
  w: [4, 1],
  x: [4, 2],
}

export const CARD_SIZE_ORDER: readonly WorkbenchCardSize[] = ['s', 'm', 't', 'l', 'w', 'x']

/**
 * 4 列工作台卡片排版算法：
 * - 逐张放入最靠前可容纳的空位
 * - 查看态（fillHoles = true）先尝试左右邻卡撑满空洞，再尝试上方卡片向下撑满
 * - 编辑态（fillHoles = false）保留实际尺寸并输出空洞坐标用于虚线占位
 */
export const packWorkbenchCards = (
  list: WorkbenchCardItem[],
  fillHoles: boolean,
): PackedWorkbenchLayout => {
  const occupied: Array<Array<PackedWorkbenchCard | undefined>> = []
  const placed: PackedWorkbenchCard[] = []

  const cell = (r: number, c: number) => occupied[r]?.[c]
  const isFree = (r: number, c: number) => (
    c >= 0 && c < WORKBENCH_GRID_COLUMNS && !cell(r, c)
  )
  const take = (card: PackedWorkbenchCard) => {
    for (let r = card.r; r < card.r + card.h; r += 1) {
      if (!occupied[r]) occupied[r] = []
      for (let c = card.c; c < card.c + card.w; c += 1) {
        occupied[r][c] = card
      }
    }
  }

  list.forEach((item) => {
    const dims = CARD_SIZE_DIMS[item.z] || CARD_SIZE_DIMS.m
    let row = 0
    let col = 0
    let found = false

    for (row = 0; !found; row += 1) {
      for (col = 0; col <= WORKBENCH_GRID_COLUMNS - dims[0]; col += 1) {
        let fits = true
        for (let r = row; r < row + dims[1] && fits; r += 1) {
          for (let c = col; c < col + dims[0]; c += 1) {
            if (!isFree(r, c)) {
              fits = false
              break
            }
          }
        }
        if (fits) {
          found = true
          break
        }
      }
    }

    const card: PackedWorkbenchCard = {
      k: item.k,
      z: item.z,
      r: row - 1,
      c: col,
      w: dims[0],
      h: dims[1],
    }
    take(card)
    placed.push(card)
  })

  const totalRows = occupied.length
  const holes: Array<[number, number]> = []

  if (fillHoles) {
    for (let guard = 0; guard < 48; guard += 1) {
      let hole: [number, number] | null = null
      for (let r = 0; r < totalRows && !hole; r += 1) {
        for (let c = 0; c < WORKBENCH_GRID_COLUMNS; c += 1) {
          if (!cell(r, c)) {
            hole = [r, c]
            break
          }
        }
      }
      if (!hole) break

      let filled = false
      const neighbors: Array<[PackedWorkbenchCard | undefined, number]> = [
        [cell(hole[0], hole[1] - 1), 0],
        [cell(hole[0], hole[1] + 1), 1],
      ]

      for (const [neighbor, side] of neighbors) {
        if (!neighbor) continue
        let canExpand = true
        for (let r = neighbor.r; r < neighbor.r + neighbor.h; r += 1) {
          if (!isFree(r, hole[1])) {
            canExpand = false
            break
          }
        }
        if (canExpand) {
          if (side === 1) neighbor.c -= 1
          neighbor.w += 1
          take(neighbor)
          filled = true
          break
        }
      }

      if (!filled) {
        const above = cell(hole[0] - 1, hole[1])
        if (above && above.r + above.h === hole[0]) {
          let canDrop = true
          for (let c = above.c; c < above.c + above.w; c += 1) {
            if (!isFree(hole[0], c)) {
              canDrop = false
              break
            }
          }
          if (canDrop) {
            above.h += 1
            take(above)
            filled = true
          }
        }
      }

      if (!filled) break
    }
  } else {
    for (let r = 0; r < totalRows; r += 1) {
      for (let c = 0; c < WORKBENCH_GRID_COLUMNS; c += 1) {
        if (!cell(r, c)) holes.push([r, c])
      }
    }
  }

  const rows = placed.reduce((max, item) => Math.max(max, item.r + item.h), 0)
  return { cards: placed, holes, rows }
}
