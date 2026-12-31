import assert from "node:assert/strict"
import test from "node:test"
import {
  applyLayerSnapshot,
  beginLayerLoad,
  collectActiveLayerLenses,
  collectLensEdgeStep,
  collectLensPartIds,
  createLayerStore,
  expireTimedOutLayers,
  isEdgeInLens,
  layerOwnsLens,
  markLayerUnavailable,
  mountMap,
  orderEdgesForLens,
  PUBLIC_TYPE_LABELS,
  type LayerLens,
  type MapDocument,
} from "../src/index.js"
import { FakeDocument } from "./dom-double.js"

function makeSyntheticMap(): MapDocument {
  return {
    version: 1,
    tools: {
      size: [6, 3],
      zones: [{ id: "main", name: "Main", icon: "desktop", frame: [0, 0, 6, 3] }],
      types: { ...PUBLIC_TYPE_LABELS },
      views: [
        { id: "all", name: "Overview", without: ["logs"] },
        { id: "flow", name: "Main flow" },
        { id: "logs", name: "Logs" },
      ],
      components: [
        { id: "a", name: "Part A", scope: "cmoniq", zone: "main", pos: [1, 1.5], icon: "chip" },
        { id: "b", name: "Part B", scope: "cmoniq", zone: "main", pos: [3, 1.5], icon: "list" },
        { id: "c", name: "Part C", scope: "cmoniq", zone: "main", pos: [5, 1.5], icon: "archive" },
      ],
      interfaces: [
        { from: "b", to: "c", type: "file", views: ["logs"] },
        { from: "a", to: "b", type: "http", views: ["flow"] },
        { from: "c", to: "a", type: "cli", views: ["flow"] },
      ],
    },
  }
}

test("pure lens helpers match directed edges, order by lens sequence, format steps, and collect parts", () => {
  const lens: LayerLens = {
    id: "path-1",
    title: "Path 1",
    note: "A -> B -> C",
    edges: [
      { from: "a", to: "b", type: "http", step: 1 },
      { from: "b", to: "c", type: "file", step: "2a" },
      { from: "a", to: "b", type: "http", step: 3 },
    ],
    parts: ["d"],
  }
  const mapEdges = [
    { from: "b", to: "c", type: "file" },
    { from: "a", to: "b", type: "http" },
    { from: "c", to: "a", type: "cli" },
  ] as const

  assert.equal(isEdgeInLens(lens, mapEdges[0]), true)
  assert.equal(isEdgeInLens(lens, mapEdges[2]), false)
  assert.equal(collectLensEdgeStep(lens, mapEdges[1]), "1, 3")
  assert.equal(collectLensEdgeStep(lens, mapEdges[0]), "2a")
  assert.equal(collectLensEdgeStep(lens, mapEdges[2]), null)

  const ordered = orderEdgesForLens(lens, [mapEdges[0], mapEdges[1]])
  assert.deepEqual(
    ordered.map((e) => `${e.from}->${e.to}`),
    ["a->b", "b->c"],
  )
  assert.deepEqual([...collectLensPartIds(lens, ordered)].sort(), ["a", "b", "c", "d"])
})

test("layer store normalizes ready lenses and clears lenses on loading, unavailable, and timeout", () => {
  const lens: LayerLens = {
    id: "lens-a",
    title: "Lens A",
    edges: [{ from: "a", to: "b", type: "http", step: 1 }],
  }
  const store = createLayerStore([
    {
      id: "layer-1",
      name: "Layer 1",
      status: "ready",
      entries: [{ part: "a", state: "ok", text: "Ready", details: [{ label: "Item", text: "Detail", lens }] }],
      lenses: [lens],
    },
  ])
  const active = new Set(["layer-1"])

  assert.equal(collectActiveLayerLenses(store, active).length, 1)
  assert.equal(layerOwnsLens(store, active, "layer-1", "lens-a"), true)

  beginLayerLoad(store, { id: "layer-1", name: "Layer 1", startedAtMs: 100, timeoutMs: 1_000 })
  assert.equal(collectActiveLayerLenses(store, active).length, 0)
  assert.equal(layerOwnsLens(store, active, "layer-1", "lens-a"), false)

  expireTimedOutLayers(store, 1_100)
  assert.equal(store.get("layer-1")?.status, "unavailable")
  assert.deepEqual(store.get("layer-1")?.lenses, [])

  applyLayerSnapshot(store, {
    id: "layer-1",
    name: "Layer 1",
    status: "unavailable",
    reason: "offline",
    entries: [],
    lenses: [lens],
  })
  assert.deepEqual(store.get("layer-1")?.lenses, [])

  markLayerUnavailable(store, "layer-1", "stopped")
  assert.deepEqual(store.get("layer-1")?.lenses, [])
})

test("mountMap supports detail-triggered and top-level edge lenses with step markers, live layer badges, and auto-clear", () => {
  const doc = new FakeDocument()
  const container = doc.createElement("div")
  const lens: LayerLens = {
    id: "path-ab-bc",
    title: "Path A to C",
    note: "Crosses http then file",
    edges: [
      { from: "a", to: "b", type: "http", step: 1 },
      { from: "b", to: "c", type: "file", step: "2a" },
    ],
  }

  const controller = mountMap(container as unknown as HTMLElement, makeSyntheticMap(), {
    initialLayers: [
      {
        id: "health",
        name: "Health",
        status: "ready",
        entries: [
          { part: "a", state: "ok", text: "Current" },
          { part: "b", state: "attention", text: "Needs update" },
        ],
        connections: [{ from: "a", to: "b", type: "http", state: "attention", text: "Port differs" }],
      },
      {
        id: "paths",
        name: "Paths",
        status: "ready",
        entries: [
          {
            part: "a",
            state: "ok",
            text: "1 path",
            details: [{ label: "Path A to C", text: "A -> B -> C", state: "ok", lens }],
          },
        ],
        lenses: [lens],
      },
    ],
  })

  // Top-level lens button is visible in .lc-map-lenses.
  const lensesGroup = container.querySelector(".lc-map-lenses")!
  assert.equal(lensesGroup.hidden, false)
  const topLensBtn = lensesGroup.querySelector('[data-lens="path-ab-bc"]')!
  assert.equal(topLensBtn.getAttribute("aria-pressed"), "false")

  // Selecting part A exposes the detail Focus button inside the inspector panel.
  controller.select({ component: "a" })
  const detailFocusBtn = container.querySelector(".lc-map-panel-layers")!.querySelector('[data-lens="path-ab-bc"]')!
  assert.equal(detailFocusBtn.textContent, "Focus")
  detailFocusBtn.click()

  // Activating the lens focuses only the two lens edges (including the log/file edge hidden on Overview),
  // orders them by lens sequence, preserves explicit step markers, and keeps live Health badges visible.
  assert.equal(controller.getState().lens?.id, "path-ab-bc")
  assert.equal(controller.getState().component, null)
  const panelTitle = container.querySelector(".lc-map-panel-head")!.querySelector("h2")!
  assert.equal(panelTitle.textContent, "Path A to C")

  const rowNumbers = container.querySelector(".lc-map-panel-list")!.querySelectorAll(".lc-map-number")
  assert.deepEqual(
    rowNumbers.map((n) => n.textContent),
    ["1", "2a"],
  )
  const rowText = container.querySelector(".lc-map-panel-list")!.textContent
  assert.match(rowText, /Health — Port differs/)
  assert.doesNotMatch(rowText, /Part C.*Part A/)

  const layerSummaryText = container.querySelector(".lc-map-panel-layers")!.textContent
  assert.match(layerSummaryText, /Health \(Part A\)/)
  assert.match(layerSummaryText, /Health \(Part B\)/)

  // Switching off the owning layer automatically clears its active lens.
  controller.setActiveLayers(["health"])
  assert.equal(controller.getState().lens, null)
  assert.equal(container.querySelector(".lc-map-lenses")!.hidden, true)

  // Programmatic select({ lens }) works independently and Escape clears it.
  controller.select({ lens })
  assert.equal(controller.getState().lens?.id, "path-ab-bc")
  const clearBtn = container.querySelector(".lc-map-panel-head")!.querySelector("button")!
  clearBtn.focus()
  container.querySelector(".lc-map")!.dispatchEvent({ type: "keydown", key: "Escape" })
  assert.equal(controller.getState().lens, null)

  controller.destroy()
})
