import type { MapConnection } from "./types.js"

/** 2D coordinate `[x, y]` in pixels. */
export type PixelPoint = readonly [number, number]

/** Minimum pixel clearance a routed connection keeps from non-endpoint icons. */
export const CLEARANCE_PX = 34

/** Distance from an icon center where a connection line begins or terminates. */
export const NODE_RADIUS_PX = 29

const BENDS_PX = [0, 16, 32, 48, 64] as const
const ARC_STEPS = 24
const DETOUR_PX = 44
const DETOUR_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315].map((degrees) => (degrees * Math.PI) / 180)
const CORNER_COST_PX = 30
const SHARED_CORNER_COST_PX = 60
const CORNER_RADIUS_PX = 26
const NAME_BOX_PX = { halfWidth: 44, top: 26, bottom: 58 } as const
const NUMBER_SPOTS = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.2, 0.8] as const
const NUMBER_GAP_PX = 19

interface DetourCorner {
  readonly at: PixelPoint
  uses: number
  readonly next: Array<readonly [DetourCorner, number]>
}

export interface ArcSolution {
  readonly bend: number
  readonly control: PixelPoint
  readonly points: readonly PixelPoint[]
}

export interface ToolRoute {
  readonly edgeIndex: number
  readonly edge: MapConnection
  readonly d: string
  readonly points: readonly PixelPoint[]
}

/** Move `distance` pixels from `from` towards `to` (safe when `from` equals `to`). */
export function moveTowards(from: PixelPoint, to: PixelPoint, distance: number): PixelPoint {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  if (length === 0) return [from[0], from[1]]
  return [
    from[0] + ((to[0] - from[0]) / length) * distance,
    from[1] + ((to[1] - from[1]) / length) * distance,
  ]
}

/** Interpolate a point at `share` (`0..1`) along a polyline. */
export function pointAlong(points: readonly PixelPoint[], share: number): PixelPoint {
  if (points.length === 0) return [0, 0]
  if (points.length === 1) return points[0]
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]))
  const total = lengths.reduce((sum, length) => sum + length, 0)
  if (total === 0) return points[0]
  let rest = total * share
  let index = 0
  while (index < lengths.length - 1 && rest > lengths[index]) {
    rest -= lengths[index]
    index += 1
  }
  return moveTowards(points[index], points[index + 1], rest)
}

function isSegmentClear(a: PixelPoint, b: PixelPoint, icons: readonly PixelPoint[]): boolean {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const squared = dx * dx + dy * dy
  if (squared === 0) return true
  return icons.every(([x, y]) => {
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / squared))
    return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y) >= CLEARANCE_PX
  })
}

/** Find the flattest quadratic arc between `a` and `b` clearing all other `icons`, or `null`. */
export function findArc(
  a: PixelPoint,
  b: PixelPoint,
  icons: readonly PixelPoint[],
  normal: PixelPoint,
  usedBends: readonly number[],
): ArcSolution | null {
  const candidates = BENDS_PX.flatMap((px) => (px === 0 ? [0] : [px, -px]))
  for (const bend of candidates) {
    if (usedBends.some((used) => Math.abs(used - bend) < BENDS_PX[1])) continue
    const control: PixelPoint = [
      (a[0] + b[0]) / 2 + normal[0] * bend * 2,
      (a[1] + b[1]) / 2 + normal[1] * bend * 2,
    ]
    const points: PixelPoint[] = Array.from({ length: ARC_STEPS + 1 }, (_, step) => {
      const t = step / ARC_STEPS
      return [
        (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * control[0] + t ** 2 * b[0],
        (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * control[1] + t ** 2 * b[1],
      ]
    })
    if (points.every((p) => icons.every((icon) => Math.hypot(p[0] - icon[0], p[1] - icon[1]) >= CLEARANCE_PX))) {
      return { bend, control, points }
    }
  }
  return null
}

/** Build a visibility graph of detour corners around all icon centers within `[width, height]`. */
export function buildDetours(icons: readonly PixelPoint[], bounds: readonly [number, number]): DetourCorner[] {
  const [width, height] = bounds
  const corners: DetourCorner[] = icons
    .flatMap(([x, y]) =>
      DETOUR_ANGLES.map((angle): PixelPoint => [x + Math.cos(angle) * DETOUR_PX, y + Math.sin(angle) * DETOUR_PX]),
    )
    .filter(
      ([x, y]) =>
        x > 6 &&
        y > 6 &&
        x < width - 6 &&
        y < height - 6 &&
        icons.every((icon) => Math.hypot(x - icon[0], y - icon[1]) >= CLEARANCE_PX),
    )
    .map((at) => ({ at, uses: 0, next: [] }))

  for (let i = 0; i < corners.length; i += 1) {
    const one = corners[i]
    for (let j = i + 1; j < corners.length; j += 1) {
      const two = corners[j]
      if (!isSegmentClear(one.at, two.at, icons)) continue
      const length = Math.hypot(one.at[0] - two.at[0], one.at[1] - two.at[1])
      one.next.push([two, length])
      two.next.push([one, length])
    }
  }
  return corners
}

/** Shortest detour around obstructing icons via Dijkstra over visibility corners, or `null`. */
export function findDetour(
  a: PixelPoint,
  b: PixelPoint,
  icons: readonly PixelPoint[],
  corners: readonly DetourCorner[],
): readonly PixelPoint[] | null {
  const measure = (corner: DetourCorner, end: PixelPoint): number =>
    isSegmentClear(corner.at, end, icons) ? Math.hypot(corner.at[0] - end[0], corner.at[1] - end[1]) : Infinity
  const cost = (corner: DetourCorner): number => CORNER_COST_PX + corner.uses * SHARED_CORNER_COST_PX

  const open = new Map<DetourCorner, { length: number; previous: DetourCorner | null }>(
    corners.map((corner) => [corner, { length: measure(corner, a) + cost(corner), previous: null }]),
  )
  const done = new Map<DetourCorner, { length: number; previous: DetourCorner | null }>()
  let best: { length: number; corner: DetourCorner | null } = { length: Infinity, corner: null }

  while (open.size > 0) {
    let corner: DetourCorner | null = null
    let entry: { length: number; previous: DetourCorner | null } = { length: Infinity, previous: null }
    for (const [other, value] of open) {
      if (value.length < entry.length) {
        corner = other
        entry = value
      }
    }
    if (corner === null || entry.length >= best.length) break
    open.delete(corner)
    done.set(corner, entry)
    const total = entry.length + measure(corner, b)
    if (total < best.length) best = { length: total, corner }
    for (const [next, length] of corner.next) {
      const known = open.get(next)
      const candidate = entry.length + length + cost(next)
      if (known && candidate < known.length) open.set(next, { length: candidate, previous: corner })
    }
  }

  const way: DetourCorner[] = []
  for (let current = best.corner; current !== null; current = done.get(current)?.previous ?? null) {
    way.unshift(current)
  }
  for (const node of way) node.uses += 1
  return way.length > 0 ? way.map((node) => node.at) : null
}

/** Format a polyline as an SVG path with rounded quadratic corners. */
export function roundCorners(points: readonly PixelPoint[]): string {
  if (points.length === 0) return ""
  let d = `M${points[0][0]} ${points[0][1]}`
  for (let i = 1; i < points.length - 1; i += 1) {
    const cut = (to: PixelPoint): PixelPoint =>
      moveTowards(
        points[i],
        to,
        Math.min(CORNER_RADIUS_PX, Math.hypot(to[0] - points[i][0], to[1] - points[i][1]) / 2),
      )
    const before = cut(points[i - 1])
    const after = cut(points[i + 1])
    d += `L${before[0]} ${before[1]}Q${points[i][0]} ${points[i][1]} ${after[0]} ${after[1]}`
  }
  const last = points[points.length - 1]
  return `${d}L${last[0]} ${last[1]}`
}

/** Compute routed SVG paths for every non-`listOnly` tools-level connection. */
export function computeToolRoutes(
  centers: ReadonlyMap<string, PixelPoint>,
  edges: readonly MapConnection[],
  bounds: readonly [number, number],
): readonly ToolRoute[] {
  const corners = buildDetours([...centers.values()], bounds)
  const usedBends = new Map<string, number[]>()
  const routes: ToolRoute[] = []

  edges.forEach((edge, edgeIndex) => {
    if (edge.listOnly) return
    const a = centers.get(edge.from)
    const b = centers.get(edge.to)
    if (!a || !b) return
    const key = [edge.from, edge.to].sort().join(" ")
    const [p, q] = edge.from < edge.to ? [a, b] : [b, a]
    const length = Math.hypot(q[0] - p[0], q[1] - p[1])
    const icons = [...centers].filter(([id]) => id !== edge.from && id !== edge.to).map(([, center]) => center)
    const used = usedBends.get(key) ?? []
    const normal: PixelPoint = length === 0 ? [0, -1] : [-(q[1] - p[1]) / length, (q[0] - p[0]) / length]
    const arc = findArc(a, b, icons, normal, used)
    const way = arc ? [arc.control] : (findDetour(a, b, icons, corners) ?? [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]])
    const start = moveTowards(a, way[0], NODE_RADIUS_PX)
    const end = moveTowards(b, way[way.length - 1], NODE_RADIUS_PX)
    if (arc) usedBends.set(key, [...used, arc.bend])
    const points: readonly PixelPoint[] = arc ? arc.points : [start, ...way, end]
    const d = arc
      ? `M${start[0]} ${start[1]}Q${arc.control[0]} ${arc.control[1]} ${end[0]} ${end[1]}`
      : roundCorners(points)
    routes.push({ edgeIndex, edge, d, points })
  })

  return routes
}

/** Place numbered badges along visible filtered tool routes without overlapping icons or names. */
export function computeNumberPositions(
  centers: ReadonlyMap<string, PixelPoint>,
  routes: readonly ToolRoute[],
  visibleRouteIndices: ReadonlySet<number>,
): ReadonlyMap<number, PixelPoint> {
  const spots: Array<{ readonly at: PixelPoint; readonly gap: number }> = [...centers.values()].map((at) => ({
    at,
    gap: CLEARANCE_PX,
  }))
  const named: PixelPoint[] = []
  for (const route of routes) {
    if (!visibleRouteIndices.has(route.edgeIndex)) continue
    const fromCenter = centers.get(route.edge.from)
    const toCenter = centers.get(route.edge.to)
    if (fromCenter) named.push(fromCenter)
    if (toCenter) named.push(toCenter)
  }
  const isOnName = ([x, y]: PixelPoint): boolean =>
    named.some(([nx, ny]) => Math.abs(x - nx) < NAME_BOX_PX.halfWidth && y > ny + NAME_BOX_PX.top && y < ny + NAME_BOX_PX.bottom)

  const positions = new Map<number, PixelPoint>()
  for (const route of routes) {
    if (!visibleRouteIndices.has(route.edgeIndex)) continue
    const candidates = NUMBER_SPOTS.map((t) => pointAlong(route.points, t))
    const isFree = (p: PixelPoint): boolean => spots.every((s) => Math.hypot(p[0] - s.at[0], p[1] - s.at[1]) >= s.gap)
    const chosen = candidates.find((p) => isFree(p) && !isOnName(p)) ?? candidates.find(isFree) ?? candidates[0]
    spots.push({ at: chosen, gap: NUMBER_GAP_PX })
    positions.set(route.edgeIndex, chosen)
  }
  return positions
}
