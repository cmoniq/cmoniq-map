/** Allowed Cmoniq tool and library identifiers in the fixed public allowlist. */
export type CmoniqToolId =
  | "benchhound"
  | "cmon-logging"
  | "cmoniq-config"
  | "cmoniq-map"
  | "converseal"
  | "ide-adapter"
  | "lockodile"
  | "quotapus"
  | "rattorney"
  | "redactor"
  | "reqcoon"
  | "reqflect"
  | "reqoncile"
  | "rizzler"
  | "rizzstructions"
  | "squirrelevant"
  | "taskybara"
  | "tracehound"
  | "wotter"

/** The five neutral parts allowed in public interface declarations. */
export type NeutralPartId = "user" | "agents" | "providers" | "registry" | "logs"

/** Fixed allowlist of part identifiers permitted in public interfaces. */
export type PublicPartId = CmoniqToolId | NeutralPartId

/** The seven connection types of the tools-level interface map. */
export type PublicInterfaceType = "hook" | "mcp" | "http" | "cli" | "file" | "git" | "net"

/** The seven connection types of the optional machines/topology level. */
export type TopologyLinkType = "vpn" | "http" | "git" | "ssh" | "net" | "dns" | "file"

/** Strict public interface record: only `from`, `to`, and `type` are allowed. */
export interface PublicInterface {
  readonly from: PublicPartId
  readonly to: PublicPartId
  readonly type: PublicInterfaceType
}

/** Origin scope used to tint nodes, boxes, and legend swatches. */
export type MapScope = "cmoniq" | "personal" | "outside"

/** Grid coordinates `[column, row]` on the tools level. */
export type GridPoint = readonly [number, number]

/** Zone bounding rectangle `[x, y, width, height]` in grid units. */
export type GridFrame = readonly [number, number, number, number]

/** Zone on the tools level (optionally framed with a heading and icon). */
export interface MapZone {
  readonly id: string
  readonly name: string
  readonly icon?: string
  readonly frame?: GridFrame
}

/** Horizontal group label inside a framed zone on the tools level. */
export interface MapGroup {
  readonly id: string
  readonly zone: string
  readonly name: string
  readonly y: number
}

/** Part (component) on the tools level. Private overlays may omit `pos` for automatic placement. */
export interface MapPart {
  readonly id: string
  readonly name: string
  readonly scope: MapScope
  readonly zone?: string
  readonly group?: string
  readonly pos?: GridPoint
  readonly mark?: string
  readonly icon?: string
  readonly what?: string
  readonly at?: string
  readonly docs?: string
  readonly project?: string
  readonly health?: readonly string[]
}

/** Connection between two parts on the tools level (public entries carry only `from`, `to`, `type`). */
export interface MapConnection {
  readonly from: string
  readonly to: string
  readonly type: string
  readonly at?: string
  readonly what?: string
  readonly src?: string
  readonly views?: readonly string[]
  readonly listOnly?: boolean
}

/** Optional filtered view of the tools level (e.g. overview, turn, logs). */
export interface MapView {
  readonly id: string
  readonly name: string
  readonly note?: string
  readonly without?: readonly string[]
}

/** Optional library note displayed below a full map. */
export interface MapLibraryInfo {
  readonly what: string
  readonly usedBy: readonly string[]
}

/** Tools and services level of a map document. */
export interface ToolsLevel {
  readonly size?: GridPoint
  readonly zones: readonly MapZone[]
  readonly groups?: readonly MapGroup[]
  readonly types: Readonly<Record<string, string>>
  readonly views?: readonly MapView[]
  readonly components: readonly MapPart[]
  readonly interfaces: readonly MapConnection[]
  readonly libraries?: Readonly<Record<string, MapLibraryInfo>>
}

/** Zone on the optional machines/topology level. */
export interface TopologyZone {
  readonly id: string
  readonly name: string
  readonly icon?: string
}

/** Machine or platform node on the optional topology level. */
export interface TopologyNode {
  readonly id: string
  readonly zone: string
  readonly scope: MapScope
  readonly name: string
  readonly what?: string
  readonly at?: string
  readonly runs?: readonly string[]
  readonly docs?: string
  readonly mark?: string
  readonly icon?: string
  readonly members?: string | readonly string[]
  readonly health?: readonly string[]
}

/** Directed link between two machines/platforms on the optional topology level. */
export interface TopologyLink {
  readonly from: string
  readonly to: string
  readonly type: string
  readonly label?: string
  readonly at?: string
  readonly what?: string
  readonly src?: string
  readonly listOnly?: boolean
}

/** Optional machines and platforms level (primarily supplied by private overlays). */
export interface TopologyLevel {
  readonly columns: readonly (readonly string[])[]
  readonly zones: readonly TopologyZone[]
  readonly types: Readonly<Record<string, string>>
  readonly nodes: readonly TopologyNode[]
  readonly links: readonly TopologyLink[]
}

/** Complete map document consumed by layout, preparation, and rendering. */
export interface MapDocument {
  readonly version?: number
  readonly readOn?: string
  readonly docsBase?: string
  readonly tools: ToolsLevel
  readonly topology?: TopologyLevel
}

/** Partial private or user overlay merged on top of the public base map. */
export interface MapOverlay {
  readonly readOn?: string
  readonly docsBase?: string
  readonly tools?: {
    readonly size?: GridPoint
    readonly zones?: readonly MapZone[]
    readonly groups?: readonly MapGroup[]
    readonly types?: Readonly<Record<string, string>>
    readonly views?: readonly MapView[]
    readonly components?: readonly MapPart[]
    readonly interfaces?: readonly MapConnection[]
    readonly partOverrides?: Readonly<Record<string, Partial<Omit<MapPart, "id">>>>
    readonly libraries?: Readonly<Record<string, MapLibraryInfo>>
  }
  readonly topology?: TopologyLevel
}

/** Severity state of a single part within a runtime layer. */
export type LayerState = "ok" | "attention" | "failed"

/** Lifecycle status of an entire runtime layer (never blocks initial map draw). */
export type LayerStatus = "loading" | "ready" | "unavailable"

/** Optional detail item displayed only in the side panel (e.g. outdated requirement check). */
export interface LayerDetail {
  readonly label: string
  readonly text: string
  readonly state?: LayerState
  readonly link?: string
}

/** Runtime layer entry for one part (never stored in a static map library). */
export interface LayerEntry {
  readonly part: string
  readonly state: LayerState
  readonly text: string
  readonly link?: string
  readonly details?: readonly LayerDetail[]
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
}

/** Structured warning emitted when preparing or rendering a map (e.g. skipped unknown types). */
export interface MapWarning {
  readonly kind: "unknown-type" | "missing-endpoint"
  readonly level: "tools" | "topology"
  readonly type?: string
  readonly count: number
  readonly message: string
}

/** Which map level is currently active. */
export type MapLevelId = "tools" | "machines"

/** Interactive UI state exposed by `MapController.getState()`. */
export interface MapSelectionState {
  readonly level: MapLevelId
  readonly view: string
  readonly component: string | null
  readonly machine: string | null
  readonly search: string
  readonly allNames: boolean
  readonly activeLayers: readonly string[]
}

/** Options accepted by `mountMap()`. */
export interface RenderMapOptions {
  /** Initial level (`"machines"` when topology exists and requested, else `"tools"`). */
  readonly initialLevel?: MapLevelId
  /** Optional host callback mapping a part or machine node to a local brand-mark image URL. */
  readonly resolveMark?: (item: Pick<MapPart, "id" | "mark" | "icon" | "scope">) => string | null | undefined
  /** Optional host callback resolving a relative `docs` path to a full URL. */
  readonly resolveDocs?: (docsPath: string) => string
  /** Initial runtime layers pushed on mount (may start in `"loading"` state). */
  readonly initialLayers?: readonly LayerSnapshot[]
  /** Layer IDs switched on initially (defaults to all `initialLayers` IDs). */
  readonly activeLayers?: readonly string[]
  /** Structured warnings produced by `prepareMapForRender()` (e.g. skipped unknown types). */
  readonly warnings?: readonly MapWarning[]
  /** Whether to show the built-in controls bar (default `true`). */
  readonly showControls?: boolean
  /** Whether to show the built-in legend key below the stage (default `true`). */
  readonly showKey?: boolean
  /** Optional callback fired when selection changes. */
  readonly onSelect?: (state: MapSelectionState) => void
}

/** Controller returned by `mountMap()` for updating layers, map data, or tearing down listeners. */
export interface MapController {
  setLayer(snapshot: LayerSnapshot): void
  removeLayer(layerId: string): void
  setActiveLayers(layerIds: readonly string[]): void
  updateMap(map: MapDocument, warnings?: readonly MapWarning[]): void
  select(change: Partial<Omit<MapSelectionState, "activeLayers">>): void
  redraw(): void
  getState(): MapSelectionState
  getWarnings(): readonly MapWarning[]
  destroy(): void
}
