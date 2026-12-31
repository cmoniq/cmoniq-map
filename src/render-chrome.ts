import { createEl } from "./dom-elements.js"
import {
  collectPartLayerEntries,
  findWorstLayerState,
  LAYER_STATE_META,
  LAYER_STATE_ORDER,
} from "./layers.js"
import { isEdgeInLens } from "./lens.js"
import { getMachineMembers } from "./render-canvas.js"
import { isEdgeRelevantToIssues } from "./render-filters.js"
import type { InspectorRefs } from "./render-panel.js"
import type { ZoomControlsRefs } from "./render-zoom.js"
import type {
  LayerLens,
  LayerSnapshot,
  MapConnection,
  MapDocument,
  MapLevelId,
  MapPart,
  RenderMapOptions,
  TopologyLink,
  TopologyNode,
} from "./types.js"

export interface MapChromeRefs {
  readonly root: HTMLDivElement
  readonly levelsGroup: HTMLDivElement
  readonly viewsGroup: HTMLDivElement
  readonly layersGroup: HTMLDivElement
  readonly lensesGroup: HTMLDivElement
  readonly issuesButton: HTMLButtonElement
  readonly namesButton: HTMLButtonElement
  readonly zoomRefs: ZoomControlsRefs
  readonly searchInput: HTMLInputElement
  readonly warningsList: HTMLUListElement
  readonly machinesCanvas: HTMLDivElement
  readonly toolsCanvas: HTMLDivElement
  readonly inspectorRefs: InspectorRefs
  readonly typeKeyList: HTMLUListElement
  readonly layerKeyList: HTMLUListElement
}

export interface MapFilterState {
  readonly level: MapLevelId
  readonly view: string
  readonly component: string | null
  readonly machine: string | null
  readonly lens: LayerLens | null
  readonly search: string
  readonly issuesOnly: boolean
  readonly types: readonly string[]
}

/** Construct the static map shell, controls bar, inspector panel, and key legend. */
export function buildMapChrome(
  doc: Document,
  container: HTMLElement,
  options: Pick<RenderMapOptions, "showControls" | "showKey">,
): MapChromeRefs {
  const root = createEl(doc, "div", { class: "lc-map" })
  const controlsBar = createEl(doc, "div", { class: "lc-map-controls" })
  const levelsGroup = createEl(doc, "div", { class: "lc-map-levels", role: "group", "aria-label": "Level" })
  const viewsGroup = createEl(doc, "div", { class: "lc-map-views", role: "group", "aria-label": "View" })
  const layersGroup = createEl(doc, "div", { class: "lc-map-layers", role: "group", "aria-label": "Layers" })
  const lensesGroup = createEl(doc, "div", { class: "lc-map-lenses", role: "group", "aria-label": "Focus" })
  lensesGroup.hidden = true
  const issuesButton = createEl(doc, "button", {
    type: "button",
    class: "lc-button lc-button-small lc-map-issues",
    "aria-pressed": "false",
    text: "Issues only",
  })
  issuesButton.hidden = true
  const namesButton = createEl(doc, "button", {
    type: "button",
    class: "lc-button lc-button-small lc-map-names",
    "aria-pressed": "false",
    text: "Show names",
  })
  const zoomOutButton = createEl(doc, "button", {
    type: "button",
    class: "lc-button lc-button-small",
    "data-zoom": "out",
    "aria-label": "Zoom out",
    text: "−",
  })
  const zoomResetButton = createEl(doc, "button", {
    type: "button",
    class: "lc-button lc-button-small",
    "data-zoom": "reset",
    "aria-label": "Reset zoom to 100%",
    text: "100%",
  })
  const zoomInButton = createEl(doc, "button", {
    type: "button",
    class: "lc-button lc-button-small",
    "data-zoom": "in",
    "aria-label": "Zoom in",
    text: "+",
  })
  const zoomFitButton = createEl(doc, "button", {
    type: "button",
    class: "lc-button lc-button-small",
    "data-zoom": "fit",
    "aria-pressed": "false",
    text: "Fit",
  })
  const zoomGroup = createEl(doc, "div", { class: "lc-map-zoom", role: "group", "aria-label": "Canvas zoom" }, [
    zoomOutButton,
    zoomResetButton,
    zoomInButton,
    zoomFitButton,
  ])
  const searchInput = createEl(doc, "input", { type: "search", placeholder: "Part, type, address", autocomplete: "off" })
  const searchLabel = createEl(doc, "label", { class: "lc-map-search" }, [createEl(doc, "span", { text: "Search" }), searchInput])

  const warningsList = createEl(doc, "ul", { class: "lc-map-warnings", "aria-label": "Map notices" })
  const stage = createEl(doc, "div", { class: "lc-map-stage" })
  const machinesCanvas = createEl(doc, "div", { class: "lc-map-canvas is-topology" })
  const toolsCanvas = createEl(doc, "div", { class: "lc-map-canvas is-tools" })
  const zoomStage = createEl(doc, "div", { class: "lc-map-zoom-stage" }, [toolsCanvas])
  const toolsScroll = createEl(doc, "div", { class: "lc-map-scroll" }, [zoomStage])
  const zoomRefs: ZoomControlsRefs = {
    group: zoomGroup,
    outButton: zoomOutButton,
    resetButton: zoomResetButton,
    inButton: zoomInButton,
    fitButton: zoomFitButton,
    scrollEl: toolsScroll,
    zoomStage,
    toolsCanvas,
  }

  const panelTitle = createEl(doc, "h2", { "aria-live": "polite", tabindex: "-1" })
  const panelNote = createEl(doc, "p")
  const panelFacts = createEl(doc, "p")
  const diveButton = createEl(doc, "button", { type: "button", class: "lc-button lc-button-small" })
  diveButton.hidden = true
  const clearButton = createEl(doc, "button", { type: "button", class: "lc-button lc-button-small", text: "Clear" })
  const layersSummary = createEl(doc, "summary")
  const layersList = createEl(doc, "ul")
  const layersDetails = createEl(doc, "details", { class: "lc-map-panel-layers" }, [layersSummary, layersList])
  layersDetails.hidden = true
  const panelList = createEl(doc, "ul", { class: "lc-map-panel-list" })
  const panel = createEl(doc, "aside", { class: "lc-map-panel", "aria-label": "Selected part details" }, [
    createEl(doc, "div", { class: "lc-map-panel-head" }, [createEl(doc, "div", {}, [panelTitle, panelNote, panelFacts, diveButton]), clearButton]),
    layersDetails,
    panelList,
  ])
  const inspectorRefs: InspectorRefs = {
    panel,
    title: panelTitle,
    note: panelNote,
    facts: panelFacts,
    diveButton,
    clearButton,
    layersDetails,
    layersSummary,
    layersList,
    list: panelList,
  }
  stage.append(machinesCanvas, toolsScroll, panel)

  const typeKeyList = createEl(doc, "ul", { "aria-label": "Types of connection" })
  const scopeKeyList = createEl(doc, "ul", { "aria-label": "Origin of a part" }, [
    createEl(doc, "li", {}, [createEl(doc, "span", { class: "lc-map-swatch is-cmoniq" }), "Cmoniq tool"]),
    createEl(doc, "li", {}, [createEl(doc, "span", { class: "lc-map-swatch is-personal" }), "Personal system"]),
    createEl(doc, "li", {}, [createEl(doc, "span", { class: "lc-map-swatch is-outside" }), "External or neutral"]),
  ])
  const layerKeyList = createEl(doc, "ul", { "aria-label": "Layer status" })
  for (const stateKey of LAYER_STATE_ORDER) {
    layerKeyList.append(
      createEl(doc, "li", {}, [
        createEl(doc, "span", { class: `lc-map-badge is-${stateKey}`, "aria-hidden": "true", text: LAYER_STATE_META[stateKey].sign }),
        LAYER_STATE_META[stateKey].name,
      ]),
    )
  }
  const keySection = createEl(doc, "div", { class: "lc-map-key" }, [
    typeKeyList,
    scopeKeyList,
    layerKeyList,
    createEl(doc, "p", {
      class: "lc-map-note",
      text: "An arrow points from the side that calls to the side that answers. For files it points from the writer to the reader.",
    }),
  ])

  if (options.showControls !== false) {
    controlsBar.append(levelsGroup, viewsGroup, layersGroup, lensesGroup, issuesButton, namesButton, zoomGroup, searchLabel)
    root.append(controlsBar)
  }
  root.append(warningsList, stage)
  if (options.showKey !== false) root.append(keySection)
  container.replaceChildren(root)

  return {
    root,
    levelsGroup,
    viewsGroup,
    layersGroup,
    lensesGroup,
    issuesButton,
    namesButton,
    zoomRefs,
    searchInput,
    warningsList,
    machinesCanvas,
    toolsCanvas,
    inspectorRefs,
    typeKeyList,
    layerKeyList,
  }
}

/** Return true when an edge matches the current search query, type/issue filters, level, view, and selection. */
export function isEdgeVisible(
  map: MapDocument,
  filter: MapFilterState,
  level: MapLevelId,
  edge: MapConnection | TopologyLink,
  toolById: ReadonlyMap<string, MapPart>,
  machineById: ReadonlyMap<string, TopologyNode>,
  issueContext?: {
    readonly issueNodeIds: ReadonlySet<string>
    readonly layerStore: ReadonlyMap<string, LayerSnapshot>
    readonly activeLayers: ReadonlySet<string>
  },
): boolean {
  if (filter.types.length > 0 && !filter.types.includes(edge.type)) return false
  if (
    filter.issuesOnly &&
    issueContext &&
    !isEdgeRelevantToIssues(edge, level, issueContext.issueNodeIds, issueContext.layerStore, issueContext.activeLayers)
  ) {
    return false
  }
  if (filter.search) {
    const byId = level === "tools" ? toolById : machineById
    const types = level === "tools" ? map.tools.types : (map.topology?.types ?? {})
    const a = byId.get(edge.from)
    const b = byId.get(edge.to)
    const label = level === "machines" ? (edge as TopologyLink).label : undefined
    const matches = [a?.name, a?.at, b?.name, b?.at, types[edge.type] ?? edge.type, label, edge.at, edge.what, String(edge.src ?? "")]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(filter.search)
    if (!matches) return false
  }
  if (level === "tools" && filter.lens !== null) {
    const toolEdge = edge as MapConnection
    if (!isEdgeInLens(filter.lens, toolEdge)) return false
    return filter.component === null || toolEdge.from === filter.component || toolEdge.to === filter.component
  }
  if (filter.component !== null) return edge.from === filter.component || edge.to === filter.component
  if (level !== "tools") return true
  const toolEdge = edge as MapConnection
  const views = map.tools.views
  const defaultWithout = views?.[0]?.without ?? []
  const isExtra =
    defaultWithout.length > 0 &&
    toolEdge.views !== undefined &&
    toolEdge.views.length > 0 &&
    toolEdge.views.every((id) => defaultWithout.includes(id))
  if (filter.machine !== null) {
    const machine = machineById.get(filter.machine)
    if (!machine) return false
    const members = getMachineMembers(machine, map.tools.components)
    return !isExtra && (members.has(toolEdge.from) || members.has(toolEdge.to))
  }
  const defaultView = views?.[0]?.id ?? "all"
  if (filter.view === defaultView) return !isExtra || filter.search !== ""
  return toolEdge.views ? toolEdge.views.includes(filter.view) : true
}

/** Update worst-status layer badges on every rendered tool and machine button. */
export function paintLayerBadges(
  map: MapDocument,
  toolBoxes: ReadonlyMap<string, HTMLButtonElement>,
  machineBoxes: ReadonlyMap<string, HTMLButtonElement>,
  machineById: ReadonlyMap<string, TopologyNode>,
  layerStore: ReadonlyMap<string, LayerSnapshot>,
  activeLayers: ReadonlySet<string>,
): void {
  const paintBadge = (button: HTMLButtonElement, states: readonly ("ok" | "attention" | "failed")[]): void => {
    const worst = findWorstLayerState(states)
    const badge = button.querySelector(".lc-map-badge") as HTMLSpanElement | null
    if (!badge) return
    badge.hidden = worst === null
    badge.className = worst ? `lc-map-badge is-${worst}` : "lc-map-badge"
    badge.textContent = worst ? LAYER_STATE_META[worst].sign : ""
    if (worst) {
      badge.setAttribute("role", "img")
      badge.setAttribute("aria-label", LAYER_STATE_META[worst].name)
    }
  }
  const partById = new Map(map.tools.components.map((part) => [part.id, part]))
  for (const [id, button] of toolBoxes) {
    paintBadge(button, collectPartLayerEntries(layerStore, activeLayers, partById.get(id) ?? id).map((r) => r.entry.state))
  }
  for (const [id, button] of machineBoxes) {
    const node = machineById.get(id)
    const memberIds = node ? [id, ...getMachineMembers(node, map.tools.components)] : [id]
    paintBadge(
      button,
      memberIds.flatMap((partId) =>
        collectPartLayerEntries(layerStore, activeLayers, partById.get(partId) ?? partId).map((r) => r.entry.state),
      ),
    )
  }
}
