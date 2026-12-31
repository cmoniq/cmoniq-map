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
import { collectIssueSummary, type IssueFilterSummary } from "./render-filters.js"
import { renderInspectorPanel, renderNotices } from "./render-panel.js"
import {
  applySelectionChange,
  isMapStateFiltered,
  paintMapSelection,
  renderLayerButtons,
  renderLensButtons,
  renderLevelAndViewButtons,
  snapshotMapSelectionState,
  syncMapControls,
  type InteractiveMapState,
} from "./render-state.js"
import { createMapZoomController } from "./render-zoom.js"
import type { PixelPoint, ToolRoute } from "./route-lines.js"
import type {
  LayerLens, LayerSnapshot, MapConnection, MapController, MapDocument, MapLevelId,
  MapPart, MapSelectionState, MapWarning, RenderMapOptions, TopologyLink, TopologyNode,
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
    issuesOnly: false,
    types: [],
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

  const chrome = buildMapChrome(doc, container, options)
  const {
    root, levelsGroup, viewsGroup, layersGroup, lensesGroup, issuesButton, namesButton,
    zoomRefs, searchInput, warningsList, machinesCanvas, toolsCanvas, inspectorRefs, typeKeyList, layerKeyList,
  } = chrome

  const getIssueSummary = (): IssueFilterSummary =>
    collectIssueSummary(currentMap, state.level, machineById, layerStore, activeLayers)

  const isFiltered = (): boolean => isMapStateFiltered(currentMap, state)

  const isEdgeShown = (level: MapLevelId, edge: MapConnection | TopologyLink): boolean =>
    isEdgeVisible(currentMap, state, level, edge, toolById, machineById, {
      issueNodeIds: getIssueSummary().partIssueIds,
      layerStore,
      activeLayers,
    })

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

  const zoom = createMapZoomController(zoomRefs, () => redraw())

  const paint = (): void =>
    paintMapSelection({
      map: currentMap,
      state,
      filtered: isFiltered(),
      issueNodeIds: getIssueSummary().highlightedNodeIds,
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

  function toggleTypeFilter(type: string): void {
    const next = state.types.includes(type) ? state.types.filter((t) => t !== type) : [...state.types, type]
    select({ types: next })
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
      issuesOnly: state.issuesOnly,
      types: state.types,
      filtered: isFiltered(),
      shownEdges: edges.filter((edge) => isEdgeShown(state.level, edge)),
      toolById,
      machineById,
      layerStore,
      activeLayers,
      resolveDocs: options.resolveDocs,
      resolvePartLink: options.resolvePartLink,
      onHover: (edge) => {
        state.hovered = edge
        paint()
      },
      onToggleLens: toggleLayerLens,
      onSelectNode: (nodeId) => select({ component: nodeId, machine: null }),
    })
  }

  const rebuildLensButtons = (): void =>
    renderLensButtons(doc, lensesGroup, state, layerStore, activeLayers, toggleLayerLens)

  const rebuildLayerButtons = (): void =>
    renderLayerButtons(doc, layersGroup, layerKeyList, layerStore, activeLayers, () => {
      refreshLayers()
      options.onSelect?.(getState())
    })

  function writeControls(): void {
    syncMapControls(
      doc,
      { levelsGroup, viewsGroup, lensesGroup, issuesButton, namesButton, machinesCanvas, toolsCanvas, typeKeyList },
      currentMap,
      state,
      { hasLayers: layerStore.size > 0, issueCount: getIssueSummary().issueCount, onToggleType: toggleTypeFilter },
    )
    zoom.sync(currentMap, state.level === "tools")
  }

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

  const getState = (): MapSelectionState => snapshotMapSelectionState(state, activeLayers)

  function select(change: Partial<Omit<MapSelectionState, "activeLayers">>, preserveLensOwner = false): void {
    const { levelChanged, clearLensOwner } = applySelectionChange(currentMap, state, change, preserveLensOwner)
    if (clearLensOwner) lensOwnerLayerId = null
    writeControls()
    paint()
    writePanel()
    if (levelChanged) redraw()
    else placeLabels()
    options.onSelect?.(getState())
  }

  issuesButton.addEventListener("click", () => select({ issuesOnly: !state.issuesOnly }))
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
    select({
      view: currentMap.tools.views?.[0]?.id ?? "all",
      component: null,
      machine: null,
      lens: null,
      search: "",
      issuesOnly: false,
      types: [],
    })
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
    if (clearedLens || state.issuesOnly) paint()
    writePanel()
    placeLabels()
    if (clearedLens) options.onSelect?.(getState())
  }
  const layerTimeouts = createLayerTimeoutScheduler(layerStore, refreshLayers)

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.key !== "Escape") return
    if (
      state.component === null &&
      state.machine === null &&
      state.lens === null &&
      !state.issuesOnly &&
      state.types.length === 0
    ) return
    const active = doc.activeElement
    if (!active || !root.contains(active)) return
    if (typeof event.preventDefault === "function") event.preventDefault()
    inspectorRefs.clearButton.click()
  }
  root.addEventListener("keydown", onKeyDown)
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => {
      if (state.level === "tools" && zoom.isFitted()) zoom.sync(currentMap, true)
      redraw()
    })
    resizeObserver.observe(zoomRefs.scrollEl)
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
