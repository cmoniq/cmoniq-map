import { createLayerTimeoutScheduler } from "./layer-timeouts.js"
import { applyLayerSnapshot, createLayerStore } from "./layers.js"
import { cloneLayerLens, layerOwnsLens } from "./lens.js"
import { placeLineLabels } from "./line-labels.js"
import { prepareMapForRender } from "./merge-maps.js"
import {
  buildMachinesCanvas,
  buildToolsCanvas,
  getMachineMembers,
  redrawMachinesLines,
  redrawToolsLines,
  type LineEntry,
} from "./render-canvas.js"
import { buildMapChrome, isEdgeVisible, paintLayerBadges } from "./render-chrome.js"
import { renderInspectorPanel, renderNotices } from "./render-panel.js"
import {
  paintMapSelection,
  renderLayerButtons,
  renderLensButtons,
  renderLevelAndViewButtons,
  syncMapControls,
  type InteractiveMapState,
} from "./render-state.js"
import type { PixelPoint, ToolRoute } from "./route-lines.js"
import type {
  LayerLens,
  LayerSnapshot,
  MapConnection,
  MapController,
  MapDocument,
  MapLevelId,
  MapPart,
  MapSelectionState,
  MapWarning,
  RenderMapOptions,
  TopologyLink,
  TopologyNode,
} from "./types.js"

let instanceCounter = 0

/**
 * Mount the interactive layered interface map into `container`.
 *
 * Opens no network connection, reads no file, and writes no log while running.
 * Host tools push layer snapshots via `controller.setLayer()` as local endpoints answer.
 */
export function mountMap(container: HTMLElement, inputMap: MapDocument, options: RenderMapOptions = {}): MapController {
  const doc = container.ownerDocument
  const markerPrefix = `lc-map-${++instanceCounter}`

  const preparedInitial = prepareMapForRender(inputMap)
  let currentMap: MapDocument = preparedInitial.map
  let currentWarnings: readonly MapWarning[] = [...(options.warnings ?? []), ...preparedInitial.warnings]

  const layerStore = createLayerStore(options.initialLayers ?? [])
  let activeLayers = new Set<string>(options.activeLayers ?? (options.initialLayers ?? []).map((layer) => layer.id))
  const defaultLevel: MapLevelId = options.initialLevel === "machines" && currentMap.topology !== undefined ? "machines" : "tools"

  const state: InteractiveMapState = {
    level: defaultLevel,
    view: currentMap.tools.views?.[0]?.id ?? "all",
    component: null,
    machine: null,
    lens: null,
    search: "",
    hovered: null,
    peeked: null,
    allNames: false,
  }
  let lensOwnerLayerId: string | null = null

  let toolBoxes = new Map<string, HTMLButtonElement>()
  let machineBoxes = new Map<string, HTMLButtonElement>()
  let toolById = new Map<string, MapPart>()
  let machineById = new Map<string, TopologyNode>()
  let toolLines: LineEntry<MapConnection>[] = []
  let machineLines: LineEntry<TopologyLink>[] = []
  let toolRoutes: readonly ToolRoute[] = []
  let toolCenters = new Map<string, PixelPoint>()
  let resizeObserver: ResizeObserver | null = null

  const {
    root,
    levelsGroup,
    viewsGroup,
    layersGroup,
    lensesGroup,
    namesButton,
    searchInput,
    warningsList,
    machinesCanvas,
    toolsCanvas,
    inspectorRefs,
    typeKeyList,
    layerKeyList,
  } = buildMapChrome(doc, container, options)

  const isFiltered = (): boolean => {
    const defaultView = currentMap.tools.views?.[0]?.id ?? "all"
    return (
      state.component !== null ||
      state.machine !== null ||
      (state.level === "tools" && (state.lens !== null || state.view !== defaultView)) ||
      state.search !== ""
    )
  }

  const isEdgeShown = (level: MapLevelId, edge: MapConnection | TopologyLink): boolean =>
    isEdgeVisible(currentMap, state, level, edge, toolById, machineById)

  const paintLayers = (): void =>
    paintLayerBadges(currentMap, toolBoxes, machineBoxes, machineById, layerStore, activeLayers)

  function placeLabels(): void {
    if (state.level !== "tools" || toolCenters.size === 0) return
    placeLineLabels({
      lines: toolLines,
      centers: toolCenters,
      routes: toolRoutes,
      layerStore,
      activeLayers,
      filtered: isFiltered(),
      isShown: (edge) => isEdgeShown("tools", edge),
      lens: state.lens,
    })
  }

  function redraw(): void {
    if (state.level === "tools") {
      const result = redrawToolsLines(toolsCanvas, toolBoxes, toolLines, currentMap.tools.interfaces)
      toolCenters = result.centers
      toolRoutes = result.routes
      placeLabels()
    } else if (currentMap.topology) {
      redrawMachinesLines(machinesCanvas, machineBoxes, machineLines, currentMap.topology.links)
    }
  }

  const paint = (): void =>
    paintMapSelection({
      map: currentMap,
      state,
      filtered: isFiltered(),
      toolBoxes,
      machineBoxes,
      machineById,
      toolLines,
      machineLines,
      isEdgeShown,
    })

  function toggleLayerLens(nextLens: LayerLens, layerId?: string): void {
    if (state.lens?.id === nextLens.id) {
      lensOwnerLayerId = null
      select({ lens: null })
      return
    }
    lensOwnerLayerId = layerId ?? null
    select({ level: "tools", lens: cloneLayerLens(nextLens), component: null, machine: null }, true)
  }

  function writePanel(): void {
    const edges = state.level === "tools" ? currentMap.tools.interfaces : (currentMap.topology?.links ?? [])
    renderInspectorPanel({
      doc,
      refs: inspectorRefs,
      map: currentMap,
      level: state.level,
      view: state.view,
      component: state.component,
      machine: state.machine,
      lens: state.lens,
      search: state.search,
      filtered: isFiltered(),
      shownEdges: edges.filter((edge) => isEdgeShown(state.level, edge)),
      toolById,
      machineById,
      layerStore,
      activeLayers,
      resolveDocs: options.resolveDocs,
      onHover: (edge) => {
        state.hovered = edge
        paint()
      },
      onToggleLens: toggleLayerLens,
    })
  }

  const rebuildLensButtons = (): void =>
    renderLensButtons(doc, lensesGroup, state, layerStore, activeLayers, toggleLayerLens)

  const rebuildLayerButtons = (): void =>
    renderLayerButtons(doc, layersGroup, layerKeyList, layerStore, activeLayers, () => {
      refreshLayers()
      options.onSelect?.(getState())
    })

  const writeControls = (): void =>
    syncMapControls(
      doc,
      { levelsGroup, viewsGroup, lensesGroup, namesButton, machinesCanvas, toolsCanvas, typeKeyList },
      currentMap,
      state,
    )

  function rebuildDom(): void {
    toolById = new Map(currentMap.tools.components.map((part) => [part.id, part]))
    machineById = new Map((currentMap.topology?.nodes ?? []).map((node) => [node.id, node]))
    const callbacks = {
      resolveMark: options.resolveMark,
      onChoose: (id: string) => select({ component: state.component === id ? null : id, machine: null }),
      onPeek: (id: string | null) => {
        state.peeked = id
        paint()
      },
    }
    if (currentMap.topology) {
      const built = buildMachinesCanvas(doc, markerPrefix, machinesCanvas, currentMap.topology, callbacks)
      machineBoxes = built.boxes
      machineLines = built.lines
    } else {
      machinesCanvas.replaceChildren()
      machineBoxes = new Map()
      machineLines = []
      if (state.level === "machines") state.level = "tools"
    }
    const builtTools = buildToolsCanvas(doc, markerPrefix, toolsCanvas, currentMap, callbacks)
    toolBoxes = builtTools.boxes
    toolLines = builtTools.lines

    renderLevelAndViewButtons(
      doc,
      levelsGroup,
      viewsGroup,
      currentMap,
      (id) => select({ level: id, view: currentMap.tools.views?.[0]?.id ?? "all", component: null, machine: null }),
      (viewId) => select({ view: viewId, component: null, machine: null }),
    )

    rebuildLayerButtons()
    rebuildLensButtons()
    writeControls()
    paintLayers()
    paint()
    writePanel()
    redraw()
  }

  function getState(): MapSelectionState {
    return {
      level: state.level,
      view: state.view,
      component: state.component,
      machine: state.machine,
      lens: state.lens ? cloneLayerLens(state.lens) : null,
      search: state.search,
      allNames: state.allNames,
      activeLayers: [...activeLayers],
    }
  }

  function select(change: Partial<Omit<MapSelectionState, "activeLayers">>, preserveLensOwner = false): void {
    const requestedLens = change.lens
    const nextLevel =
      requestedLens !== undefined && requestedLens !== null
        ? "tools"
        : change.level === "machines" && currentMap.topology === undefined
          ? "tools"
          : (change.level ?? state.level)
    const levelChanged = nextLevel !== state.level
    state.level = nextLevel
    if (change.view !== undefined) state.view = change.view
    if (change.component !== undefined) state.component = change.component
    if (change.machine !== undefined) state.machine = change.machine
    if (requestedLens !== undefined) {
      state.lens = requestedLens ? cloneLayerLens(requestedLens) : null
      if (!preserveLensOwner) lensOwnerLayerId = null
      if (state.lens !== null) {
        if (change.component === undefined) state.component = null
        if (change.machine === undefined) state.machine = null
      }
    } else if (
      change.component !== undefined ||
      change.machine !== undefined ||
      change.view !== undefined ||
      nextLevel === "machines"
    ) {
      state.lens = null
      lensOwnerLayerId = null
    }
    if (change.search !== undefined) state.search = change.search
    if (change.allNames !== undefined) state.allNames = change.allNames
    state.hovered = null
    state.peeked = null
    if (change.component || change.machine || state.lens !== null) state.view = currentMap.tools.views?.[0]?.id ?? "all"
    writeControls()
    paint()
    writePanel()
    if (levelChanged) redraw()
    else placeLabels()
    options.onSelect?.(getState())
  }

  namesButton.addEventListener("click", () => select({ allNames: !state.allNames }))
  searchInput.addEventListener("input", () => select({ search: searchInput.value.trim().toLowerCase() }))
  inspectorRefs.diveButton.addEventListener("click", () => {
    const machine = state.component ? machineById.get(state.component) : undefined
    if (!machine) return
    const members = [...getMachineMembers(machine, currentMap.tools.components)]
    if (members.length === 1) select({ level: "tools", component: members[0], machine: null })
    else select({ level: "tools", machine: state.component, component: null })
    inspectorRefs.title.focus()
  })
  inspectorRefs.clearButton.addEventListener("click", () => {
    const origin = state.component !== null ? (state.level === "tools" ? toolBoxes : machineBoxes).get(state.component) ?? null : null
    searchInput.value = ""
    select({ view: currentMap.tools.views?.[0]?.id ?? "all", component: null, machine: null, lens: null, search: "" })
    origin?.focus()
  })
  function refreshLayers(): void {
    let clearedLens = false
    if (state.lens !== null && lensOwnerLayerId !== null && !layerOwnsLens(layerStore, activeLayers, lensOwnerLayerId, state.lens.id)) {
      state.lens = null
      lensOwnerLayerId = null
      clearedLens = true
    }
    rebuildLayerButtons()
    rebuildLensButtons()
    writeControls()
    renderNotices(doc, warningsList, currentWarnings, layerStore, activeLayers)
    paintLayers()
    if (clearedLens) paint()
    writePanel()
    placeLabels()
    if (clearedLens) options.onSelect?.(getState())
  }
  const layerTimeouts = createLayerTimeoutScheduler(layerStore, refreshLayers)

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.key !== "Escape") return
    if (state.component === null && state.machine === null && state.lens === null) return
    const active = doc.activeElement
    if (!active || !root.contains(active)) return
    inspectorRefs.clearButton.click()
  }
  root.addEventListener("keydown", onKeyDown)
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => redraw())
    resizeObserver.observe(toolsCanvas)
    resizeObserver.observe(machinesCanvas)
  }

  renderNotices(doc, warningsList, currentWarnings, layerStore, activeLayers)
  rebuildDom()
  layerTimeouts.schedule()

  return {
    setLayer(snapshot: LayerSnapshot): void {
      const existed = layerStore.has(snapshot.id)
      applyLayerSnapshot(layerStore, snapshot)
      if (!existed && options.activeLayers === undefined) activeLayers.add(snapshot.id)
      layerTimeouts.schedule()
      refreshLayers()
    },
    removeLayer(layerId: string): void {
      layerStore.delete(layerId)
      activeLayers.delete(layerId)
      refreshLayers()
      layerTimeouts.schedule()
    },
    setActiveLayers(layerIds: readonly string[]): void {
      activeLayers = new Set(layerIds)
      refreshLayers()
    },
    updateMap(nextMap: MapDocument, warnings?: readonly MapWarning[]): void {
      const prepared = prepareMapForRender(nextMap)
      currentMap = prepared.map
      currentWarnings = [...(warnings ?? []), ...prepared.warnings]
      renderNotices(doc, warningsList, currentWarnings, layerStore, activeLayers)
      rebuildDom()
    },
    select(change): void {
      select(change)
    },
    redraw,
    getState,
    getWarnings: () => currentWarnings,
    destroy(): void {
      layerTimeouts.destroy()
      resizeObserver?.disconnect()
      root.removeEventListener("keydown", onKeyDown)
      container.replaceChildren()
    },
  }
}
