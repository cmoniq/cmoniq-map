/**
 * Shared browser host controller for `@cmoniq/cmoniq-map`.
 *
 * Centralizes async layer loading, abort/timeout handling, structure-digest diffing,
 * same-origin `#...` link normalization, `localStorage` layer/view persistence, and
 * deferred programmatic focusing (`component`, `machine`, `view`, `lens`, `lensId`, `search`).
 *
 * Opens zero network connections and reads zero files itself: the host UI supplies
 * `loadMap` and `loadLayer` callbacks.
 */
import {
  buildInitialLayerPlan,
  computeStructureDigest,
  findLensInSnapshot,
  normalizeHostLayerDescriptors,
  normalizeLayerSnapshotSameOriginLinks,
  normalizeSameOriginMapLink,
  readPersistedPrefs,
  renderUnavailableFallback,
  updateMetaReadout,
  writePersistedPrefs,
  type HostMapFocusRequest,
  type HostMapLayerDescriptor,
  type HostMapPayload,
  type HostMapStorage,
} from "./host-map-state.js"
import { DEFAULT_LAYER_TIMEOUT_MS } from "./layers.js"
import { mountMap } from "./render-map.js"
import type {
  LayerSnapshot,
  MapController,
  MapLevelId,
  MapPart,
  MapSelectionState,
  RenderMapOptions,
} from "./types.js"

export {
  normalizeLayerSnapshotSameOriginLinks,
  normalizeSameOriginMapLink,
  type HostMapFocusRequest,
  type HostMapLayerDescriptor,
  type HostMapPayload,
  type HostMapStorage,
}

const DEFAULT_MARK_URL_PREFIX = "/assets/brands/mark-"

/** Configuration for `createHostMapController()`. */
export interface HostMapOptions {
  readonly mountEl: HTMLElement
  readonly metaEl?: HTMLElement | null
  readonly loadMap: () => Promise<HostMapPayload>
  readonly loadLayer: (
    descriptor: HostMapLayerDescriptor,
    options: { readonly forceRefresh: boolean; readonly signal?: AbortSignal },
  ) => Promise<LayerSnapshot>
  readonly initialLayers?: readonly HostMapLayerDescriptor[]
  readonly initialLevel?: MapLevelId
  readonly markUrlPrefix?: string
  readonly resolveMark?: RenderMapOptions["resolveMark"]
  readonly resolveDocs?: RenderMapOptions["resolveDocs"]
  readonly resolvePartLink?: RenderMapOptions["resolvePartLink"]
  readonly origin?: string
  readonly storage?: HostMapStorage | null
  readonly storageKey?: string
  readonly onSelect?: (state: MapSelectionState) => void
  readonly onSameOriginLinkClick?: (href: string, event: MouseEvent) => void
}

/** Shared host controller returned by `createHostMapController()`. */
export interface HostMapController {
  refresh(forceRefresh?: boolean): Promise<void>
  reloadLayer(layerId: string, forceRefresh?: boolean): Promise<void>
  focus(request: HostMapFocusRequest): Promise<void>
  getState(): MapSelectionState | null
  isMounted(): boolean
  redraw(): void
  destroy(): void
}

/**
 * Create a reusable host controller for mounting `@cmoniq/cmoniq-map` inside a tool UI.
 *
 * Keeps all layer loading lazy and asynchronous, normalizes same-origin links, persists user
 * layer/view toggles, and queues programmatic `focus()` selections across mount & layer load.
 */
export function createHostMapController(options: HostMapOptions): HostMapController {
  const doc = options.mountEl.ownerDocument
  const viewWin = doc.defaultView
  const resolveOrigin = (): string => options.origin ?? viewWin?.location?.origin ?? ""
  const storage: HostMapStorage | null =
    options.storage !== undefined ? options.storage : (viewWin?.localStorage ?? null)
  const markUrlPrefix = options.markUrlPrefix ?? DEFAULT_MARK_URL_PREFIX

  let mapController: MapController | null = null
  let mapLoadSeq = 0
  let structureDigest = ""
  let availableMarks = new Set<string>()
  let layerDescriptors: HostMapLayerDescriptor[] = (options.initialLayers ?? []).map((desc) => ({ ...desc }))
  let activeLayerIds = new Set<string>(
    layerDescriptors.filter((desc) => desc.defaultActive !== false).map((desc) => desc.id),
  )
  const layerSeq = new Map<string, number>()
  const layerAborts = new Map<string, AbortController>()
  const layerLoaded = new Set<string>()
  const latestSnapshots = new Map<string, LayerSnapshot>()
  let pendingLensId: string | null = null
  let destroyed = false

  const resolveMark: RenderMapOptions["resolveMark"] =
    options.resolveMark ??
    ((item: Pick<MapPart, "id" | "mark" | "icon" | "scope">) => {
      if (typeof item.mark !== "string" || !availableMarks.has(item.mark)) return null
      return `${markUrlPrefix}${encodeURIComponent(item.mark)}.svg`
    })

  const onMountClick = (event: MouseEvent): void => {
    if (!options.onSameOriginLinkClick) return
    const target = event.target as HTMLElement | null
    const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null
    if (!anchor) return
    const rawHref = anchor.getAttribute("href") ?? ""
    if (rawHref.startsWith("#")) options.onSameOriginLinkClick(rawHref, event)
  }
  options.mountEl.addEventListener("click", onMountClick)

  function abortLayerLoad(layerId: string): void {
    layerSeq.set(layerId, (layerSeq.get(layerId) ?? 0) + 1)
    const prevAbort = layerAborts.get(layerId)
    if (prevAbort) {
      try {
        prevAbort.abort()
      } catch {
        // Ignore already-aborted controllers.
      }
      layerAborts.delete(layerId)
    }
  }

  function tryApplyPendingLens(): void {
    if (!pendingLensId || !mapController) return
    for (const layerId of activeLayerIds) {
      const snap = latestSnapshots.get(layerId)
      if (!snap || snap.status !== "ready") continue
      const matched = findLensInSnapshot(snap, pendingLensId)
      if (matched) {
        pendingLensId = null
        mapController.select({ level: "tools", lens: matched, component: null, machine: null })
        return
      }
    }
  }

  async function loadSingleLayer(
    desc: HostMapLayerDescriptor,
    forceRefresh: boolean,
    showLoading: boolean,
  ): Promise<void> {
    if (destroyed || !mapController) return
    const seq = (layerSeq.get(desc.id) ?? 0) + 1
    layerSeq.set(desc.id, seq)

    const prevAbort = layerAborts.get(desc.id)
    if (prevAbort) {
      try {
        prevAbort.abort()
      } catch {
        // Ignore already-aborted controllers.
      }
      layerAborts.delete(desc.id)
    }

    const timeoutMs = typeof desc.timeoutMs === "number" && desc.timeoutMs > 0 ? desc.timeoutMs : DEFAULT_LAYER_TIMEOUT_MS
    if (showLoading) {
      mapController.setLayer({
        id: desc.id,
        name: desc.name,
        status: "loading",
        startedAtMs: Date.now(),
        timeoutMs,
        entries: [],
      })
    }

    const abortCtrl = typeof AbortController === "function" ? new AbortController() : null
    if (abortCtrl) layerAborts.set(desc.id, abortCtrl)
    const timeoutId = abortCtrl ? setTimeout(() => abortCtrl.abort(), timeoutMs) : null

    try {
      const rawSnapshot = await options.loadLayer(desc, {
        forceRefresh,
        ...(abortCtrl ? { signal: abortCtrl.signal } : {}),
      })
      if (destroyed || layerSeq.get(desc.id) !== seq || !mapController) return

      if (!rawSnapshot || rawSnapshot.status !== "ready") {
        layerLoaded.delete(desc.id)
        latestSnapshots.delete(desc.id)
        const reason =
          rawSnapshot && typeof rawSnapshot.reason === "string" && rawSnapshot.reason.trim().length > 0
            ? rawSnapshot.reason.trim()
            : `${desc.name} layer unavailable`
        mapController.setLayer({ id: desc.id, name: desc.name, status: "unavailable", reason, timeoutMs, entries: [] })
        return
      }

      const normalized = normalizeLayerSnapshotSameOriginLinks(
        {
          ...rawSnapshot,
          id: typeof rawSnapshot.id === "string" && rawSnapshot.id.length > 0 ? rawSnapshot.id : desc.id,
          name: typeof rawSnapshot.name === "string" && rawSnapshot.name.length > 0 ? rawSnapshot.name : desc.name,
          timeoutMs: typeof rawSnapshot.timeoutMs === "number" ? rawSnapshot.timeoutMs : timeoutMs,
          entries: Array.isArray(rawSnapshot.entries) ? rawSnapshot.entries : [],
          ...(Array.isArray(rawSnapshot.connections) ? { connections: rawSnapshot.connections } : {}),
          ...(Array.isArray(rawSnapshot.lenses) ? { lenses: rawSnapshot.lenses } : {}),
        },
        resolveOrigin(),
      )
      layerLoaded.add(desc.id)
      latestSnapshots.set(desc.id, normalized)
      mapController.setLayer(normalized)
      tryApplyPendingLens()
    } catch (err) {
      if (destroyed || layerSeq.get(desc.id) !== seq || !mapController) return
      layerLoaded.delete(desc.id)
      latestSnapshots.delete(desc.id)
      const timedOut = Boolean(err && (err as { name?: string }).name === "AbortError")
      mapController.setLayer({
        id: desc.id,
        name: desc.name,
        status: "unavailable",
        reason: timedOut ? `Timed out after ${timeoutMs} ms` : `Could not reach ${desc.name} layer`,
        timeoutMs,
        entries: [],
      })
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId)
      if (layerAborts.get(desc.id) === abortCtrl) layerAborts.delete(desc.id)
    }
  }

  function handleSelectionChange(selectionState: MapSelectionState): void {
    const prevActive = activeLayerIds
    const nextActive = new Set(Array.isArray(selectionState.activeLayers) ? selectionState.activeLayers : [])
    activeLayerIds = nextActive
    writePersistedPrefs(storage, options.storageKey, {
      activeLayers: [...nextActive],
      view: selectionState.view,
      allNames: selectionState.allNames,
    })

    for (const desc of layerDescriptors) {
      const wasActive = prevActive.has(desc.id)
      const isActive = nextActive.has(desc.id)
      if (!wasActive && isActive && !layerLoaded.has(desc.id)) {
        void loadSingleLayer(desc, false, true)
      } else if (wasActive && !isActive && layerAborts.has(desc.id)) {
        abortLayerLoad(desc.id)
        if (!layerLoaded.has(desc.id) && mapController) {
          mapController.setLayer({
            id: desc.id,
            name: desc.name,
            status: "ready",
            timeoutMs: desc.timeoutMs ?? DEFAULT_LAYER_TIMEOUT_MS,
            entries: [],
          })
        }
      }
    }
    options.onSelect?.(selectionState)
  }

  async function loadActiveLayers(forceRefresh: boolean, showLoading: boolean): Promise<void> {
    if (!mapController || destroyed) return
    activeLayerIds = new Set(mapController.getState().activeLayers)
    if (forceRefresh) {
      for (const desc of layerDescriptors) {
        if (!activeLayerIds.has(desc.id)) {
          layerLoaded.delete(desc.id)
          latestSnapshots.delete(desc.id)
        }
      }
    }
    const activeDescs = layerDescriptors.filter((desc) => activeLayerIds.has(desc.id))
    await Promise.all(activeDescs.map((desc) => loadSingleLayer(desc, forceRefresh, showLoading)))
  }

  async function refresh(forceRefresh = false): Promise<void> {
    if (destroyed) return
    const seq = ++mapLoadSeq
    try {
      const payload = await options.loadMap()
      if (destroyed || seq !== mapLoadSeq) return

      const normalizedLayers = normalizeHostLayerDescriptors(payload.layers, DEFAULT_LAYER_TIMEOUT_MS)
      if (normalizedLayers.length > 0) layerDescriptors = normalizedLayers
      availableMarks = new Set(Array.isArray(payload.availableMarks) ? payload.availableMarks : [])
      updateMetaReadout(options.metaEl, payload)

      const nextDigest = computeStructureDigest(payload)
      if (!mapController) {
        structureDigest = nextDigest
        const persisted = readPersistedPrefs(storage, options.storageKey)
        const plan = buildInitialLayerPlan(layerDescriptors, persisted, DEFAULT_LAYER_TIMEOUT_MS, Date.now())
        activeLayerIds = new Set(plan.activeIds)
        mapController = mountMap(options.mountEl, payload.map, {
          initialLevel: options.initialLevel ?? "tools",
          warnings: Array.isArray(payload.warnings) ? payload.warnings : [],
          resolveMark,
          resolveDocs: options.resolveDocs,
          resolvePartLink: options.resolvePartLink,
          initialLayers: plan.snapshots,
          activeLayers: plan.activeIds,
          onSelect: handleSelectionChange,
        })
        const validViews = new Set((payload.map.tools.views ?? []).map((v) => v.id))
        const restoreChange: Partial<Omit<MapSelectionState, "activeLayers">> = {
          ...(persisted?.view && validViews.has(persisted.view) ? { view: persisted.view } : {}),
          ...(persisted?.allNames !== undefined ? { allNames: persisted.allNames } : {}),
        }
        if (Object.keys(restoreChange).length > 0) mapController.select(restoreChange)
      } else if (nextDigest !== structureDigest) {
        structureDigest = nextDigest
        mapController.updateMap(payload.map, Array.isArray(payload.warnings) ? payload.warnings : [])
      }

      await loadActiveLayers(forceRefresh, forceRefresh)
    } catch (err) {
      if (destroyed || seq !== mapLoadSeq) return
      if (mapController) {
        await loadActiveLayers(forceRefresh, forceRefresh)
        return
      }
      if (options.metaEl) options.metaEl.textContent = "Unavailable"
      const detail = err instanceof Error ? err.message : String(err)
      renderUnavailableFallback(options.mountEl, `Could not load the interface map (${detail}).`)
    }
  }

  async function reloadLayer(layerId: string, forceRefresh = true): Promise<void> {
    if (destroyed) return
    if (!mapController) {
      await refresh(forceRefresh)
      return
    }
    const desc = layerDescriptors.find((item) => item.id === layerId)
    if (!desc) return
    await loadSingleLayer(desc, forceRefresh, forceRefresh)
  }

  async function focus(request: HostMapFocusRequest): Promise<void> {
    if (destroyed) return
    const { activateLayers, lensId, ...selectionChange } = request
    pendingLensId = lensId ?? null

    if (!mapController) await refresh(false)
    if (destroyed || !mapController) return

    if (activateLayers && activateLayers.length > 0) {
      const nextActive = new Set(mapController.getState().activeLayers)
      const toFetch: HostMapLayerDescriptor[] = []
      for (const layerId of activateLayers) {
        const desc = layerDescriptors.find((item) => item.id === layerId)
        if (!desc) continue
        nextActive.add(layerId)
        if (!layerLoaded.has(layerId)) toFetch.push(desc)
      }
      activeLayerIds = nextActive
      mapController.setActiveLayers([...nextActive])
      writePersistedPrefs(storage, options.storageKey, {
        activeLayers: [...nextActive],
        view: mapController.getState().view,
        allNames: mapController.getState().allNames,
      })
      if (toFetch.length > 0) {
        await Promise.all(toFetch.map((desc) => loadSingleLayer(desc, false, true)))
      }
    }

    if (Object.keys(selectionChange).length > 0) mapController.select(selectionChange)
    tryApplyPendingLens()
  }

  return {
    refresh,
    reloadLayer,
    focus,
    getState: () => (mapController ? mapController.getState() : null),
    isMounted: () => mapController !== null,
    redraw: () => mapController?.redraw(),
    destroy(): void {
      destroyed = true
      for (const layerId of [...layerAborts.keys()]) abortLayerLoad(layerId)
      options.mountEl.removeEventListener("click", onMountClick)
      mapController?.destroy()
      mapController = null
    },
  }
}
