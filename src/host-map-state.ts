/**
 * Pure types, same-origin link normalization, preference persistence, and DOM status
 * helpers shared by `createHostMapController()`.
 */
import { createEl } from "./dom-elements.js"
import type {
  LayerDetail,
  LayerEntry,
  LayerLens,
  LayerSnapshot,
  MapDocument,
  MapSelectionState,
  MapWarning,
} from "./types.js"

/** Descriptor of one runtime layer advertised by a host tool's `GET /api/map`. */
export interface HostMapLayerDescriptor {
  readonly id: string
  readonly name: string
  readonly endpoint: string
  readonly timeoutMs?: number
  readonly defaultActive?: boolean
}

/** Structure payload returned by a host tool's `GET /api/map` endpoint. */
export interface HostMapPayload {
  readonly map: MapDocument
  readonly warnings?: readonly MapWarning[]
  readonly availableMarks?: readonly string[]
  readonly hasPrivateOverlay?: boolean
  readonly privateMapError?: string | null
  readonly layers?: readonly HostMapLayerDescriptor[]
}

/** Programmatic focus request supported by `HostMapController.focus()`. */
export interface HostMapFocusRequest extends Partial<Omit<MapSelectionState, "activeLayers">> {
  /** Layer IDs to switch on before focusing (e.g. `["reqcoon-workflows"]`). */
  readonly activateLayers?: readonly string[]
  /** Optional `LayerLens.id` to resolve once active layers report it. */
  readonly lensId?: string
}

/** Minimal storage contract matching `window.localStorage` for persisting user toggles. */
export interface HostMapStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Subset of map interaction state persisted per host UI. */
export interface PersistedMapPrefs {
  readonly activeLayers?: readonly string[]
  readonly view?: string
  readonly allNames?: boolean
}

/** Rewrite same-origin `<origin>/#...` links into SPA `#...` hashes so clicks stay in-page. */
export function normalizeSameOriginMapLink(href: string, origin?: string): string {
  if (typeof href !== "string" || href.length === 0) return href
  const resolvedOrigin = origin ?? ""
  if (!resolvedOrigin) return href
  const prefix = `${resolvedOrigin}/#`
  return href.startsWith(prefix) ? `#${href.slice(prefix.length)}` : href
}

function normalizeEntryLinks(entries: readonly LayerEntry[], origin: string): readonly LayerEntry[] {
  return entries.map((entry) => {
    const link = typeof entry.link === "string" ? normalizeSameOriginMapLink(entry.link, origin) : undefined
    const details: readonly LayerDetail[] | undefined = Array.isArray(entry.details)
      ? entry.details.map((detail) =>
          typeof detail.link === "string"
            ? { ...detail, link: normalizeSameOriginMapLink(detail.link, origin) }
            : detail,
        )
      : undefined
    return {
      ...entry,
      ...(link !== undefined ? { link } : {}),
      ...(details !== undefined ? { details } : {}),
    }
  })
}

/** Return a copy of `snapshot` with same-origin `#...` links normalized for SPA navigation. */
export function normalizeLayerSnapshotSameOriginLinks(snapshot: LayerSnapshot, origin?: string): LayerSnapshot {
  const resolvedOrigin = origin ?? ""
  if (!resolvedOrigin || snapshot.entries.length === 0) return snapshot
  return {
    ...snapshot,
    entries: normalizeEntryLinks(snapshot.entries, resolvedOrigin),
  }
}

/** Find a `LayerLens` by `lensId` across top-level `lenses[]` and per-part `details[].lens`. */
export function findLensInSnapshot(snapshot: LayerSnapshot, lensId: string): LayerLens | null {
  for (const lens of snapshot.lenses ?? []) {
    if (lens.id === lensId) return lens
  }
  for (const entry of snapshot.entries) {
    for (const detail of entry.details ?? []) {
      if (detail.lens?.id === lensId) return detail.lens
    }
  }
  return null
}

/** Read persisted host map layer/view preferences safely (returns `null` on missing or invalid JSON). */
export function readPersistedPrefs(
  storage: HostMapStorage | null | undefined,
  key: string | undefined,
): PersistedMapPrefs | null {
  if (!storage || !key) return null
  try {
    const raw = storage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null
    const record = parsed as Record<string, unknown>
    return {
      ...(Array.isArray(record["activeLayers"])
        ? { activeLayers: record["activeLayers"].filter((id): id is string => typeof id === "string" && id.length > 0) }
        : {}),
      ...(typeof record["view"] === "string" && record["view"].length > 0 ? { view: record["view"] } : {}),
      ...(typeof record["allNames"] === "boolean" ? { allNames: record["allNames"] } : {}),
    }
  } catch {
    return null
  }
}

/** Persist host map layer/view preferences safely (no-op when storage is blocked). */
export function writePersistedPrefs(
  storage: HostMapStorage | null | undefined,
  key: string | undefined,
  prefs: PersistedMapPrefs,
): void {
  if (!storage || !key) return
  try {
    storage.setItem(key, JSON.stringify(prefs))
  } catch {
    // Storage may be blocked in strict privacy modes.
  }
}

/** Compute a stable structural digest used to skip redundant `updateMap()` redraws. */
export function computeStructureDigest(payload: HostMapPayload): string {
  return JSON.stringify({
    map: payload.map,
    warnings: payload.warnings ?? [],
    availableMarks: payload.availableMarks ?? [],
  })
}

/** Update a host's `#map-meta` summary label with part/connection counts and overlay status. */
export function updateMetaReadout(metaEl: HTMLElement | null | undefined, payload: HostMapPayload): void {
  if (!metaEl || !payload.map?.tools) return
  const partCount = Array.isArray(payload.map.tools.components) ? payload.map.tools.components.length : 0
  const edgeCount = Array.isArray(payload.map.tools.interfaces) ? payload.map.tools.interfaces.length : 0
  const summary = `${partCount} ${partCount === 1 ? "part" : "parts"} · ${edgeCount} ${edgeCount === 1 ? "connection" : "connections"}`
  metaEl.textContent = payload.privateMapError ? `${summary} · private map unreadable` : summary
}

/** Render an accessible Ligne Claire error alert when the initial `/api/map` load fails. */
export function renderUnavailableFallback(mountEl: HTMLElement, message: string): void {
  const doc = mountEl.ownerDocument
  const box = createEl(doc, "div", { class: "lc-explain-box bad", role: "alert" }, [
    createEl(doc, "div", {}, [
      createEl(doc, "strong", { class: "lc-explain-label", text: "System map unavailable" }),
      createEl(doc, "p", { text: message }),
    ]),
  ])
  mountEl.replaceChildren(box)
}

/** Filter and normalize layer descriptors advertised by `GET /api/map`. */
export function normalizeHostLayerDescriptors(
  rawLayers: readonly HostMapLayerDescriptor[] | undefined,
  fallbackTimeoutMs: number,
): HostMapLayerDescriptor[] {
  if (!Array.isArray(rawLayers) || rawLayers.length === 0) return []
  return rawLayers
    .filter((item) => item && typeof item.id === "string" && typeof item.endpoint === "string")
    .map((item) => ({
      id: item.id,
      name: typeof item.name === "string" && item.name.length > 0 ? item.name : item.id,
      endpoint: item.endpoint,
      timeoutMs: typeof item.timeoutMs === "number" ? item.timeoutMs : fallbackTimeoutMs,
      defaultActive: item.defaultActive !== false,
    }))
}

/** Compute initial active layer IDs and placeholder snapshots from descriptors and saved prefs. */
export function buildInitialLayerPlan(
  descriptors: readonly HostMapLayerDescriptor[],
  persisted: PersistedMapPrefs | null,
  fallbackTimeoutMs: number,
  nowMs: number,
): { readonly activeIds: readonly string[]; readonly snapshots: readonly LayerSnapshot[] } {
  const knownIds = new Set(descriptors.map((d) => d.id))
  const persistedActive = (persisted?.activeLayers ?? []).filter((id) => knownIds.has(id))
  const defaultActive = descriptors.filter((d) => d.defaultActive !== false).map((d) => d.id)
  const activeIds =
    persistedActive.length > 0
      ? persistedActive
      : defaultActive.length > 0
        ? defaultActive
        : descriptors[0]
          ? [descriptors[0].id]
          : []
  const activeSet = new Set(activeIds)
  const snapshots: LayerSnapshot[] = descriptors.map((desc) =>
    activeSet.has(desc.id)
      ? {
          id: desc.id,
          name: desc.name,
          status: "loading",
          startedAtMs: nowMs,
          timeoutMs: desc.timeoutMs ?? fallbackTimeoutMs,
          entries: [],
        }
      : {
          id: desc.id,
          name: desc.name,
          status: "ready",
          timeoutMs: desc.timeoutMs ?? fallbackTimeoutMs,
          entries: [],
        },
  )
  return { activeIds, snapshots }
}
