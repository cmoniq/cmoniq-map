import { cloneLayerLens } from "./lens.js"
import type {
  ConnectionLayerEntry,
  LayerDetail,
  LayerEntry,
  LayerSnapshot,
  LayerState,
  MapConnection,
  MapPart,
} from "./types.js"

/**
 * Default time budget (ms) for a single host layer request before it is marked unavailable.
 *
 * Set to 10 000 ms so local status/summary commands (~6-7 s on cold runs) finish normally
 * without holding up initial map rendering, while a hung layer fails closed to "not available".
 */
export const DEFAULT_LAYER_TIMEOUT_MS = 10_000

/** Default background refresh cadence (seconds) when a host polls layers. */
export const DEFAULT_LAYER_POLL_SECONDS = 60

/** Ordered severity scale from healthiest to most severe. */
export const LAYER_STATE_ORDER: readonly LayerState[] = Object.freeze(["ok", "attention", "failed"])

/** Visual shape-and-sign metadata for each layer state (never colour alone). */
export const LAYER_STATE_META: Readonly<Record<LayerState, { readonly name: string; readonly sign: string }>> =
  Object.freeze({
    ok: Object.freeze({ name: "In order", sign: "✓" }),
    attention: Object.freeze({ name: "Needs attention", sign: "!" }),
    failed: Object.freeze({ name: "Failed", sign: "×" }),
  })

/** Accessible sign shown when a layer is unavailable. */
export const LAYER_UNAVAILABLE_SIGN = "–"

export interface PartLayerRecord {
  readonly layerId: string
  readonly layerName: string
  readonly entry: LayerEntry
}

export interface ConnectionLayerRecord {
  readonly layerName: string
  readonly entry: ConnectionLayerEntry
}

/** Create an in-memory layer store populated with optional initial snapshots. */
export function createLayerStore(initialLayers: readonly LayerSnapshot[] = []): Map<string, LayerSnapshot> {
  const store = new Map<string, LayerSnapshot>()
  for (const snapshot of initialLayers) {
    applyLayerSnapshot(store, snapshot)
  }
  return store
}

function cloneLayerDetail(detail: LayerDetail): LayerDetail {
  return {
    ...detail,
    ...(detail.lens !== undefined ? { lens: cloneLayerLens(detail.lens) } : {}),
  }
}

function cloneLayerEntry(entry: LayerEntry): LayerEntry {
  return {
    ...entry,
    ...(entry.details !== undefined ? { details: entry.details.map(cloneLayerDetail) } : {}),
  }
}

/**
 * Mark a layer as loading and immediately discard any previous entries so stale results
 * can never appear healthy while a refresh is in flight.
 */
export function beginLayerLoad(
  store: Map<string, LayerSnapshot>,
  options: {
    readonly id: string
    readonly name: string
    readonly startedAtMs: number
    readonly timeoutMs?: number
  },
): LayerSnapshot {
  const snapshot: LayerSnapshot = {
    id: options.id,
    name: options.name,
    status: "loading",
    startedAtMs: options.startedAtMs,
    timeoutMs: options.timeoutMs ?? DEFAULT_LAYER_TIMEOUT_MS,
    entries: [],
    connections: [],
    lenses: [],
  }
  store.set(options.id, snapshot)
  return snapshot
}

/**
 * Record a layer snapshot. Any non-ready layer has its entries, connections, and lenses cleared
 * so an unavailable or loading layer can never paint healthy badges or stale focus lenses.
 */
export function applyLayerSnapshot(store: Map<string, LayerSnapshot>, snapshot: LayerSnapshot): LayerSnapshot {
  const normalized: LayerSnapshot =
    snapshot.status === "ready"
      ? {
          ...snapshot,
          timeoutMs: snapshot.timeoutMs ?? DEFAULT_LAYER_TIMEOUT_MS,
          entries: snapshot.entries.map(cloneLayerEntry),
          connections: (snapshot.connections ?? []).map((entry) => ({ ...entry })),
          ...(snapshot.lenses !== undefined ? { lenses: snapshot.lenses.map(cloneLayerLens) } : {}),
        }
      : {
          ...snapshot,
          timeoutMs: snapshot.timeoutMs ?? DEFAULT_LAYER_TIMEOUT_MS,
          entries: [],
          connections: [],
          lenses: [],
        }
  store.set(normalized.id, normalized)
  return normalized
}

/** Mark a layer unavailable with an explicit reason and empty entries. */
export function markLayerUnavailable(
  store: Map<string, LayerSnapshot>,
  id: string,
  reason: string,
  name?: string,
): LayerSnapshot {
  const existing = store.get(id)
  const snapshot: LayerSnapshot = {
    id,
    name: name ?? existing?.name ?? id,
    status: "unavailable",
    reason,
    timeoutMs: existing?.timeoutMs ?? DEFAULT_LAYER_TIMEOUT_MS,
    entries: [],
    connections: [],
    lenses: [],
  }
  store.set(id, snapshot)
  return snapshot
}

/**
 * Transition any `"loading"` layer whose elapsed duration has reached its `timeoutMs`
 * budget to `"unavailable"` (clearing entries). Returns the IDs of expired layers.
 */
export function expireTimedOutLayers(store: Map<string, LayerSnapshot>, nowMs: number): readonly string[] {
  const expired: string[] = []
  for (const [id, layer] of store) {
    if (layer.status !== "loading" || layer.startedAtMs === undefined) continue
    const limit = layer.timeoutMs ?? DEFAULT_LAYER_TIMEOUT_MS
    if (nowMs - layer.startedAtMs >= limit) {
      store.set(id, {
        id: layer.id,
        name: layer.name,
        status: "unavailable",
        timeoutMs: limit,
        reason: `Timed out after ${limit} ms`,
        entries: [],
        connections: [],
        lenses: [],
      })
      expired.push(id)
    }
  }
  return expired
}

/**
 * Collect all ready layer entries targeting `part` across the active layer set.
 *
 * Accepts either a plain part ID or a `MapPart` (matching both `part.id` and optional
 * `part.project` without duplicating entries when `part.id === part.project`).
 */
export function collectPartLayerEntries(
  store: ReadonlyMap<string, LayerSnapshot>,
  activeLayerIds: ReadonlySet<string>,
  part: string | Pick<MapPart, "id" | "project">,
): readonly PartLayerRecord[] {
  const partId = typeof part === "string" ? part : part.id
  const projectId = typeof part === "string" ? undefined : part.project
  const records: PartLayerRecord[] = []
  for (const [layerId, layer] of store) {
    if (!activeLayerIds.has(layerId) || layer.status !== "ready") continue
    const seen = new Set<LayerEntry>()
    for (const entry of layer.entries) {
      const matchesId = entry.part === partId
      const matchesProject = projectId !== undefined && projectId !== partId && entry.part === projectId
      if ((matchesId || matchesProject) && !seen.has(entry)) {
        seen.add(entry)
        records.push({ layerId, layerName: layer.name, entry })
      }
    }
  }
  return records
}

/** Collect all ready layer entries for one connection across the active layer set. */
export function collectConnectionLayerEntries(
  store: ReadonlyMap<string, LayerSnapshot>,
  activeLayerIds: ReadonlySet<string>,
  connection: Pick<MapConnection, "from" | "to" | "type">,
): readonly ConnectionLayerRecord[] {
  const records: ConnectionLayerRecord[] = []
  for (const [layerId, layer] of store) {
    if (!activeLayerIds.has(layerId) || layer.status !== "ready") continue
    for (const entry of layer.connections ?? []) {
      const isSame = entry.from === connection.from && entry.to === connection.to && entry.type === connection.type
      if (isSame) records.push({ layerName: layer.name, entry })
    }
  }
  return records
}

/** Return the most severe state among `states`, or `null` when none apply. */
export function findWorstLayerState(states: readonly LayerState[]): LayerState | null {
  for (let index = LAYER_STATE_ORDER.length - 1; index >= 0; index -= 1) {
    const candidate = LAYER_STATE_ORDER[index]
    if (states.includes(candidate)) return candidate
  }
  return null
}

/** Return active layers whose status is `"unavailable"`. */
export function listUnavailableLayers(
  store: ReadonlyMap<string, LayerSnapshot>,
  activeLayerIds: ReadonlySet<string>,
): readonly LayerSnapshot[] {
  const result: LayerSnapshot[] = []
  for (const [layerId, layer] of store) {
    if (activeLayerIds.has(layerId) && layer.status === "unavailable") {
      result.push(layer)
    }
  }
  return result
}

/** Return active layers whose status is `"loading"`. */
export function listLoadingLayers(
  store: ReadonlyMap<string, LayerSnapshot>,
  activeLayerIds: ReadonlySet<string>,
): readonly LayerSnapshot[] {
  const result: LayerSnapshot[] = []
  for (const [layerId, layer] of store) {
    if (activeLayerIds.has(layerId) && layer.status === "loading") {
      result.push(layer)
    }
  }
  return result
}
