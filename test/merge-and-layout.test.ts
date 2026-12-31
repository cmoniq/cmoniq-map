import assert from "node:assert/strict"
import test from "node:test"
import {
  createPublicMap,
  filterVisibleMap,
  mergeMaps,
  MIN_COLUMN_GAP,
  placeUnpositionedParts,
  prepareMapForRender,
  PRIVATE_ZONE_ID,
  PUBLIC_TYPE_LABELS,
  PUBLIC_VIEW_IDS,
  type MapDocument,
} from "../src/index.js"

function makeSyntheticBase(): MapDocument {
  return {
    version: 1,
    tools: {
      size: [5, 3],
      zones: [{ id: "main", name: "Main", icon: "desktop", frame: [0, 0, 5, 3] }],
      types: { ...PUBLIC_TYPE_LABELS },
      components: [
        { id: "a", name: "Part a", scope: "cmoniq", zone: "main", pos: [1, 1.5], icon: "chip" },
        { id: "b", name: "Part b", scope: "cmoniq", zone: "main", pos: [3.5, 1.5], icon: "list" },
      ],
      interfaces: [{ from: "a", to: "b", type: "http" }],
    },
  }
}

test("placeUnpositionedParts assigns non-overlapping coordinates beside public zones", () => {
  const base = makeSyntheticBase()
  const merged = mergeMaps(base, {
    tools: {
      components: [
        { id: "c", name: "Part c", scope: "personal", icon: "server" },
        { id: "d", name: "Part d", scope: "personal", icon: "plug" },
      ],
      interfaces: [
        { from: "b", to: "c", type: "cli", what: "Calls c" },
        { from: "c", to: "d", type: "file" },
      ],
    },
  })

  const partA = merged.tools.components.find((p) => p.id === "a")!
  const partB = merged.tools.components.find((p) => p.id === "b")!
  const partC = merged.tools.components.find((p) => p.id === "c")!
  const partD = merged.tools.components.find((p) => p.id === "d")!

  assert.deepEqual(partA.pos, [1, 1.5])
  assert.deepEqual(partB.pos, [3.5, 1.5])
  assert.equal(partC.zone, PRIVATE_ZONE_ID)
  assert.equal(partD.zone, PRIVATE_ZONE_ID)
  assert.ok(partC.pos && partC.pos[0] > 5, "private part c is placed to the right of main frame")
  assert.ok(partD.pos && Math.abs(partD.pos[0] - partC.pos[0]) >= MIN_COLUMN_GAP, "private parts keep column gap")
  assert.ok(merged.tools.zones.some((z) => z.id === PRIVATE_ZONE_ID && z.frame !== undefined))
  assert.ok(merged.tools.size && merged.tools.size[0] >= partD.pos![0])
})

test("placeUnpositionedParts fits new parts inside an existing framed zone without colliding", () => {
  const base = makeSyntheticBase()
  const laidOut = placeUnpositionedParts({
    ...base.tools,
    components: [
      ...base.tools.components,
      { id: "c", name: "Part c", scope: "personal", zone: "main", icon: "server" },
    ],
  })
  const placedC = laidOut.components.find((p) => p.id === "c")!
  assert.ok(placedC.pos !== undefined)
  for (const existing of [
    [1, 1.5],
    [3.5, 1.5],
  ]) {
    const sameRow = Math.abs(placedC.pos![1] - existing[1]) < 0.75
    if (sameRow) assert.ok(Math.abs(placedC.pos![0] - existing[0]) >= MIN_COLUMN_GAP)
  }
})

test("mergeMaps enriches matching public connections without duplicating them", () => {
  const base = makeSyntheticBase()
  const merged = mergeMaps(base, {
    tools: {
      interfaces: [{ from: "a", to: "b", type: "http", at: "http://127.0.0.1:8080", what: "Enriched" }],
    },
  })
  assert.equal(merged.tools.interfaces.length, 1)
  assert.equal(merged.tools.interfaces[0].at, "http://127.0.0.1:8080")
  assert.equal(merged.tools.interfaces[0].what, "Enriched")
})

test("createPublicMap exposes portable public views and mergeMaps merges overlay views additively", () => {
  const pub = createPublicMap()
  assert.deepEqual(
    (pub.tools.views ?? []).map((view) => view.id),
    PUBLIC_VIEW_IDS,
  )

  const base: MapDocument = {
    ...makeSyntheticBase(),
    tools: {
      ...makeSyntheticBase().tools,
      views: [
        { id: "all", name: "Overview", without: ["logs"] },
        { id: "turn", name: "Turn" },
        { id: "logs", name: "Logs" },
      ],
      interfaces: [{ from: "a", to: "b", type: "http", views: ["turn"] }],
    },
  }

  const merged = mergeMaps(base, {
    tools: {
      views: [
        { id: "all", name: "Overview", note: "Custom overview", without: ["checks", "logs"] },
        { id: "custom", name: "Custom view" },
      ],
      interfaces: [{ from: "a", to: "b", type: "http", what: "Enriched", views: ["turn", "custom"] }],
    },
  })

  assert.deepEqual(
    (merged.tools.views ?? []).map((view) => view.id),
    ["all", "turn", "logs", "custom"],
  )
  assert.deepEqual(merged.tools.views?.[0]?.without, ["checks", "logs"])
  assert.equal(merged.tools.views?.[0]?.note, "Custom overview")
  assert.deepEqual(merged.tools.interfaces[0]?.views, ["turn", "custom"])
})

test("filterVisibleMap keeps only installed Cmoniq tools plus neutral and non-Cmoniq parts", () => {
  const base = makeSyntheticBase()
  const withPrivate = mergeMaps(base, {
    tools: {
      components: [{ id: "c", name: "Part c", scope: "personal", pos: [6.5, 1.5] }],
      interfaces: [
        { from: "a", to: "c", type: "cli" },
        { from: "b", to: "c", type: "cli" },
      ],
    },
  })
  const onlyA = filterVisibleMap(withPrivate, ["a"])
  assert.deepEqual(
    onlyA.tools.components.map((p) => p.id),
    ["a", "c"],
  )
  assert.equal(onlyA.tools.interfaces.length, 1)
  assert.equal(onlyA.tools.interfaces[0].from, "a")
  assert.equal(onlyA.tools.interfaces[0].to, "c")

  // Public map with only wotter and rattorney installed shows the 2 tools + 5 neutrals and 13 connections.
  const publicSub = filterVisibleMap(createPublicMap(), ["wotter", "rattorney"])
  assert.equal(publicSub.tools.components.length, 7)
  assert.equal(publicSub.tools.interfaces.length, 13)
})

test("prepareMapForRender skips unknown connection types and reports a clear warning instead of failing", () => {
  const base = makeSyntheticBase()
  const docWithFutureType: MapDocument = {
    ...base,
    tools: {
      ...base.tools,
      components: [
        ...base.tools.components,
        { id: "c", name: "Part c", scope: "outside", zone: "main", pos: [2.25, 2.5], icon: "globe" },
      ],
      types: { ...base.tools.types, futureproto: "Future protocol" },
      interfaces: [
        { from: "a", to: "b", type: "http" },
        { from: "b", to: "c", type: "futureproto" },
        { from: "a", to: "c", type: "futureproto" },
      ],
    },
    topology: {
      columns: [["z1"]],
      zones: [{ id: "z1", name: "Zone" }],
      types: { http: "HTTP", futurelink: "Future link" },
      nodes: [
        { id: "a", zone: "z1", scope: "cmoniq", name: "Node a" },
        { id: "b", zone: "z1", scope: "outside", name: "Node b" },
      ],
      links: [
        { from: "a", to: "b", type: "http" },
        { from: "b", to: "a", type: "futurelink" },
      ],
    },
  }

  const prepared = prepareMapForRender(docWithFutureType)
  assert.equal(prepared.map.tools.components.length, 3)
  assert.equal(prepared.map.tools.interfaces.length, 1)
  assert.equal(prepared.map.tools.interfaces[0].type, "http")
  assert.equal(prepared.map.topology?.links.length, 1)
  assert.equal(prepared.warnings.length, 2)
  assert.equal(prepared.warnings[0].kind, "unknown-type")
  assert.equal(prepared.warnings[0].type, "futureproto")
  assert.equal(prepared.warnings[0].count, 2)
  assert.match(prepared.warnings[0].message, /Skipped 2 connections with unknown type "futureproto"/)
  assert.equal(prepared.warnings[1].level, "topology")
  assert.equal(prepared.warnings[1].type, "futurelink")
})
