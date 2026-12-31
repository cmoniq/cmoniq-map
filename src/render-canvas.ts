import {
  createEl,
  createLineGroup,
  createLineIcon,
  createPartPicture,
  createSvg,
  placeElement,
  setLinePath,
} from "./dom-elements.js"
import { computeToolRoutes, type PixelPoint, type ToolRoute } from "./route-lines.js"
import { computeMachineRoutes, type BoxRect } from "./route-machines.js"
import type {
  MapConnection,
  MapDocument,
  MapLevelId,
  MapPart,
  RenderMapOptions,
  TopologyLevel,
  TopologyLink,
  TopologyNode,
} from "./types.js"

const ROW_PX = 96

export interface LineEntry<E> {
  readonly edgeIndex: number
  readonly edge: E
  readonly path: SVGGElement
  readonly label: HTMLSpanElement | null
}

export interface CanvasCallbacks {
  readonly resolveMark: RenderMapOptions["resolveMark"]
  readonly onChoose: (id: string) => void
  readonly onPeek: (id: string | null) => void
}

/** Resolve the tools-level component IDs running on a machines-level node. */
export function getMachineMembers(machine: TopologyNode, components: readonly MapPart[]): ReadonlySet<string> {
  if (machine.members === undefined) return new Set()
  if (typeof machine.members !== "string") return new Set(machine.members)
  const zoneIds = new Set(machine.members.split(" ").filter(Boolean))
  return new Set(components.filter((part) => part.zone !== undefined && zoneIds.has(part.zone)).map((part) => part.id))
}

function buildLevelLines(
  doc: Document,
  markerPrefix: string,
  level: MapLevelId,
  canvas: HTMLElement,
  types: Readonly<Record<string, string>>,
  edges: readonly (MapConnection | TopologyLink)[],
): LineEntry<MapConnection | TopologyLink>[] {
  const markers = Object.keys(types).map((type) =>
    createSvg(
      doc,
      "marker",
      {
        id: `${markerPrefix}-${level}-${type}`,
        viewBox: "0 0 8 8",
        refX: 7,
        refY: 4,
        markerWidth: 13,
        markerHeight: 13,
        markerUnits: "userSpaceOnUse",
        orient: "auto",
        class: "lc-map-marker",
        "data-type": type,
      },
      [createSvg(doc, "path", { d: "M0 0L8 4L0 8Z" })],
    ),
  )
  const pathsGroup = createSvg(doc, "g")
  canvas.append(
    createSvg(doc, "svg", { class: "lc-map-lines", "aria-hidden": "true" }, [
      createSvg(doc, "defs", {}, markers),
      pathsGroup,
    ]),
  )
  const entries: LineEntry<MapConnection | TopologyLink>[] = []
  edges.forEach((edge, edgeIndex) => {
    if (edge.listOnly) return
    const path = createLineGroup(doc, edge.type)
    const lastChild = path.lastElementChild
    if (lastChild) lastChild.setAttribute("marker-end", `url(#${markerPrefix}-${level}-${edge.type})`)
    pathsGroup.append(path)
    const text = level === "tools" ? "" : (edge as TopologyLink).label
    const label =
      text === undefined
        ? null
        : createEl(doc, "span", {
            class: level === "tools" ? "lc-map-number" : "lc-map-line-label",
            "aria-hidden": "true",
            text,
          })
    entries.push({ edgeIndex, edge, path, label })
  })
  return entries
}

/** Populate the machines/topology canvas DOM and return boxes + SVG line entries. */
export function buildMachinesCanvas(
  doc: Document,
  markerPrefix: string,
  canvas: HTMLElement,
  topology: TopologyLevel,
  callbacks: CanvasCallbacks,
): { readonly boxes: Map<string, HTMLButtonElement>; readonly lines: LineEntry<TopologyLink>[] } {
  canvas.replaceChildren()
  const boxes = new Map<string, HTMLButtonElement>()
  const lines = buildLevelLines(doc, markerPrefix, "machines", canvas, topology.types, topology.links) as LineEntry<TopologyLink>[]

  const buildZone = (zoneId: string): HTMLElement => {
    const zone = topology.zones.find((z) => z.id === zoneId)
    const nodes = topology.nodes.filter((item) => item.zone === zoneId)
    return createEl(doc, "section", { class: "lc-map-zone" }, [
      createEl(doc, "h2", {}, [...(zone?.icon ? [createLineIcon(doc, zone.icon)] : []), zone?.name ?? zoneId]),
      createEl(
        doc,
        "ul",
        { class: "lc-map-zone-list" },
        nodes.map((item) => {
          const textWrap = createEl(doc, "span", { class: "lc-map-box-text" }, [
            createEl(doc, "strong", { text: item.name }),
          ])
          if (item.at) textWrap.append(createEl(doc, "small", { text: item.at }))
          if (item.what) textWrap.append(createEl(doc, "span", { class: "lc-map-box-what", text: item.what }))
          for (const line of item.runs ?? []) {
            textWrap.append(createEl(doc, "span", { class: "lc-map-box-runs", text: line }))
          }
          const badge = createEl(doc, "span", { class: "lc-map-badge" })
          badge.hidden = true
          const button = createEl(
            doc,
            "button",
            {
              type: "button",
              class: `lc-map-box is-${item.scope}`,
              "aria-pressed": "false",
              "data-node-id": item.id,
            },
            [createPartPicture(doc, item, callbacks.resolveMark), textWrap, badge],
          )
          button.addEventListener("click", () => callbacks.onChoose(item.id))
          boxes.set(item.id, button)
          return createEl(doc, "li", {}, [button])
        }),
      ),
    ])
  }

  canvas.append(...topology.columns.map((zoneIds) => createEl(doc, "div", { class: "lc-map-column" }, zoneIds.map(buildZone))))
  for (const entry of lines) {
    if (entry.label) canvas.append(entry.label)
  }
  return { boxes, lines }
}

/** Populate the tools-level canvas DOM and return node buttons + SVG line entries. */
export function buildToolsCanvas(
  doc: Document,
  markerPrefix: string,
  canvas: HTMLElement,
  map: MapDocument,
  callbacks: CanvasCallbacks,
): { readonly boxes: Map<string, HTMLButtonElement>; readonly lines: LineEntry<MapConnection>[] } {
  canvas.replaceChildren()
  const boxes = new Map<string, HTMLButtonElement>()
  const size = map.tools.size ?? [10, 7]
  canvas.style.setProperty("--columns", String(size[0]))
  canvas.style.setProperty("--row", `${ROW_PX}px`)
  canvas.style.height = `${size[1] * ROW_PX}px`

  const lines = buildLevelLines(doc, markerPrefix, "tools", canvas, map.tools.types, map.tools.interfaces) as LineEntry<MapConnection>[]

  const buildNode = (item: MapPart): HTMLLIElement => {
    const [x, y] = item.pos ?? [1, 1]
    const badge = createEl(doc, "span", { class: "lc-map-badge" })
    badge.hidden = true
    const node = createEl(
      doc,
      "button",
      {
        type: "button",
        class: `lc-map-node is-${item.scope}`,
        "aria-pressed": "false",
        "aria-label": item.name,
        "data-part-id": item.id,
      },
      [
        createPartPicture(doc, item, callbacks.resolveMark),
        createEl(doc, "span", { class: "lc-map-node-name", "aria-hidden": "true", text: item.name }),
        badge,
      ],
    )
    node.style.setProperty("--x", String(x))
    node.style.setProperty("--y", String(y))
    node.addEventListener("click", () => callbacks.onChoose(item.id))
    for (const evt of ["pointerenter", "focus"] as const) {
      node.addEventListener(evt, () => callbacks.onPeek(item.id))
    }
    for (const evt of ["pointerleave", "blur"] as const) {
      node.addEventListener(evt, () => callbacks.onPeek(null))
    }
    boxes.set(item.id, node)
    return createEl(doc, "li", {}, [node])
  }

  const groups = map.tools.groups ?? []
  const renderedIds = new Set<string>()
  for (const zone of map.tools.zones) {
    const section = createEl(doc, "section", { "aria-label": zone.name })
    if (zone.frame) {
      const [x, y, w, h] = zone.frame
      const frame = createEl(doc, "div", { class: "lc-map-frame" }, [
        createEl(doc, "h2", {}, [...(zone.icon ? [createLineIcon(doc, zone.icon)] : []), zone.name]),
      ])
      frame.style.setProperty("--x", String(x))
      frame.style.setProperty("--y", String(y))
      frame.style.setProperty("--w", String(w))
      frame.style.setProperty("--h", String(h))
      section.append(frame)
      for (const group of groups.filter((g) => g.zone === zone.id)) {
        const groupParts = map.tools.components.filter((c) => c.zone === zone.id && c.group === group.id)
        if (groupParts.length === 0) continue
        const heading = createEl(doc, "h3", { class: "lc-map-group-name", text: group.name })
        heading.style.setProperty("--x", String(x))
        heading.style.setProperty("--y", String(group.y))
        groupParts.forEach((p) => renderedIds.add(p.id))
        section.append(heading, createEl(doc, "ul", {}, groupParts.map(buildNode)))
      }
    }
    const ungrouped = map.tools.components.filter((c) => c.zone === zone.id && !renderedIds.has(c.id))
    ungrouped.forEach((p) => renderedIds.add(p.id))
    if (ungrouped.length > 0) section.append(createEl(doc, "ul", {}, ungrouped.map(buildNode)))
    canvas.append(section)
  }

  const orphanParts = map.tools.components.filter((c) => !renderedIds.has(c.id))
  if (orphanParts.length > 0) canvas.append(createEl(doc, "ul", {}, orphanParts.map(buildNode)))
  for (const entry of lines) {
    if (entry.label) canvas.append(entry.label)
  }
  return { boxes, lines }
}

/** Recompute SVG paths for the tools canvas from live DOM bounding boxes (accounting for CSS zoom scale). */
export function redrawToolsLines(
  canvas: HTMLElement,
  boxes: ReadonlyMap<string, HTMLButtonElement>,
  lines: readonly LineEntry<MapConnection>[],
  edges: readonly MapConnection[],
): { readonly centers: Map<string, PixelPoint>; readonly routes: readonly ToolRoute[] } {
  const mapRect = canvas.getBoundingClientRect()
  if (mapRect.width === 0) return { centers: new Map(), routes: [] }
  const scaleX = canvas.offsetWidth > 0 ? mapRect.width / canvas.offsetWidth : 1
  const scaleY = canvas.offsetHeight > 0 ? mapRect.height / canvas.offsetHeight : scaleX
  const left = mapRect.left + canvas.clientLeft * scaleX
  const top = mapRect.top + canvas.clientTop * scaleY
  const centers = new Map<string, PixelPoint>()
  for (const [id, button] of boxes) {
    const rect = button.getBoundingClientRect()
    centers.set(id, [
      (rect.left + rect.width / 2 - left) / scaleX,
      (rect.top + rect.height / 2 - top) / scaleY,
    ])
  }
  const routes = computeToolRoutes(centers, edges, [canvas.clientWidth, canvas.clientHeight])
  const byEdge = new Map(routes.map((route) => [route.edgeIndex, route]))
  for (const line of lines) {
    const route = byEdge.get(line.edgeIndex)
    if (route) setLinePath(line.path, route.d)
  }
  return { centers, routes }
}

/** Recompute SVG paths and label positions for the machines canvas from live DOM rects. */
export function redrawMachinesLines(
  canvas: HTMLElement,
  boxes: ReadonlyMap<string, HTMLButtonElement>,
  lines: readonly LineEntry<TopologyLink>[],
  links: readonly TopologyLink[],
): void {
  const mapRect = canvas.getBoundingClientRect()
  if (mapRect.width === 0) return
  const rects = new Map<string, BoxRect>()
  for (const [id, button] of boxes) {
    const r = button.getBoundingClientRect()
    rects.set(id, { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom })
  }
  const labelHalfWidths = new Map<number, number>()
  for (const line of lines) {
    if (line.label) labelHalfWidths.set(line.edgeIndex, line.label.offsetWidth / 2)
  }
  const routes = computeMachineRoutes(
    rects,
    links,
    { left: mapRect.left, top: mapRect.top, width: mapRect.width, height: mapRect.height },
    labelHalfWidths,
  )
  const byEdge = new Map(routes.map((route) => [route.edgeIndex, route]))
  for (const line of lines) {
    const route = byEdge.get(line.edgeIndex)
    if (!route) continue
    setLinePath(line.path, route.d)
    if (line.label && route.labelPos) placeElement(line.label, route.labelPos[0], route.labelPos[1])
  }
}
