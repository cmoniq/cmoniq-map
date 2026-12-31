import assert from "node:assert/strict"
import test from "node:test"
import { createHostMapController } from "../src/host-map.js"
import { createMapDialogController } from "../src/host-dialog.js"
import { redrawToolsLines, type LineEntry } from "../src/render-canvas.js"
import { mountMap } from "../src/render-map.js"
import type { MapConnection, MapDocument } from "../src/types.js"
import { FakeDocument, type FakeElement } from "./dom-double.js"

function sampleMap(): MapDocument {
  return {
    tools: {
      size: [14, 7],
      types: { http: "HTTP", mcp: "MCP", cli: "Command" },
      views: [{ id: "all", name: "Overview" }],
      zones: [
        { id: "z1", name: "Zone A", frame: [0, 0, 7, 7] },
        { id: "z2", name: "Zone B", frame: [7, 0, 7, 7] },
      ],
      components: [
        { id: "a", name: "Part a", scope: "cmoniq", zone: "z1", pos: [2, 2] },
        { id: "b", name: "Part b", scope: "cmoniq", zone: "z1", pos: [5, 2] },
        { id: "c", name: "Part c", scope: "personal", zone: "z2", pos: [9, 2] },
        { id: "d", name: "Part d", scope: "outside", zone: "z2", pos: [12, 2] },
      ],
      interfaces: [
        { from: "a", to: "b", type: "http", what: "Call b" },
        { from: "b", to: "c", type: "mcp", what: "Serve c" },
        { from: "c", to: "d", type: "cli", what: "Run d" },
      ],
    },
    topology: {
      columns: [["mzone"]],
      types: { ssh: "SSH", net: "Network" },
      zones: [{ id: "mzone", name: "Cluster" }],
      nodes: [
        { id: "m1", name: "Node 1", scope: "cmoniq", zone: "mzone", members: ["a", "b"] },
        { id: "m2", name: "Node 2", scope: "personal", zone: "mzone", members: ["c", "d"] },
      ],
      links: [
        { from: "m1", to: "m2", type: "ssh", what: "Admin link" },
        { from: "m2", to: "m1", type: "net", what: "Telemetry" },
      ],
    },
  }
}

test("Issues only filter hides without layers, isolates flagged parts/edges, and clears on Clear/Escape", () => {
  const doc = new FakeDocument()
  const container = doc.createElement("div")
  const controller = mountMap(container as unknown as HTMLElement, sampleMap())

  const issuesBtn = container.querySelector(".lc-map-issues")!
  assert.equal(issuesBtn.hidden, true)

  controller.setLayer({
    id: "health",
    name: "Health",
    status: "ready",
    entries: [
      { part: "a", state: "ok", text: "Current" },
      { part: "b", state: "attention", text: "Needs update" },
    ],
  })

  assert.equal(issuesBtn.hidden, false)
  assert.equal(issuesBtn.textContent, "Issues only (1)")
  assert.equal(issuesBtn.getAttribute("aria-pressed"), "false")

  issuesBtn.click()
  assert.equal(controller.getState().issuesOnly, true)
  assert.equal(issuesBtn.getAttribute("aria-pressed"), "true")

  const rows = container.querySelector(".lc-map-panel-list")!.children
  assert.equal(rows.length, 2, "only edges touching flagged part b remain visible")
  assert.equal(rows.some((li) => li.textContent.includes("Run d")), false)

  const nodeB = container.querySelector('[data-part-id="b"]')!
  const nodeD = container.querySelector('[data-part-id="d"]')!
  assert.equal(nodeB.classList.contains("is-dim"), false)
  assert.equal(nodeB.classList.contains("is-named"), true)
  assert.equal(nodeD.classList.contains("is-dim"), true)

  // Updating layer so no issues remain updates button label and shows clear empty state
  controller.setLayer({
    id: "health",
    name: "Health",
    status: "ready",
    entries: [
      { part: "a", state: "ok", text: "Current" },
      { part: "b", state: "ok", text: "Current" },
    ],
  })
  assert.equal(issuesBtn.textContent, "Issues only")
  assert.match(container.querySelector(".lc-map-panel-list")!.textContent, /No connection with an open issue/)

  // Connection-level failure isolates only that connection without pulling in unrelated healthy edges
  controller.setLayer({
    id: "health",
    name: "Health",
    status: "ready",
    entries: [],
    connections: [{ from: "c", to: "d", type: "cli", state: "failed", text: "Broken CLI" }],
  })
  assert.equal(issuesBtn.textContent, "Issues only (1)")
  assert.equal(container.querySelector(".lc-map-panel-list")!.children.length, 1)
  assert.match(container.querySelector(".lc-map-panel-list")!.textContent, /Run d/)

  // Scoped Escape clears issuesOnly filter
  issuesBtn.focus()
  container.querySelector(".lc-map")!.dispatchEvent({ type: "keydown", key: "Escape" })
  assert.equal(controller.getState().issuesOnly, false)
  assert.equal(issuesBtn.getAttribute("aria-pressed"), "false")

  // Machines level aggregates member issues
  controller.select({ level: "machines" })
  controller.setLayer({
    id: "health",
    name: "Health",
    status: "ready",
    entries: [{ part: "b", state: "failed", text: "Stopped" }],
  })
  assert.equal(issuesBtn.textContent, "Issues only (1)")
  issuesBtn.click()
  assert.equal(container.querySelector(".lc-map-panel-list")!.children.length, 2)
  controller.destroy()
})

test("inspector endpoints render clickable neighbor hop buttons across tools and machines levels", () => {
  const doc = new FakeDocument()
  const container = doc.createElement("div")
  const controller = mountMap(container as unknown as HTMLElement, sampleMap())

  // With nothing selected, all endpoints are clickable buttons
  const initialJumps = container.querySelectorAll(".lc-map-row-end")
  assert.ok(initialJumps.length >= 6)

  // Select Part a -> Part a is static <strong>, Part b is clickable hop button
  controller.select({ component: "a" })
  const hopToB = container.querySelector('[data-jump-node="b"]')!
  assert.ok(hopToB)
  assert.equal(container.querySelector('[data-jump-node="a"]'), null)

  // Hop from a -> b -> c
  hopToB.click()
  assert.equal(controller.getState().component, "b")
  assert.equal(container.querySelector(".lc-map-panel-head")!.querySelector("h2")!.textContent, "Part b")

  const hopToC = container.querySelector('[data-jump-node="c"]')!
  assert.ok(hopToC)
  hopToC.click()
  assert.equal(controller.getState().component, "c")

  // Hop on machines level m1 -> m2
  controller.select({ level: "machines", component: "m1" })
  const hopToM2 = container.querySelector('[data-jump-node="m2"]')!
  assert.ok(hopToM2)
  hopToM2.click()
  assert.equal(controller.getState().component, "m2")
  controller.destroy()
})

test("interactive connection-type legend filters support multi-select, combine with issues, and reset cleanly", () => {
  const doc = new FakeDocument()
  const container = doc.createElement("div")
  const controller = mountMap(container as unknown as HTMLElement, sampleMap())

  const clickType = (type: string): void => {
    const btn = container.querySelector(`[data-type-filter="${type}"]`)
    assert.ok(btn, `expected type filter button for ${type}`)
    btn.click()
  }

  // Single-type filter
  clickType("http")
  assert.deepEqual(controller.getState().types, ["http"])
  assert.equal(container.querySelector('[data-type-filter="http"]')!.getAttribute("aria-pressed"), "true")
  assert.equal(container.querySelector(".lc-map-panel-list")!.children.length, 1)
  assert.match(container.querySelector(".lc-map-panel-list")!.textContent, /Call b/)

  // Multi-select second type
  clickType("cli")
  assert.deepEqual(controller.getState().types, ["http", "cli"])
  assert.equal(container.querySelector(".lc-map-panel-list")!.children.length, 2)

  // Toggle first type back off
  clickType("http")
  assert.deepEqual(controller.getState().types, ["cli"])
  assert.equal(container.querySelector(".lc-map-panel-list")!.children.length, 1)

  // Pairwise combination with issuesOnly when no cli edge has an issue
  controller.setLayer({
    id: "health",
    name: "Health",
    status: "ready",
    entries: [{ part: "a", state: "failed", text: "Down" }],
  })
  controller.select({ issuesOnly: true })
  assert.match(container.querySelector(".lc-map-panel-list")!.textContent, /No connection with an open issue/)

  // Switching level resets tool connection types
  controller.select({ level: "machines" })
  assert.deepEqual(controller.getState().types, [])
  clickType("ssh")
  assert.deepEqual(controller.getState().types, ["ssh"])
  assert.equal(container.querySelector(".lc-map-panel-list")!.children.length, 1)

  // Clear resets both types and issuesOnly
  container.querySelector(".lc-map-panel-head")!.querySelectorAll("button").find((b) => b.textContent === "Clear")!.click()
  assert.deepEqual(controller.getState().types, [])
  assert.equal(controller.getState().issuesOnly, false)
  controller.destroy()
})

test("tools-canvas zoom and Fit controls clamp bounds, keep 100% unscaled, and scale SVG coordinates accurately", () => {
  const doc = new FakeDocument()
  const container = doc.createElement("div")
  const controller = mountMap(container as unknown as HTMLElement, sampleMap())

  const zoomGroup = container.querySelector(".lc-map-zoom")!
  const outBtn = container.querySelector('[data-zoom="out"]')!
  const resetBtn = container.querySelector('[data-zoom="reset"]')!
  const inBtn = container.querySelector('[data-zoom="in"]')!
  const fitBtn = container.querySelector('[data-zoom="fit"]')!
  const scrollEl = container.querySelector(".lc-map-scroll")!
  const zoomStage = container.querySelector(".lc-map-zoom-stage")!
  const toolsCanvas = container.querySelector(".is-tools")!

  // Default 100% leaves inline layout clean
  assert.equal(zoomGroup.hidden, false)
  assert.equal(resetBtn.textContent, "100%")
  assert.equal(resetBtn.disabled, true)
  assert.equal(toolsCanvas.style.transform, "")
  assert.equal(zoomStage.style.width, "")

  // Zoom in clamps at 150%
  for (let i = 0; i < 6; i++) inBtn.click()
  assert.equal(resetBtn.textContent, "150%")
  assert.equal(inBtn.disabled, true)
  assert.equal(outBtn.disabled, false)
  assert.equal(toolsCanvas.style.transform, "scale(1.5)")

  // Zoom out clamps at 50%
  for (let i = 0; i < 10; i++) outBtn.click()
  assert.equal(resetBtn.textContent, "50%")
  assert.equal(outBtn.disabled, true)
  assert.equal(inBtn.disabled, false)
  assert.equal(toolsCanvas.style.transform, "scale(0.5)")

  // Reset restores unscaled default
  resetBtn.click()
  assert.equal(resetBtn.textContent, "100%")
  assert.equal(resetBtn.disabled, true)
  assert.equal(toolsCanvas.style.transform, "")
  assert.equal(zoomStage.style.width, "")

  // Fit shrinks wide 14-col map (1008px natural width) to fit 605px scroll container (~60%)
  scrollEl.clientWidth = 605
  fitBtn.click()
  assert.equal(fitBtn.getAttribute("aria-pressed"), "true")
  assert.equal(resetBtn.textContent, "60%")
  assert.equal(toolsCanvas.style.transform, "scale(0.6)")
  assert.equal(zoomStage.style.width, "605px")

  // Toggling Fit off returns to 100%
  fitBtn.click()
  assert.equal(fitBtn.getAttribute("aria-pressed"), "false")
  assert.equal(resetBtn.textContent, "100%")
  assert.equal(toolsCanvas.style.transform, "")

  // Switching to machines level hides zoom controls and tools scroll wrapper
  controller.select({ level: "machines" })
  assert.equal(zoomGroup.hidden, true)
  assert.equal(scrollEl.hidden, true)
  controller.destroy()

  // Direct unit check: redrawToolsLines divides getBoundingClientRect offsets by CSS scale
  const canvas = doc.createElement("div")
  canvas.offsetWidth = 800
  canvas.offsetHeight = 400
  canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 400, height: 200 }) // 0.5x scale

  const boxA = doc.createElement("button")
  boxA.getBoundingClientRect = () => ({ left: 10 + 50, top: 20 + 40, width: 20, height: 20 }) // unscaled center = (120, 100)
  const boxB = doc.createElement("button")
  boxB.getBoundingClientRect = () => ({ left: 10 + 250, top: 20 + 40, width: 20, height: 20 }) // unscaled center = (520, 100)

  const edge: MapConnection = { from: "a", to: "b", type: "http" }
  const strokePath = doc.createElement("path")
  const group = doc.createElement("g")
  group.append(strokePath)
  const entry: LineEntry<MapConnection> = {
    edgeIndex: 0,
    edge,
    path: group as unknown as SVGGElement,
    label: null,
  }
  const boxes = new Map<string, HTMLButtonElement>([
    ["a", boxA as unknown as HTMLButtonElement],
    ["b", boxB as unknown as HTMLButtonElement],
  ])
  const result = redrawToolsLines(canvas as unknown as HTMLDivElement, boxes, [entry], [edge])
  assert.deepEqual(result.centers.get("a"), [120, 100])
  assert.deepEqual(result.centers.get("b"), [520, 100])
})

test("createMapDialogController two-stage Escape clears active issuesOnly/type filters before closing", async () => {
  const doc = new FakeDocument()
  const triggerEl = doc.createElement("button")
  const modalEl = doc.createElement("div")
  modalEl.hidden = true
  const dialogEl = doc.createElement("div")
  const mountEl = doc.createElement("div")
  dialogEl.append(mountEl)
  modalEl.append(dialogEl)

  const host = createHostMapController({
    mountEl: mountEl as unknown as HTMLElement,
    loadMap: async () => ({ map: sampleMap() }),
    loadLayer: async () => ({ id: "health", name: "Health", status: "ready", entries: [] }),
    initialLayers: [],
  })
  const dialog = createMapDialogController({
    modalEl: modalEl as unknown as HTMLElement,
    dialogEl: dialogEl as unknown as HTMLElement,
    triggerEl: triggerEl as unknown as HTMLElement,
    host,
  })

  await dialog.open()
  const typeBtn = mountEl.querySelector('[data-type-filter="http"]')!
  typeBtn.click()
  typeBtn.focus()
  assert.deepEqual(host.getState()?.types, ["http"])

  // First Escape bubbles from mapRoot to doc: mapRoot clears filter & prevents default so dialog stays open
  const mapRoot = mountEl.querySelector(".lc-map") as FakeElement
  const firstEsc = {
    type: "keydown",
    key: "Escape",
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true
    },
  }
  mapRoot.dispatchEvent(firstEsc)
  doc.dispatchEvent(firstEsc)
  assert.equal(firstEsc.defaultPrevented, true)
  assert.equal(dialog.isOpen(), true)
  assert.deepEqual(host.getState()?.types, [])

  // Second Escape closes the dialog
  const secondEsc = {
    type: "keydown",
    key: "Escape",
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true
    },
  }
  mapRoot.dispatchEvent(secondEsc)
  doc.dispatchEvent(secondEsc)
  assert.equal(dialog.isOpen(), false)

  dialog.destroy()
  host.destroy()
})
