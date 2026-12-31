import type { LayerLens, LayerSnapshot } from "./layer-types.js"

export type {
  ConnectionLayerEntry,
  LayerDetail,
  LayerEntry,
  LayerLens,
  LayerLensEdge,
  LayerSnapshot,
  LayerState,
  LayerStatus,
} from "./layer-types.js"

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

/** Fixed allowlist of public tools-level view identifiers (`"all"` is the default Overview). */
export type PublicViewId = "all" | "turn" | "requirements" | "batch" | "ops" | "checks" | "logs"

/** Public view identifiers permitted on individual `PUBLIC_INTERFACES` entries (excludes `"all"`). */
export type PublicInterfaceViewId = Exclude<PublicViewId, "all">

/** The seven connection types of the optional machines/topology level. */
export type TopologyLinkType = "vpn" | "http" | "git" | "ssh" | "net" | "dns" | "file"

/** Strict public interface record: `from`, `to`, `type`, optional recommended `settings`, and optional public `views`. */
export interface PublicInterface {
  readonly from: PublicPartId
  readonly to: PublicPartId
  readonly type: PublicInterfaceType
  readonly settings?: readonly MapSetting[]
  readonly views?: readonly PublicInterfaceViewId[]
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

/** A single value of a setting. */
export type MapSettingValue = string | number | boolean

/** Where a setting stands: a key in a settings file, or an environment variable. */
export type MapSettingPlace =
  | { readonly file: string; readonly key: readonly string[]; readonly env?: undefined }
  | { readonly env: string; readonly file?: undefined; readonly key?: undefined }

/**
 * A setting that a connection needs. In the public map the value is the recommended one, in the
 * personal extension the actual one. A secret has no value.
 */
export type MapSetting = MapSettingPlace &
  (
    | { readonly value: MapSettingValue; readonly secret?: undefined }
    | { readonly "secret": true; readonly value?: undefined }
  )

/** Connection between two parts on the tools level (public entries carry only `from`, `to`, `type`). */
export interface MapConnection {
  readonly from: string
  readonly to: string
  readonly type: string
  readonly at?: string
  readonly what?: string
  /** The files that prove the connection, as `<root>:<path>`. A text is a note for readers and is not checked. */
  readonly src?: string | readonly string[]
  /** A text that one file in `src` contains. */
  readonly proof?: string
  readonly settings?: readonly MapSetting[]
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

/** A shared library with the tools that use it at runtime. */
export interface MapLibraryInfo {
  readonly what?: string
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

/** Part of an overlay. Without a name the id is shown, without a scope a new part is personal. */
export type MapOverlayPart = Omit<MapPart, "name" | "scope"> & Partial<Pick<MapPart, "name" | "scope">>

/** Partial private or user overlay merged on top of the public base map. */
export interface MapOverlay {
  /** The folders that `src` names, by their name. */
  readonly roots?: Readonly<Record<string, string>>
  readonly readOn?: string
  readonly docsBase?: string
  readonly tools?: {
    readonly size?: GridPoint
    readonly zones?: readonly MapZone[]
    readonly groups?: readonly MapGroup[]
    readonly types?: Readonly<Record<string, string>>
    readonly views?: readonly MapView[]
    readonly components?: readonly MapOverlayPart[]
    readonly interfaces?: readonly MapConnection[]
    readonly partOverrides?: Readonly<Record<string, Partial<Omit<MapPart, "id">>>>
    readonly libraries?: Readonly<Record<string, MapLibraryInfo>>
  }
  readonly topology?: TopologyLevel
}

/** The answer to one request for a file: its text, or why there is none. */
export type ConnectionFile =
  | { readonly state: "read"; readonly text: string }
  | { readonly state: "missing" }
  | { readonly state: "folder-missing" }
  | { readonly state: "unreadable" }

/**
 * What the caller knows about the machine. This library opens no file and no network connection:
 * `readConnectionData` of `@cmoniq/cmoniq-config` returns an object of this form.
 */
export interface ConnectionData {
  readonly installedTools: readonly string[]
  readonly machineAddresses: readonly string[]
  readonly env: Readonly<Record<string, string | undefined>>
  /** The personal extension. `map` has the form of `MapOverlay`, or is `null` when it is not loaded. */
  readonly extension: {
    readonly state: string
    readonly map: Readonly<Record<string, unknown>> | null
    readonly reason?: string
  }
  /** Read a file below `folder`, or below the config root of the user when there is no `folder`. */
  readonly readFile: (path: string, folder?: string) => ConnectionFile
}

/** Where the other end of a connection is, seen from this machine. */
export type ConnectionPlace = "here" | "elsewhere" | "not-installed"

/** A connection of the map with its place on this machine. */
export interface PlacedConnection extends MapConnection {
  readonly place: ConnectionPlace
  /** Set when the public map recommends the connection and its settings are not in effect here. */
  readonly recommended?: true
}

/** Every connection and every library of the public map and of the personal extension. */
export interface ConnectionMap {
  readonly connections: readonly PlacedConnection[]
  readonly libraries: Readonly<Record<string, MapLibraryInfo>>
}

/** The result of the check of one connection. */
export type ConnectionResult =
  | "wrong"
  | "elsewhere"
  | "not-checkable"
  | "not-installed"
  | "unproven"
  | "differs"
  | "proposed"
  | "proven"

/** The recommended and the actual value of one setting. `actual` is `null` when nothing is set. */
export interface ConnectionValue {
  readonly setting: string
  readonly recommended: MapSettingValue
  readonly actual: MapSettingValue | null
}

/** One connection with the result of its check, and what the user can do about it. */
export interface CheckedConnection {
  readonly from: string
  readonly to: string
  readonly type: string
  readonly result: ConnectionResult
  /** The address of the other machine, for `elsewhere`. */
  readonly address?: string
  /** For `differs` and `proposed`. A secret never stands here. */
  readonly values?: readonly ConnectionValue[]
  readonly reason?: string
  readonly wayOut?: string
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
  readonly lens: LayerLens | null
  readonly search: string
  readonly allNames: boolean
  readonly issuesOnly: boolean
  readonly types: readonly string[]
  readonly activeLayers: readonly string[]
}

/** Link resolved by a host tool for opening a selected part's own cockpit or surface. */
export interface PartLinkSpec {
  readonly href: string
  readonly label?: string
}

/** Options accepted by `mountMap()`. */
export interface RenderMapOptions {
  /** Initial level (`"machines"` when topology exists and requested, else `"tools"`). */
  readonly initialLevel?: MapLevelId
  /** Optional host callback mapping a part or machine node to a local brand-mark image URL. */
  readonly resolveMark?: (item: Pick<MapPart, "id" | "mark" | "icon" | "scope">) => string | null | undefined
  /** Optional host callback resolving a relative `docs` path to a full URL. */
  readonly resolveDocs?: (docsPath: string) => string
  /** Optional host callback resolving a live cockpit or tool link for a selected part. */
  readonly resolvePartLink?: (part: MapPart) => PartLinkSpec | null | undefined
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
