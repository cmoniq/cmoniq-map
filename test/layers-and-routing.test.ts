import assert from "node:assert/strict"
import test from "node:test"
import {
  applyLayerSnapshot,
  beginLayerLoad,
  CLEARANCE_PX,
  collectConnectionLayerEntries,
  collectPartLayerEntries,
  computeMachineRoutes,
  computeNumberPositions,
  computeToolRoutes,
  createLayerStore,
  DEFAULT_LAYER_TIMEOUT_MS,
  DEFAULT_LINE_ICON,
  expireTimedOutLayers,
  findWorstLayerState,
  getLineIconPath,
  LINE_ICONS,
  listLoadingLayers,
  listUnavailableLayers,
  markLayerUnavailable,
  moveTowards,
  pointAlong,
  roundCorners,
  type BoxRect,
  type PixelPoint,
} from "../src/index.js"

test("layer state machine clears stale entries on reload/unavailable and enforces timeout", () => {
  assert.equal(DEFAULT_LAYER_TIMEOUT_MS, 10_000)

  const store = createLayerStore([
    {
      id: "layer-a",
      name: "Layer A",
      status: "ready",
      entries: [
        { part: "a", state: "ok", text: "Current" },
        { part: "b", state: "attention", text: "Outdated" },
      ],
    },
  ])
  const active = new Set(["layer-a", "layer-b"])

  assert.equal(collectPartLayerEntries(store, active, "a").length, 1)
  assert.equal(findWorstLayerState(["ok", "attention"]), "attention")
  assert.equal(findWorstLayerState(["ok", "failed", "attention"]), "failed")
  assert.equal(findWorstLayerState([]), null)

  // Starting a reload clears stale entries immediately so nothing stale looks healthy.
  beginLayerLoad(store, { id: "layer-a", name: "Layer A", startedAtMs: 1_000, timeoutMs: 5_000 })
  assert.equal(collectPartLayerEntries(store, active, "a").length, 0)
  assert.equal(listLoadingLayers(store, active).length, 1)

  // Before timeout: still loading.
  assert.deepEqual(expireTimedOutLayers(store, 5_999), [])
  assert.equal(store.get("layer-a")?.status, "loading")

  // At timeout: transitions to unavailable with explicit reason and zero entries.
  assert.deepEqual(expireTimedOutLayers(store, 6_000), ["layer-a"])
  assert.equal(store.get("layer-a")?.status, "unavailable")
  assert.match(store.get("layer-a")?.reason ?? "", /Timed out after 5000 ms/)
  assert.equal(listUnavailableLayers(store, active).length, 1)

  // Unavailable snapshots strip any accidental entries so unavailable layers never look healthy.
  applyLayerSnapshot(store, {
    id: "layer-b",
    name: "Layer B",
    status: "unavailable",
    reason: "tool not installed",
    entries: [{ part: "a", state: "ok", text: "should be stripped" }],
  })
  assert.equal(store.get("layer-b")?.entries.length, 0)
  assert.equal(collectPartLayerEntries(store, active, "a").length, 0)

  markLayerUnavailable(store, "layer-b", "connection refused")
  assert.equal(store.get("layer-b")?.reason, "connection refused")
})

test("collectPartLayerEntries matches MapPart.project without duplicating when id === project", () => {
  const store = createLayerStore([
    {
      id: "reqs",
      name: "Requirements",
      status: "ready",
      entries: [
        { part: "proj-a", state: "attention", text: "28 of 30 proven" },
        { part: "b-proj-a", state: "ok", text: "Instance healthy" },
      ],
    },
  ])
  const active = new Set(["reqs"])

  // Second instance with project: "proj-a" receives both its own entry and the project entry.
  const remoteEntries = collectPartLayerEntries(store, active, { id: "b-proj-a", project: "proj-a" })
  assert.equal(remoteEntries.length, 2)
  assert.deepEqual(
    remoteEntries.map((r) => r.entry.part).sort(),
    ["b-proj-a", "proj-a"],
  )

  // Instance with only project match (no direct id entry) inherits the project entry.
  const inheritedOnly = collectPartLayerEntries(store, active, { id: "c-proj-a", project: "proj-a" })
  assert.equal(inheritedOnly.length, 1)
  assert.equal(inheritedOnly[0].entry.part, "proj-a")

  // Primary instance where id === project must not duplicate its entry.
  const primaryEntries = collectPartLayerEntries(store, active, { id: "proj-a", project: "proj-a" })
  assert.equal(primaryEntries.length, 1)
  assert.equal(primaryEntries[0].entry.part, "proj-a")
})

test("collectConnectionLayerEntries returns only the entries of the same direction and type in active, ready layers", () => {
  const connection = { from: "a", to: "b", type: "http" }
  const entries = [
    { ...connection, state: "failed", text: "Address differs" },
    { from: "b", to: "a", type: "http", state: "ok", text: "Other direction" },
    { ...connection, type: "file", state: "ok", text: "Other type" },
  ] as const
  const store = createLayerStore([
    { id: "wiring", name: "Wiring", status: "ready", entries: [], connections: entries },
    { id: "off", name: "Switched off", status: "ready", entries: [], connections: entries },
    { id: "parts", name: "Only parts", status: "ready", entries: [] },
  ])
  const active = new Set(["wiring", "parts"])

  assert.deepEqual(collectConnectionLayerEntries(store, active, connection), [
    { layerName: "Wiring", entry: entries[0] },
  ])

  // A layer that is loading again or not available keeps no mark of an earlier answer.
  beginLayerLoad(store, { id: "wiring", name: "Wiring", startedAtMs: 1_000 })
  assert.deepEqual(collectConnectionLayerEntries(store, active, connection), [])
  applyLayerSnapshot(store, { id: "wiring", name: "Wiring", status: "unavailable", entries: [], connections: entries })
  assert.deepEqual(store.get("wiring")?.connections, [])
})

test("computeToolRoutes routes direct, bidirectional, and obstructed edges between a, b, c", () => {
  const centers = new Map<string, PixelPoint>([
    ["a", [100, 150]],
    ["b", [300, 150]],
    ["c", [500, 150]],
  ])
  const edges = [
    { from: "a", to: "b", type: "http" },
    { from: "b", to: "a", type: "cli" },
    { from: "a", to: "c", type: "file" }, // obstructed by b in the middle
    { from: "a", to: "b", type: "net", listOnly: true },
  ]
  const routes = computeToolRoutes(centers, edges, [600, 300])
  assert.equal(routes.length, 3, "listOnly edge is omitted from drawn SVG paths")

  for (const route of routes) {
    assert.ok(route.d.startsWith("M"), `route ${route.edgeIndex} starts with M`)
    assert.equal(route.d.includes("NaN"), false, `route ${route.edgeIndex} contains no NaN`)
  }

  // Bidirectional edges a->b and b->a use distinct bends so they do not overlap identically.
  assert.notEqual(routes[0].d, routes[1].d)

  // Route a->c clears the obstructing center b by at least CLEARANCE_PX (minus tiny float tolerance).
  const acPoints = routes[2].points
  const minDistToB = Math.min(...acPoints.map(([x, y]) => Math.hypot(x - 300, y - 150)))
  assert.ok(minDistToB >= CLEARANCE_PX - 1, `expected clearance >= ${CLEARANCE_PX}, got ${minDistToB}`)

  const numbered = computeNumberPositions(centers, routes, new Set([0, 1, 2]))
  assert.equal(numbered.size, 3)
})

test("computeMachineRoutes routes horizontal, vertical, and bypass links and skips listOnly", () => {
  const mapRect: BoxRect = { left: 0, top: 0, width: 900, height: 500 }
  const rects = new Map<string, BoxRect>([
    ["a", { left: 40, top: 40, width: 180, height: 70 }],
    ["b", { left: 40, top: 180, width: 180, height: 70 }],
    ["c", { left: 40, top: 320, width: 180, height: 70 }],
    ["d", { left: 600, top: 180, width: 180, height: 70 }],
  ])
  const links = [
    { from: "a", to: "b", type: "http", label: "Vertical" },
    { from: "a", to: "c", type: "vpn", label: "Bypass" },
    { from: "b", to: "d", type: "ssh", label: "Horizontal" },
    { from: "c", to: "d", type: "net", listOnly: true },
  ]
  const routes = computeMachineRoutes(rects, links, mapRect)
  assert.equal(routes.length, 3)
  for (const route of routes) {
    assert.equal(route.d.includes("NaN"), false)
    assert.ok(route.labelPos !== null)
  }
  assert.ok(routes[0].d.includes("L"), "adjacent vertical nodes connect with straight line")
  assert.ok(routes[1].d.includes("C"), "non-adjacent same-column nodes curve around via side")
  assert.ok(routes[2].d.includes("C"), "cross-column nodes connect via Bezier curve")
})

test("geometry helpers and icons handle degenerate inputs cleanly", () => {
  assert.deepEqual(moveTowards([10, 20], [10, 20], 5), [10, 20])
  assert.deepEqual(pointAlong([], 0.5), [0, 0])
  assert.deepEqual(pointAlong([[4, 8]], 0.5), [4, 8])
  assert.equal(roundCorners([[0, 0], [50, 0], [50, 50]]).includes("Q50 0"), true)
  assert.equal(getLineIconPath("desktop"), LINE_ICONS.desktop)
  assert.equal(getLineIconPath("nonexistent-icon"), LINE_ICONS[DEFAULT_LINE_ICON])
  assert.equal(getLineIconPath(undefined), LINE_ICONS[DEFAULT_LINE_ICON])
})
