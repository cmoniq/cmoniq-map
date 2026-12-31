import type { LayerLens, LayerLensEdge, LayerSnapshot, MapConnection } from "./types.js"

/** A top-level lens advertised by one active, ready runtime layer. */
export interface ActiveLayerLens {
  readonly layerId: string
  readonly layerName: string
  readonly lens: LayerLens
}

/** Return an immutable copy of a `LayerLens` so snapshot normalization never aliases caller arrays. */
export function cloneLayerLens(lens: LayerLens): LayerLens {
  return {
    id: lens.id,
    title: lens.title,
    ...(lens.note !== undefined ? { note: lens.note } : {}),
    edges: lens.edges.map((edge) => ({
      from: edge.from,
      to: edge.to,
      type: edge.type,
      ...(edge.step !== undefined ? { step: edge.step } : {}),
    })),
    ...(lens.parts !== undefined ? { parts: [...lens.parts] } : {}),
  }
}

/** Return true when `lensEdge` matches the directed connection triple `(from, to, type)`. */
export function matchesLensEdge(
  lensEdge: Pick<LayerLensEdge, "from" | "to" | "type">,
  connection: Pick<MapConnection, "from" | "to" | "type">,
): boolean {
  return lensEdge.from === connection.from && lensEdge.to === connection.to && lensEdge.type === connection.type
}

/** Return true when `connection` belongs to `lens.edges`. */
export function isEdgeInLens(lens: LayerLens, connection: Pick<MapConnection, "from" | "to" | "type">): boolean {
  return lens.edges.some((edge) => matchesLensEdge(edge, connection))
}

/**
 * Format the explicit step label(s) for `connection` within `lens`, or `null` when matching
 * entries omit `step` (allowing callers to fall back to sequential numbering).
 */
export function collectLensEdgeStep(
  lens: LayerLens,
  connection: Pick<MapConnection, "from" | "to" | "type">,
): string | null {
  const steps: string[] = []
  for (const edge of lens.edges) {
    if (!matchesLensEdge(edge, connection) || edge.step === undefined) continue
    const label = String(edge.step).trim()
    if (label.length > 0 && !steps.includes(label)) steps.push(label)
  }
  return steps.length > 0 ? steps.join(", ") : null
}

/** Order `edges` according to their first appearance in `lens.edges` (preserving original order for ties). */
export function orderEdgesForLens<E extends Pick<MapConnection, "from" | "to" | "type">>(
  lens: LayerLens,
  edges: readonly E[],
): readonly E[] {
  const rankOf = (edge: E): number => {
    const idx = lens.edges.findIndex((candidate) => matchesLensEdge(candidate, edge))
    return idx >= 0 ? idx : Number.MAX_SAFE_INTEGER
  }
  return edges
    .map((edge, originalIndex) => ({ edge, rank: rankOf(edge), originalIndex }))
    .sort((a, b) => a.rank - b.rank || a.originalIndex - b.originalIndex)
    .map((item) => item.edge)
}

/** Collect every part ID participating in `lens` (explicit `lens.parts` plus endpoints of `edges`). */
export function collectLensPartIds(
  lens: LayerLens,
  edges: readonly Pick<MapConnection, "from" | "to">[],
): ReadonlySet<string> {
  const parts = new Set<string>(lens.parts ?? [])
  for (const edge of edges) {
    parts.add(edge.from)
    parts.add(edge.to)
  }
  return parts
}

/** Collect top-level `lenses[]` advertised by all active, ready runtime layers. */
export function collectActiveLayerLenses(
  store: ReadonlyMap<string, LayerSnapshot>,
  activeLayerIds: ReadonlySet<string>,
): readonly ActiveLayerLens[] {
  const result: ActiveLayerLens[] = []
  for (const [layerId, layer] of store) {
    if (!activeLayerIds.has(layerId) || layer.status !== "ready") continue
    for (const lens of layer.lenses ?? []) {
      result.push({ layerId, layerName: layer.name, lens })
    }
  }
  return result
}

/** Return true when `layerId` is active, ready, and still exposes a lens matching `lensId`. */
export function layerOwnsLens(
  store: ReadonlyMap<string, LayerSnapshot>,
  activeLayerIds: ReadonlySet<string>,
  layerId: string,
  lensId: string,
): boolean {
  if (!activeLayerIds.has(layerId)) return false
  const layer = store.get(layerId)
  if (!layer || layer.status !== "ready") return false
  if ((layer.lenses ?? []).some((lens) => lens.id === lensId)) return true
  for (const entry of layer.entries) {
    if ((entry.details ?? []).some((detail) => detail.lens?.id === lensId)) return true
  }
  return false
}
