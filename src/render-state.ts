import { createEl, createTypeSample } from "./dom-elements.js"
import { cloneLayerLens, collectActiveLayerLenses, collectLensPartIds } from "./lens.js"
import { getMachineMembers, type LineEntry } from "./render-canvas.js"
import type { MapChromeRefs } from "./render-chrome.js"
import type {
  LayerLens,
  LayerSnapshot,
  MapConnection,
  MapDocument,
  MapLevelId,
  MapSelectionState,
  TopologyLink,
  TopologyNode,
} from "./types.js"

export interface InteractiveMapState {
  level: MapLevelId
  view: string
  component: string | null
  machine: string | null
  lens: LayerLens | null
  search: string
  hovered: MapConnection | TopologyLink | null
  peeked: string | null
  allNames: boolean
  issuesOnly: boolean
  types: string[]
}

/** Return true when any selection, view, lens, search, issue, or connection-type filter is active. */
export function isMapStateFiltered(map: MapDocument, state: InteractiveMapState): boolean {
  const defaultView = map.tools.views?.[0]?.id ?? "all"
  return (
    state.component !== null ||
    state.machine !== null ||
    (state.level === "tools" && (state.lens !== null || state.view !== defaultView)) ||
    state.search !== "" ||
    state.issuesOnly ||
    state.types.length > 0
  )
}

/** Return an immutable snapshot of the interactive map selection state. */
export function snapshotMapSelectionState(
  state: InteractiveMapState,
  activeLayers: ReadonlySet<string>,
): MapSelectionState {
  return {
    level: state.level,
    view: state.view,
    component: state.component,
    machine: state.machine,
    lens: state.lens ? cloneLayerLens(state.lens) : null,
    search: state.search,
    allNames: state.allNames,
    issuesOnly: state.issuesOnly,
    types: [...state.types],
    activeLayers: [...activeLayers],
  }
}

/** Apply a partial selection update in place, returning whether level changed and whether lens ownership cleared. */
export function applySelectionChange(
  map: MapDocument,
  state: InteractiveMapState,
  change: Partial<Omit<MapSelectionState, "activeLayers">>,
  preserveLensOwner: boolean,
): { readonly levelChanged: boolean; readonly clearLensOwner: boolean } {
  const requestedLens = change.lens
  const nextLevel: MapLevelId =
    requestedLens !== undefined && requestedLens !== null
      ? "tools"
      : change.level === "machines" && map.topology === undefined
        ? "tools"
        : (change.level ?? state.level)
  const levelChanged = nextLevel !== state.level
  let clearLensOwner = false
  state.level = nextLevel
  if (change.view !== undefined) state.view = change.view
  if (change.component !== undefined) state.component = change.component
  if (change.machine !== undefined) state.machine = change.machine
  if (requestedLens !== undefined) {
    state.lens = requestedLens ? cloneLayerLens(requestedLens) : null
    if (!preserveLensOwner) clearLensOwner = true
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
    clearLensOwner = true
  }
  if (change.search !== undefined) state.search = change.search
  if (change.allNames !== undefined) state.allNames = change.allNames
  if (change.issuesOnly !== undefined) state.issuesOnly = change.issuesOnly
  if (change.types !== undefined) state.types = [...change.types]
  else if (levelChanged) state.types = []
  state.hovered = null
  state.peeked = null
  if (change.component || change.machine || state.lens !== null) state.view = map.tools.views?.[0]?.id ?? "all"
  return { levelChanged, clearLensOwner }
}

export interface PaintSelectionInput {
  readonly map: MapDocument
  readonly state: InteractiveMapState
  readonly filtered: boolean
  readonly issueNodeIds: ReadonlySet<string>
  readonly toolBoxes: ReadonlyMap<string, HTMLButtonElement>
  readonly machineBoxes: ReadonlyMap<string, HTMLButtonElement>
  readonly machineById: ReadonlyMap<string, TopologyNode>
  readonly toolLines: readonly LineEntry<MapConnection>[]
  readonly machineLines: readonly LineEntry<TopologyLink>[]
  readonly isEdgeShown: (level: MapLevelId, edge: MapConnection | TopologyLink) => boolean
}

/** Paint line opacity/emphasis, dimmed boxes, and visible node names for the active selection. */
export function paintMapSelection(input: PaintSelectionInput): void {
  const { map, state, filtered, issueNodeIds, toolBoxes, machineBoxes, machineById, toolLines, machineLines, isEdgeShown } = input
  const level = state.level
  const lines = level === "tools" ? toolLines : machineLines
  const boxes = level === "tools" ? toolBoxes : machineBoxes
  const edges = level === "tools" ? map.tools.interfaces : (map.topology?.links ?? [])

  const touched = new Set<string>(
    state.machine && machineById.has(state.machine)
      ? getMachineMembers(machineById.get(state.machine)!, map.tools.components)
      : [],
  )
  if (state.issuesOnly) {
    for (const id of issueNodeIds) touched.add(id)
  }
  if (level === "tools" && state.lens !== null) {
    const shownLensEdges = map.tools.interfaces.filter((edge) => isEdgeShown("tools", edge))
    for (const partId of collectLensPartIds(state.lens, shownLensEdges)) touched.add(partId)
  }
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
  if (state.issuesOnly && state.hovered === null && state.peeked === null) {
    for (const id of issueNodeIds) named.add(id)
  }
  if (level === "tools" && state.lens !== null && state.hovered === null && state.peeked === null) {
    for (const partId of touched) named.add(partId)
  }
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

/** Rebuild level and view selector buttons for the current map document. */
export function renderLevelAndViewButtons(
  doc: Document,
  levelsGroup: HTMLDivElement,
  viewsGroup: HTMLDivElement,
  map: MapDocument,
  onSelectLevel: (level: MapLevelId) => void,
  onSelectView: (viewId: string) => void,
): void {
  levelsGroup.replaceChildren()
  if (map.topology) {
    for (const [id, label] of [
      ["machines", "Machines and platforms"],
      ["tools", "Tools and services"],
    ] as const) {
      const button = createEl(doc, "button", { type: "button", class: "lc-button lc-button-small", "data-level": id, text: label })
      button.addEventListener("click", () => onSelectLevel(id))
      levelsGroup.append(button)
    }
  }
  levelsGroup.hidden = !map.topology

  viewsGroup.replaceChildren()
  for (const view of map.tools.views ?? []) {
    const button = createEl(doc, "button", { type: "button", class: "lc-button lc-button-small", "data-view": view.id, text: view.name })
    button.addEventListener("click", () => onSelectView(view.id))
    viewsGroup.append(button)
  }
}

/** Rebuild top-level lens focus buttons advertised by active ready runtime layers. */
export function renderLensButtons(
  doc: Document,
  lensesGroup: HTMLDivElement,
  state: InteractiveMapState,
  layerStore: ReadonlyMap<string, LayerSnapshot>,
  activeLayers: ReadonlySet<string>,
  onToggleLens: (lens: LayerLens, layerId?: string) => void,
): void {
  const available = collectActiveLayerLenses(layerStore, activeLayers)
  lensesGroup.replaceChildren()
  for (const { layerId, lens } of available) {
    const button = createEl(doc, "button", {
      type: "button",
      class: "lc-button lc-button-small",
      "data-lens": lens.id,
      "aria-pressed": String(state.lens?.id === lens.id),
      text: lens.title,
    })
    button.addEventListener("click", () => onToggleLens(lens, layerId))
    lensesGroup.append(button)
  }
  lensesGroup.hidden = state.level !== "tools" || available.length === 0
}

/** Rebuild runtime layer toggle buttons and legend visibility. */
export function renderLayerButtons(
  doc: Document,
  layersGroup: HTMLDivElement,
  layerKeyList: HTMLUListElement,
  layerStore: ReadonlyMap<string, LayerSnapshot>,
  activeLayers: Set<string>,
  onToggleLayer: () => void,
): void {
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
      onToggleLayer()
    })
    layersGroup.append(button)
  }
  layersGroup.hidden = layerStore.size === 0
  layerKeyList.hidden = layerStore.size === 0
}

/** Synchronize level/view/lens/issues/type-filter aria-pressed states, active canvas visibility, and interactive type key. */
export function syncMapControls(
  doc: Document,
  chrome: Pick<
    MapChromeRefs,
    "levelsGroup" | "viewsGroup" | "lensesGroup" | "issuesButton" | "namesButton" | "machinesCanvas" | "toolsCanvas" | "typeKeyList"
  >,
  map: MapDocument,
  state: InteractiveMapState,
  options: {
    readonly hasLayers: boolean
    readonly issueCount: number
    readonly onToggleType: (type: string) => void
  },
): void {
  for (const button of Array.from(chrome.levelsGroup.children) as HTMLElement[]) {
    button.setAttribute("aria-pressed", String(button.dataset.level === state.level))
  }
  for (const button of Array.from(chrome.viewsGroup.children) as HTMLElement[]) {
    button.setAttribute(
      "aria-pressed",
      String(state.component === null && state.machine === null && state.lens === null && button.dataset.view === state.view),
    )
  }
  for (const button of Array.from(chrome.lensesGroup.children) as HTMLElement[]) {
    button.setAttribute("aria-pressed", String(state.lens !== null && button.dataset.lens === state.lens.id))
  }
  chrome.viewsGroup.hidden = state.level !== "tools" || (map.tools.views?.length ?? 0) === 0
  chrome.lensesGroup.hidden = state.level !== "tools" || chrome.lensesGroup.children.length === 0
  chrome.issuesButton.hidden = !options.hasLayers
  chrome.issuesButton.setAttribute("aria-pressed", String(state.issuesOnly))
  chrome.issuesButton.textContent = options.issueCount > 0 ? `Issues only (${options.issueCount})` : "Issues only"
  chrome.namesButton.hidden = state.level !== "tools"
  chrome.namesButton.setAttribute("aria-pressed", String(state.allNames))
  chrome.machinesCanvas.hidden = state.level !== "machines"
  chrome.toolsCanvas.hidden = state.level !== "tools"
  const activeTypes = state.level === "tools" ? map.tools.types : (map.topology?.types ?? {})
  const entries = Object.entries(activeTypes)
  const existingButtons = Array.from(chrome.typeKeyList.querySelectorAll(".lc-map-type-filter")) as HTMLButtonElement[]
  const sameKeys =
    existingButtons.length === entries.length &&
    entries.every(([type], i) => existingButtons[i]?.getAttribute("data-type-filter") === type)
  if (sameKeys) {
    for (let i = 0; i < entries.length; i++) {
      existingButtons[i]!.setAttribute("aria-pressed", String(state.types.includes(entries[i]![0])))
    }
  } else {
    chrome.typeKeyList.replaceChildren(
      ...entries.map(([type, name]) => {
        const btn = createEl(
          doc,
          "button",
          {
            type: "button",
            class: "lc-map-type-filter",
            "data-type-filter": type,
            "aria-pressed": String(state.types.includes(type)),
          },
          [createTypeSample(doc, type), name],
        )
        btn.addEventListener("click", () => options.onToggleType(type))
        return createEl(doc, "li", {}, [btn])
      }),
    )
  }
}
