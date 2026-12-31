import { placeElement } from "./dom-elements.js"
import { collectConnectionLayerEntries, findWorstLayerState, LAYER_STATE_META, LAYER_STATE_ORDER } from "./layers.js"
import { collectLensEdgeStep, matchesLensEdge } from "./lens.js"
import type { LineEntry } from "./render-canvas.js"
import { computeNumberPositions, type PixelPoint, type ToolRoute } from "./route-lines.js"
import type { LayerLens, LayerSnapshot, MapConnection } from "./types.js"

export interface LineLabelsInput {
  readonly lines: readonly LineEntry<MapConnection>[]
  readonly centers: ReadonlyMap<string, PixelPoint>
  readonly routes: readonly ToolRoute[]
  readonly layerStore: ReadonlyMap<string, LayerSnapshot>
  readonly activeLayers: ReadonlySet<string>
  /** Whether the user narrowed the map; only then do the lines carry their number. */
  readonly filtered: boolean
  readonly isShown: (edge: MapConnection) => boolean
  /** Optional active focus lens supplying step ordering and explicit step markers. */
  readonly lens?: LayerLens | null
}

/** Writes the number (or lens step) and the sign of the worst layer mark on every line that has one, and places both. */
export function placeLineLabels(input: LineLabelsInput): void {
  const { lines, centers, routes, layerStore, activeLayers, filtered, isShown, lens = null } = input
  const orderedLines =
    lens === null
      ? lines
      : [...lines].sort((a, b) => {
          const rankA = lens.edges.findIndex((candidate) => matchesLensEdge(candidate, a.edge))
          const rankB = lens.edges.findIndex((candidate) => matchesLensEdge(candidate, b.edge))
          const safeA = rankA >= 0 ? rankA : Number.MAX_SAFE_INTEGER
          const safeB = rankB >= 0 ? rankB : Number.MAX_SAFE_INTEGER
          return safeA - safeB || a.edgeIndex - b.edgeIndex
        })

  const visibleIndices = new Set<number>()
  let count = 0
  for (const line of orderedLines) {
    const marks = collectConnectionLayerEntries(layerStore, activeLayers, line.edge)
    const worst = findWorstLayerState(marks.map(({ entry }) => entry.state))
    const shown = (filtered || worst !== null) && isShown(line.edge)
    if (line.label) line.label.hidden = !shown
    if (!shown) continue
    visibleIndices.add(line.edgeIndex)
    if (!line.label) continue
    const explicitStep = lens !== null ? collectLensEdgeStep(lens, line.edge) : null
    const number = filtered ? (explicitStep ?? String(++count)) : ""
    const sign = worst === null ? "" : LAYER_STATE_META[worst].sign
    line.label.textContent = [number, sign].filter(Boolean).join(" ")
    for (const layerState of LAYER_STATE_ORDER) line.label.classList.toggle(`is-${layerState}`, layerState === worst)
  }
  const positions = computeNumberPositions(centers, routes, visibleIndices)
  for (const line of lines) {
    const position = positions.get(line.edgeIndex)
    if (position && line.label) placeElement(line.label, position[0], position[1])
  }
}
