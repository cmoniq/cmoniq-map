/** Severity state of a single part within a runtime layer. */
export type LayerState = "ok" | "attention" | "failed"

/** Lifecycle status of an entire runtime layer (never blocks initial map draw). */
export type LayerStatus = "loading" | "ready" | "unavailable"

/** One directed connection included in a layer-supplied focus lens, with an optional step label. */
export interface LayerLensEdge {
  readonly from: string
  readonly to: string
  readonly type: string
  /** Optional short ordered step marker (e.g. `1`, `"2a"`) rendered on the focused line and row. */
  readonly step?: string | number
}

/**
 * Generic focus lens supplied by a runtime layer (or passed to `MapController.select()`).
 *
 * Narrows the tools-level canvas to the named edges and participating parts while keeping
 * badges and connection marks from all active ready layers live.
 */
export interface LayerLens {
  readonly id: string
  readonly title: string
  readonly note?: string
  readonly edges: readonly LayerLensEdge[]
  /** Optional extra part IDs to keep highlighted even when no lens edge touches them. */
  readonly parts?: readonly string[]
}

/** Optional detail item displayed only in the side panel (e.g. outdated requirement check). */
export interface LayerDetail {
  readonly label: string
  readonly text: string
  readonly state?: LayerState
  readonly link?: string
  /** Optional focus lens that narrows the tools-level canvas to a specific edge subset when toggled. */
  readonly lens?: LayerLens
}

/** Runtime layer entry for one part (never stored in a static map library). */
export interface LayerEntry {
  readonly part: string
  readonly state: LayerState
  readonly text: string
  readonly link?: string
  readonly details?: readonly LayerDetail[]
}

/** Runtime layer entry for one connection of the tools level, named by its two parts and its type. */
export interface ConnectionLayerEntry {
  readonly from: string
  readonly to: string
  readonly type: string
  readonly state: LayerState
  readonly text: string
}

/** Complete snapshot of one runtime layer pushed by a host tool. */
export interface LayerSnapshot {
  readonly id: string
  readonly name: string
  readonly status: LayerStatus
  readonly checkedAt?: string
  readonly startedAtMs?: number
  readonly timeoutMs?: number
  readonly reason?: string
  readonly entries: readonly LayerEntry[]
  readonly connections?: readonly ConnectionLayerEntry[]
  /** Optional top-level focus lenses exposed in the map controls bar while this layer is active and ready. */
  readonly lenses?: readonly LayerLens[]
}
