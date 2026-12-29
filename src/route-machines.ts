import type { TopologyLink } from "./types.js"
import type { PixelPoint } from "./route-lines.js"

/** Box geometry in viewport or canvas coordinates. */
export interface BoxRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
  readonly right?: number
  readonly bottom?: number
}

/** Minimum horizontal extension before a machine-level Bezier curve bends. */
export const MIN_BEND_PX = 26

export interface MachineRoute {
  readonly edgeIndex: number
  readonly edge: TopologyLink
  readonly d: string
  readonly labelPos: PixelPoint | null
}

type Side = "left" | "right" | "top" | "bottom"

function edgeCoord(rect: BoxRect, side: Side): number {
  if (side === "left") return rect.left
  if (side === "right") return rect.right ?? rect.left + rect.width
  if (side === "top") return rect.top
  return rect.bottom ?? rect.top + rect.height
}

function chooseSides(a: BoxRect, b: BoxRect, mapRect: BoxRect, rects: readonly BoxRect[]): readonly [Side, Side] {
  const sameColumn = Math.abs(a.left - b.left) < a.width / 2
  if (!sameColumn) return b.left > a.left ? ["right", "left"] : ["left", "right"]
  const [upper, lower] = a.top < b.top ? [a, b] : [b, a]
  const hasBoxBetween = rects.some(
    (r) => Math.abs(r.left - a.left) < a.width / 2 && r.top > upper.top && r.top < lower.top,
  )
  if (!hasBoxBetween) return a === upper ? ["bottom", "top"] : ["top", "bottom"]
  return a.left - mapRect.left < mapRect.width / 2 ? ["left", "left"] : ["right", "right"]
}

/** Compute routed SVG paths and label positions for every non-`listOnly` machines-level link. */
export function computeMachineRoutes(
  rects: ReadonlyMap<string, BoxRect>,
  edges: readonly TopologyLink[],
  mapRect: BoxRect,
  labelHalfWidths?: ReadonlyMap<number, number>,
): readonly MachineRoute[] {
  if (mapRect.width === 0) return []
  const allRects = [...rects.values()]
  interface PlanItem {
    readonly edgeIndex: number
    readonly edge: TopologyLink
    readonly a: BoxRect
    readonly b: BoxRect
    readonly sides: readonly [Side, Side]
    readonly at: [number, number]
  }
  const ends = new Map<string, Array<{ readonly item: PlanItem; readonly ends: readonly (0 | 1)[]; readonly order: number }>>()
  const plan: PlanItem[] = []

  edges.forEach((edge, edgeIndex) => {
    if (edge.listOnly) return
    const a = rects.get(edge.from)
    const b = rects.get(edge.to)
    if (!a || !b) return
    const sides = chooseSides(a, b, mapRect, allRects)
    const item: PlanItem = { edgeIndex, edge, a, b, sides, at: [0, 0] }
    const isVertical = sides[0] === "top" || sides[0] === "bottom"
    if (isVertical) {
      const key = [edge.from, edge.to].sort().join(" ")
      const list = ends.get(key) ?? []
      list.push({ item, ends: [0, 1], order: 0 })
      ends.set(key, list)
    } else {
      const pairs: readonly (readonly [0 | 1, string, BoxRect])[] = [
        [0, edge.from, b],
        [1, edge.to, a],
      ]
      for (const [endIndex, id, other] of pairs) {
        const key = `${id} ${sides[endIndex]}`
        const list = ends.get(key) ?? []
        list.push({ item, ends: [endIndex], order: other.top + other.height / 2 })
        ends.set(key, list)
      }
    }
    plan.push(item)
  })

  for (const group of ends.values()) {
    group.sort((x, y) => x.order - y.order)
    group.forEach((entry, index) => {
      for (const end of entry.ends) entry.item.at[end] = (index + 1) / (group.length + 1)
    })
  }

  const pointOf = (rect: BoxRect, side: Side, share: number): PixelPoint =>
    side === "top" || side === "bottom"
      ? [rect.left + rect.width * share - mapRect.left, edgeCoord(rect, side) - mapRect.top]
      : [edgeCoord(rect, side) - mapRect.left, rect.top + rect.height * share - mapRect.top]

  return plan.map(({ edgeIndex, edge, a, b, sides, at }) => {
    const [x1, y1] = pointOf(a, sides[0], at[0])
    const [x2, y2] = pointOf(b, sides[1], at[1])
    if (sides[0] === "top" || sides[0] === "bottom") {
      const labelPos: PixelPoint | null =
        edge.label !== undefined ? [x1, Math.min(y1, y2) + Math.abs(y2 - y1) * at[0]] : null
      return { edgeIndex, edge, d: `M${x1} ${y1}L${x2} ${y2}`, labelPos }
    }
    const bend = Math.max(MIN_BEND_PX, Math.abs(x2 - x1) * 0.45)
    const c1x = x1 + (sides[0] === "right" ? bend : -bend)
    const c2x = x2 + (sides[1] === "right" ? bend : -bend)
    let labelPos: PixelPoint | null = null
    if (edge.label !== undefined) {
      const center = mapRect.width / 2
      const [x, y] = Math.abs(x1 - center) > Math.abs(x2 - center) ? [x1, y1] : [x2, y2]
      const half = (labelHalfWidths?.get(edgeIndex) ?? 32) + 14
      labelPos = [x < center ? x + half : x - half, y]
    }
    return { edgeIndex, edge, d: `M${x1} ${y1}C${c1x} ${y1} ${c2x} ${y2} ${x2} ${y2}`, labelPos }
  })
}
