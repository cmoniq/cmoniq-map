import { createEl, createTypeSample, placeElement } from "./dom-elements.js"
import { createLayerTimeoutScheduler } from "./layer-timeouts.js"
import { applyLayerSnapshot, createLayerStore } from "./layers.js"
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
import { computeNumberPositions, type PixelPoint, type ToolRoute } from "./route-lines.js"
import type {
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

  const state = {
    level: defaultLevel as MapLevelId,
    view: currentMap.tools.views?.[0]?.id ?? "all",
    component: null as string | null,
    machine: null as string | null,
    search: "",
    hovered: null as MapConnection | TopologyLink | null,
    peeked: null as string | null,
    allNames: false,
  }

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
    return state.component !== null || state.machine !== null || (state.level === "tools" && state.view !== defaultView) || state.search !== ""
  }

  const isEdgeShown = (level: MapLevelId, edge: MapConnection | TopologyLink): boolean =>
    isEdgeVisible(currentMap, state, level, edge, toolById, machineById)

  const paintLayers = (): void =>
    paintLayerBadges(currentMap, toolBoxes, machineBoxes, machineById, layerStore, activeLayers)

  function placeNumbers(): void {
    if (state.level !== "tools" || toolCenters.size === 0) return
    const filtered = isFiltered()
    const visibleIndices = new Set<number>()
    let count = 0
    for (const line of toolLines) {
      const shown = filtered && isEdgeShown("tools", line.edge)
      if (line.label) line.label.hidden = !shown
      if (!shown) continue
      visibleIndices.add(line.edgeIndex)
      if (line.label) line.label.textContent = String(++count)
    }
    const positions = computeNumberPositions(toolCenters, toolRoutes, visibleIndices)
    for (const line of toolLines) {
      const pos = positions.get(line.edgeIndex)
      if (pos && line.label) placeElement(line.label, pos[0], pos[1])
    }
  }

  function redraw(): void {
    if (state.level === "tools") {
      const result = redrawToolsLines(toolsCanvas, toolBoxes, toolLines, currentMap.tools.interfaces)
      toolCenters = result.centers
      toolRoutes = result.routes
      placeNumbers()
    } else if (currentMap.topology) {
      redrawMachinesLines(machinesCanvas, machineBoxes, machineLines, currentMap.topology.links)
    }
  }

  function paint(): void {
    const level = state.level
    const lines = level === "tools" ? toolLines : machineLines
    const boxes = level === "tools" ? toolBoxes : machineBoxes
    const edges = level === "tools" ? currentMap.tools.interfaces : (currentMap.topology?.links ?? [])
    const filtered = isFiltered()
    const touched = new Set<string>(
      state.machine && machineById.has(state.machine)
        ? getMachineMembers(machineById.get(state.machine)!, currentMap.tools.components)
        : [],
    )
    for (const { edge, path, label } of lines) {
      const shown = isEdgeShown(level, edge)
      const isAtPeek = shown && state.peeked !== null && (edge.from === state.peeked || edge.to === state.peeked)
      const strong = state.hovered ? edge === state.hovered : state.peeked ? isAtPeek : shown && filtered
      const off = !shown || (state.peeked !== null && !isAtPeek) || (state.hovered !== null && level === "tools" && edge !== state.hovered)
      path.setAttribute("class", `lc-map-line${off ? " is-off" : ""}${shown ? "" : " is-hidden"}${strong ? " is-strong" : ""}`)
      label?.classList.toggle("is-off", off)
    }
    for (const edge of edges) if (isEdgeShown(level, edge)) { touched.add(edge.from); touched.add(edge.to) }
    const named = new Set<string>(state.component ? [state.component] : [])
    for (const { edge } of lines) {
      if (isEdgeShown(level, edge) && (state.hovered ? edge === state.hovered : state.peeked ? edge.from === state.peeked || edge.to === state.peeked : filtered)) {
        named.add(edge.from)
        named.add(edge.to)
      }
    }
    if (state.peeked) named.add(state.peeked)
    for (const [id, box] of boxes) {
      const isOutside = filtered && !touched.has(id) && id !== state.component
      box.classList.toggle("is-dim", isOutside || (level === "tools" && (state.peeked !== null || state.hovered !== null) && !named.has(id)))
      box.classList.toggle("is-named", state.allNames || named.has(id))
      box.setAttribute("aria-pressed", String(id === state.component))
    }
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
    })
  }

  function rebuildLayerButtons(): void {
    layersGroup.replaceChildren()
    for (const [id, layer] of layerStore) {
      const label =
        layer.status === "unavailable"
          ? `${layer.name} (not available)`
          : layer.status === "loading"
            ? `${layer.name} (loading)`
            : layer.name
      const button = createEl(doc, "button", {
        type: "button",
        class: "lc-button lc-button-small",
        "data-layer": id,
        "aria-pressed": String(activeLayers.has(id)),
        text: label,
      })
      button.addEventListener("click", () => {
        if (activeLayers.has(id)) activeLayers.delete(id)
        else activeLayers.add(id)
        refreshLayers()
        options.onSelect?.(getState())
      })
      layersGroup.append(button)
    }
    layersGroup.hidden = layerStore.size === 0
    layerKeyList.hidden = layerStore.size === 0
  }

  function writeControls(): void {
    for (const button of Array.from(levelsGroup.children) as HTMLElement[]) {
      button.setAttribute("aria-pressed", String(button.dataset.level === state.level))
    }
    for (const button of Array.from(viewsGroup.children) as HTMLElement[]) {
      button.setAttribute("aria-pressed", String(state.component === null && state.machine === null && button.dataset.view === state.view))
    }
    viewsGroup.hidden = state.level !== "tools" || (currentMap.tools.views?.length ?? 0) === 0
    namesButton.hidden = state.level !== "tools"
    namesButton.setAttribute("aria-pressed", String(state.allNames))
    machinesCanvas.hidden = state.level !== "machines"
    toolsCanvas.hidden = state.level !== "tools"
    const activeTypes = state.level === "tools" ? currentMap.tools.types : (currentMap.topology?.types ?? {})
    typeKeyList.replaceChildren(...Object.entries(activeTypes).map(([type, name]) => createEl(doc, "li", {}, [createTypeSample(doc, type), name])))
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

    levelsGroup.replaceChildren()
    if (currentMap.topology) {
      for (const [id, label] of [
        ["machines", "Machines and platforms"],
        ["tools", "Tools and services"],
      ] as const) {
        const button = createEl(doc, "button", { type: "button", class: "lc-button lc-button-small", "data-level": id, text: label })
        button.addEventListener("click", () => select({ level: id, view: currentMap.tools.views?.[0]?.id ?? "all", component: null, machine: null }))
        levelsGroup.append(button)
      }
    }
    levelsGroup.hidden = !currentMap.topology

    viewsGroup.replaceChildren()
    for (const view of currentMap.tools.views ?? []) {
      const button = createEl(doc, "button", { type: "button", class: "lc-button lc-button-small", "data-view": view.id, text: view.name })
      button.addEventListener("click", () => select({ view: view.id, component: null, machine: null }))
      viewsGroup.append(button)
    }

    rebuildLayerButtons()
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
      search: state.search,
      allNames: state.allNames,
      activeLayers: [...activeLayers],
    }
  }

  function select(change: Partial<Omit<MapSelectionState, "activeLayers">>): void {
    const nextLevel = change.level === "machines" && currentMap.topology === undefined ? "tools" : (change.level ?? state.level)
    const levelChanged = nextLevel !== state.level
    state.level = nextLevel
    if (change.view !== undefined) state.view = change.view
    if (change.component !== undefined) state.component = change.component
    if (change.machine !== undefined) state.machine = change.machine
    if (change.search !== undefined) state.search = change.search
    if (change.allNames !== undefined) state.allNames = change.allNames
    state.hovered = null
    state.peeked = null
    if (change.component || change.machine) state.view = currentMap.tools.views?.[0]?.id ?? "all"
    writeControls()
    paint()
    writePanel()
    if (levelChanged) redraw()
    else placeNumbers()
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
    select({ view: currentMap.tools.views?.[0]?.id ?? "all", component: null, machine: null, search: "" })
    origin?.focus()
  })
  function refreshLayers(): void {
    rebuildLayerButtons()
    renderNotices(doc, warningsList, currentWarnings, layerStore, activeLayers)
    paintLayers()
    writePanel()
  }
  const layerTimeouts = createLayerTimeoutScheduler(layerStore, refreshLayers)

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.key !== "Escape") return
    if (state.component === null && state.machine === null) return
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
    select,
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
