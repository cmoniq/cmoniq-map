import { createEl, createSvg, createTypeSample } from "./dom-elements.js"
import {
  collectConnectionLayerEntries,
  collectPartLayerEntries,
  LAYER_STATE_META,
  listLoadingLayers,
  listUnavailableLayers,
  type PartLayerRecord,
} from "./layers.js"
import { collectLensEdgeStep, collectLensPartIds, orderEdgesForLens } from "./lens.js"
import { getMachineMembers } from "./render-canvas.js"
import type {
  LayerLens,
  LayerSnapshot,
  MapConnection,
  MapDocument,
  MapLevelId,
  MapPart,
  MapWarning,
  RenderMapOptions,
  TopologyLink,
  TopologyNode,
} from "./types.js"

export interface InspectorRefs {
  readonly panel: HTMLElement
  readonly title: HTMLElement
  readonly note: HTMLElement
  readonly facts: HTMLElement
  readonly diveButton: HTMLButtonElement
  readonly clearButton: HTMLButtonElement
  readonly layersDetails: HTMLDetailsElement
  readonly layersSummary: HTMLElement
  readonly layersList: HTMLUListElement
  readonly list: HTMLUListElement
}

export interface InspectorInput {
  readonly doc: Document
  readonly refs: InspectorRefs
  readonly map: MapDocument
  readonly level: MapLevelId
  readonly view: string
  readonly component: string | null
  readonly machine: string | null
  readonly lens: LayerLens | null
  readonly search: string
  readonly issuesOnly: boolean
  readonly types: readonly string[]
  readonly filtered: boolean
  readonly shownEdges: readonly (MapConnection | TopologyLink)[]
  readonly toolById: ReadonlyMap<string, MapPart>
  readonly machineById: ReadonlyMap<string, TopologyNode>
  readonly layerStore: ReadonlyMap<string, LayerSnapshot>
  readonly activeLayers: ReadonlySet<string>
  readonly resolveDocs: RenderMapOptions["resolveDocs"]
  readonly resolvePartLink?: RenderMapOptions["resolvePartLink"]
  readonly onHover: (edge: MapConnection | TopologyLink | null) => void
  readonly onSelectNode: (nodeId: string) => void
  readonly onToggleLens: (lens: LayerLens, layerId?: string) => void
}

/** Render unknown-type warnings, unavailable-layer banners, and loading-layer indicators. */
export function renderNotices(
  doc: Document,
  list: HTMLUListElement,
  warnings: readonly MapWarning[],
  layerStore: ReadonlyMap<string, LayerSnapshot>,
  activeLayers: ReadonlySet<string>,
): void {
  const items: HTMLLIElement[] = []
  for (const warning of warnings) {
    items.push(createEl(doc, "li", { class: "lc-map-warning", role: "status", text: warning.message }))
  }
  for (const layer of listUnavailableLayers(layerStore, activeLayers)) {
    const reason = layer.reason ? ` (${layer.reason})` : ""
    items.push(
      createEl(doc, "li", {
        class: "lc-map-warning is-unavailable",
        role: "status",
        text: `${layer.name}: not available${reason}.`,
      }),
    )
  }
  for (const layer of listLoadingLayers(layerStore, activeLayers)) {
    items.push(
      createEl(doc, "li", { class: "lc-map-warning", role: "status" }, [
        createEl(doc, "span", { class: "lc-loading" }, [
          createEl(doc, "span", { class: "lc-loading-icon", "aria-hidden": "true" }),
          createEl(doc, "span", { text: `${layer.name}: loading...` }),
        ]),
      ]),
    )
  }
  list.replaceChildren(...items)
  list.hidden = items.length === 0
}

function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href)
}

function createOpenLink(doc: Document, href: string): HTMLAnchorElement {
  return createEl(doc, "a", {
    href,
    ...(isExternalHref(href) ? { target: "_blank", rel: "noopener noreferrer" } : {}),
    text: "Open",
  })
}

interface InspectorLayerItem {
  readonly record: PartLayerRecord
  readonly memberLabel?: string
}

function collectInspectorLayerItems(input: InspectorInput, chosenTool: MapPart | null, chosenMachine: TopologyNode | null): readonly InspectorLayerItem[] {
  const { level, component, lens, map, shownEdges, toolById, layerStore, activeLayers } = input
  if (component === null) {
    if (level !== "tools" || lens === null) return []
    const items: InspectorLayerItem[] = []
    const seen = new Set<string>()
    for (const partId of collectLensPartIds(lens, shownEdges as readonly MapConnection[])) {
      const member = toolById.get(partId)
      const memberLabel = member?.name ?? partId
      for (const record of collectPartLayerEntries(layerStore, activeLayers, member ?? partId)) {
        const key = `${record.layerId}\0${partId}\0${record.entry.part}\0${record.entry.state}\0${record.entry.text}`
        if (seen.has(key)) continue
        seen.add(key)
        items.push({ record, memberLabel })
      }
    }
    return items
  }
  if (level === "tools") {
    return collectPartLayerEntries(layerStore, activeLayers, chosenTool ?? component).map((record) => ({ record }))
  }
  const items: InspectorLayerItem[] = []
  const seenMachine = new Set<string>()
  for (const record of collectPartLayerEntries(layerStore, activeLayers, component)) {
    const key = `${record.layerId}\0${record.entry.part}\0${record.entry.state}\0${record.entry.text}`
    if (seenMachine.has(key)) continue
    seenMachine.add(key)
    items.push({ record })
  }
  if (chosenMachine) {
    for (const memberId of getMachineMembers(chosenMachine, map.tools.components)) {
      const member = toolById.get(memberId)
      const memberLabel = member?.name ?? memberId
      for (const record of collectPartLayerEntries(layerStore, activeLayers, member ?? memberId)) {
        const key = `${record.layerId}\0${memberId}\0${record.entry.part}\0${record.entry.state}\0${record.entry.text}`
        if (seenMachine.has(key)) continue
        seenMachine.add(key)
        items.push({ record, memberLabel })
      }
    }
  }
  return items
}

/** Render the side inspector panel with title, layer breakdown, and numbered connections. */
export function renderInspectorPanel(input: InspectorInput): void {
  const { doc, refs, map, level, view, component, machine, lens, search, filtered, shownEdges, toolById, machineById } = input
  const chosenTool = level === "tools" && component ? toolById.get(component) ?? null : null
  const chosenMachine =
    level === "machines" && component
      ? machineById.get(component) ?? null
      : machine
        ? machineById.get(machine) ?? null
        : null
  const chosen = level === "tools" ? chosenTool : chosenMachine
  const activeLens = level === "tools" ? lens : null
  const activeView = level === "tools" ? map.tools.views?.find((v) => v.id === view) : undefined
  const unit = level === "tools" ? "connection" : "link"
  const displayedEdges =
    activeLens !== null
      ? orderEdgesForLens(activeLens, shownEdges as readonly MapConnection[])
      : shownEdges

  refs.title.textContent =
    activeLens !== null && component === null
      ? activeLens.title
      : machine && chosenMachine
        ? `Tools on ${chosenMachine.name}`
        : chosen?.name ?? activeView?.name ?? (level === "tools" ? "Tools and services" : "Machines and platforms")
  refs.note.textContent =
    activeLens !== null && component === null
      ? (activeLens.note ?? "")
      : (chosen?.what ?? activeView?.note ?? "")

  const facts = [`${displayedEdges.length} ${unit}${displayedEdges.length === 1 ? "" : "s"}`]
  if (chosen?.at) facts.push(chosen.at)
  refs.facts.replaceChildren(facts.join(", "))
  if (chosenTool && input.resolvePartLink) {
    const resolvedLink = input.resolvePartLink(chosenTool)
    if (resolvedLink && typeof resolvedLink.href === "string" && resolvedLink.href.trim().length > 0) {
      const href = resolvedLink.href.trim()
      const label =
        typeof resolvedLink.label === "string" && resolvedLink.label.trim().length > 0
          ? resolvedLink.label.trim()
          : "Open cockpit"
      refs.facts.append(
        " ",
        createEl(doc, "a", {
          href,
          "data-part-cockpit-link": chosenTool.id,
          ...(isExternalHref(href) ? { target: "_blank", rel: "noopener noreferrer" } : {}),
          text: label,
        }),
      )
    }
  }
  if (chosen?.docs) {
    const href = input.resolveDocs ? input.resolveDocs(chosen.docs) : map.docsBase ? `${map.docsBase}${chosen.docs}` : chosen.docs
    refs.facts.append(" ", createEl(doc, "a", { href, text: "Documentation" }))
  }

  const activeItems = collectInspectorLayerItems(input, chosenTool, chosenMachine)
  const unavailable = listUnavailableLayers(input.layerStore, input.activeLayers)
  const showLayerBox = (component !== null || activeLens !== null) && (activeItems.length > 0 || unavailable.length > 0)
  refs.layersDetails.hidden = !showLayerBox
  if (showLayerBox) {
    const hasIssue = activeItems.some((item) => item.record.entry.state !== "ok") || unavailable.length > 0
    refs.layersSummary.textContent = `Layers: ${activeItems.length} reported${unavailable.length > 0 ? `, ${unavailable.length} not available` : ""}`
    const rows: HTMLLIElement[] = []
    for (const { record, memberLabel } of activeItems) {
      const meta = LAYER_STATE_META[record.entry.state]
      const heading = memberLabel ? `${record.layerName} (${memberLabel})` : record.layerName
      const textBlock = createEl(doc, "div", {}, [
        createEl(doc, "strong", { text: heading }),
        createEl(doc, "span", { text: ` — ${record.entry.text}` }),
      ])
      if (record.entry.link) textBlock.append(" ", createOpenLink(doc, record.entry.link))
      rows.push(
        createEl(doc, "li", {}, [
          createEl(doc, "span", { class: `lc-map-badge is-${record.entry.state}`, role: "img", "aria-label": meta.name, text: meta.sign }),
          textBlock,
        ]),
      )
      for (const detail of record.entry.details ?? []) {
        const detailState = detail.state ?? record.entry.state
        const detailBlock = createEl(doc, "div", {}, [
          createEl(doc, "strong", { text: detail.label }),
          createEl(doc, "span", { text: ` — ${detail.text}` }),
        ])
        if (detail.lens) {
          const detailLens = detail.lens
          const pressed = activeLens?.id === detailLens.id
          const focusBtn = createEl(doc, "button", {
            type: "button",
            class: "lc-button lc-button-small",
            "data-lens": detailLens.id,
            "aria-pressed": String(pressed),
            text: pressed ? "Focused" : "Focus",
          })
          focusBtn.addEventListener("click", () => input.onToggleLens(detailLens, record.layerId))
          detailBlock.append(" ", focusBtn)
        }
        if (detail.link) detailBlock.append(" ", createOpenLink(doc, detail.link))
        rows.push(
          createEl(doc, "li", {}, [
            createEl(doc, "span", {
              class: `lc-map-badge is-${detailState}`,
              role: "img",
              "aria-label": LAYER_STATE_META[detailState].name,
              text: LAYER_STATE_META[detailState].sign,
            }),
            detailBlock,
          ]),
        )
      }
    }
    for (const layer of unavailable) {
      rows.push(
        createEl(doc, "li", {}, [
          createEl(doc, "span", { class: "lc-map-badge is-unavailable", role: "img", "aria-label": "Not available", text: "–" }),
          createEl(doc, "div", {}, [
            createEl(doc, "strong", { text: layer.name }),
            createEl(doc, "span", { text: ` — not available${layer.reason ? ` (${layer.reason})` : ""}` }),
          ]),
        ]),
      )
    }
    refs.layersList.replaceChildren(...rows)
    refs.layersDetails.open = hasIssue || activeLens !== null
  }

  const memberCount = level === "machines" && chosenMachine ? getMachineMembers(chosenMachine, map.tools.components).size : 0
  refs.diveButton.hidden = memberCount === 0
  refs.diveButton.textContent = memberCount === 1 ? "Show its connections to the tools" : `Show the ${memberCount} parts on it`

  const types = level === "tools" ? map.tools.types : (map.topology?.types ?? {})
  const renderEndNode = (nodeId: string, label: string): HTMLElement => {
    const canJump = nodeId !== component && (level === "tools" ? toolById.has(nodeId) : machineById.has(nodeId))
    if (!canJump) return createEl(doc, "strong", { text: label })
    const btn = createEl(doc, "button", {
      type: "button",
      class: "lc-map-row-end",
      "data-jump-node": nodeId,
      text: label,
    })
    btn.addEventListener("click", () => input.onSelectNode(nodeId))
    return btn
  }
  refs.list.replaceChildren(
    ...displayedEdges.map((edge, index) => {
      const fromName = (level === "tools" ? toolById.get(edge.from)?.name : machineById.get(edge.from)?.name) ?? edge.from
      const toName = (level === "tools" ? toolById.get(edge.to)?.name : machineById.get(edge.to)?.name) ?? edge.to
      const arrow = createSvg(doc, "svg", { viewBox: "0 0 16 16", role: "img", "aria-label": "to" }, [
        createSvg(doc, "path", { d: "M1 8h13M9 3l5 5-5 5" }),
      ])
      const stepLabel =
        activeLens !== null
          ? (collectLensEdgeStep(activeLens, edge as MapConnection) ?? String(index + 1))
          : String(index + 1)
      const rowChildren: HTMLElement[] = [
        createEl(doc, "p", { class: "lc-map-row-ends" }, [
          ...(level === "tools" && filtered ? [createEl(doc, "span", { class: "lc-map-number", text: stepLabel })] : []),
          renderEndNode(edge.from, fromName),
          arrow,
          renderEndNode(edge.to, toName),
        ]),
      ]
      const marks = level === "tools" ? collectConnectionLayerEntries(input.layerStore, input.activeLayers, edge) : []
      for (const { layerName, entry } of marks) {
        const { name, sign } = LAYER_STATE_META[entry.state]
        rowChildren.push(
          createEl(doc, "p", { class: "lc-map-row-mark" }, [
            createEl(doc, "span", { class: `lc-map-badge is-${entry.state}`, role: "img", "aria-label": name, text: sign }),
            createEl(doc, "span", { text: `${layerName} — ${entry.text}` }),
          ]),
        )
      }
      if (edge.what) rowChildren.push(createEl(doc, "p", { class: "lc-map-row-what", text: edge.what }))
      const atNodes: (Node | string)[] = [createTypeSample(doc, edge.type), createEl(doc, "span", { text: types[edge.type] ?? edge.type })]
      if (edge.at) atNodes.push(createEl(doc, "code", { text: edge.at }))
      rowChildren.push(createEl(doc, "p", { class: "lc-map-row-at" }, atNodes))
      if (edge.src) {
        rowChildren.push(
          createEl(doc, "details", {}, [
            createEl(doc, "summary", { text: "Source" }),
            ...(typeof edge.src === "string" ? edge.src.split(", ") : edge.src).map((s) => createEl(doc, "code", { text: s })),
          ]),
        )
      }
      const row = createEl(doc, "li", {}, rowChildren)
      row.addEventListener("pointerenter", () => input.onHover(edge))
      row.addEventListener("pointerleave", () => input.onHover(null))
      return row
    }),
  )
  if (displayedEdges.length === 0) {
    refs.list.append(
      createEl(doc, "li", {
        text: search
          ? "Nothing matches this search on this level."
          : input.issuesOnly
            ? "No connection with an open issue matches the active layers and filters."
            : input.types.length > 0
              ? "No visible connection matches the selected connection types."
              : activeLens !== null
                ? "No visible connection belongs to this focus lens."
                : "No connection is known for this part.",
      }),
    )
  }
  refs.list.scrollTop = 0
  refs.clearButton.disabled = !filtered
  refs.panel.classList.toggle("is-open", component !== null || activeLens !== null)
}
