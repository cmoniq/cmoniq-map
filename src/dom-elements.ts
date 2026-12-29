import { getLineIconPath } from "./icons.js"
import type { MapPart, RenderMapOptions } from "./types.js"

const SVG_NS = "http://www.w3.org/2000/svg"
const DOUBLE_LINE_TYPES = new Set<string>(["vpn", "mcp"])

/** Create an HTML element with class, text, attributes, and children. */
export function createEl<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  props: Readonly<Record<string, string>> = {},
  children: readonly (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") node.className = value
    else if (key === "text") node.textContent = value
    else node.setAttribute(key, value)
  }
  node.append(...children)
  return node
}

/** Create an SVG element with attributes and children. */
export function createSvg<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  props: Readonly<Record<string, string | number>> = {},
  children: readonly Node[] = [],
): SVGElementTagNameMap[K] {
  const node = doc.createElementNS(SVG_NS, tag)
  for (const [key, value] of Object.entries(props)) {
    node.setAttribute(key, String(value))
  }
  node.append(...children)
  return node
}

/** Render a generic 24x24 stroke-only line icon from the built-in path table. */
export function createLineIcon(doc: Document, name: string | undefined): SVGSVGElement {
  return createSvg(doc, "svg", { class: "lc-map-icon", viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    createSvg(doc, "path", { d: getLineIconPath(name) }),
  ])
}

/** Render one SVG connection group (double-wall tube for standing channels, single path otherwise). */
export function createLineGroup(doc: Document, type: string, d = ""): SVGGElement {
  const isDouble = DOUBLE_LINE_TYPES.has(type)
  return createSvg(doc, "g", { class: "lc-map-line", "data-type": type }, [
    createSvg(doc, "path", { class: isDouble ? "lc-map-line-tube" : "lc-map-line-stroke", d }),
    ...(isDouble
      ? [
          createSvg(doc, "path", { class: "lc-map-line-gap", d }),
          createSvg(doc, "path", { class: "lc-map-line-head", d }),
        ]
      : []),
  ])
}

/** Render a compact 46x10 legend sample of one connection type. */
export function createTypeSample(doc: Document, type: string): SVGSVGElement {
  return createSvg(doc, "svg", { class: "lc-map-sample", viewBox: "0 0 46 10", "aria-hidden": "true" }, [
    createLineGroup(doc, type, "M2 5H44"),
  ])
}

/** Update the `d` attribute on every path layer inside a connection `<g>`. */
export function setLinePath(group: SVGGElement, d: string): void {
  for (const child of Array.from(group.children)) {
    child.setAttribute("d", d)
  }
}

/** Position an absolutely placed label or badge in pixels. */
export function placeElement(el: HTMLElement, x: number, y: number): void {
  el.style.left = `${x}px`
  el.style.top = `${y}px`
}

/**
 * Render a part's host-supplied mark image with automatic fallback to its generic
 * built-in stroke icon when `resolveMark` returns nothing or image loading fails.
 */
export function createPartPicture(
  doc: Document,
  item: Pick<MapPart, "id" | "mark" | "icon" | "scope">,
  resolveMark: RenderMapOptions["resolveMark"],
): HTMLElement | SVGSVGElement {
  const markUrl = resolveMark ? resolveMark(item) : null
  if (typeof markUrl === "string" && markUrl.trim() !== "") {
    const img = createEl(doc, "img", { src: markUrl, alt: "", width: "28", height: "28" })
    img.addEventListener("error", () => {
      img.replaceWith(createLineIcon(doc, item.icon))
    })
    return img
  }
  return createLineIcon(doc, item.icon)
}
