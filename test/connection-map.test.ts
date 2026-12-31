import assert from "node:assert/strict"
import { test } from "node:test"
import {
  CMONIQ_TOOL_IDS,
  checkConnections,
  createPublicMap,
  mergeMaps,
  PUBLIC_LIBRARIES,
  resolveConnectionMap,
  type MapSetting,
} from "../src/index.js"
import {
  B_ADDRESS,
  createBaseMap,
  createMachine,
  extendWith,
  fileSetting,
  type MachineOptions,
} from "./connection-machine-double.js"

function listPlaces(options: MachineOptions): Readonly<Record<string, string>> {
  const { connections } = resolveConnectionMap(createMachine(options), createBaseMap())
  return Object.fromEntries(
    connections.map(({ from, to, place, recommended }) => [`${from}->${to}`, recommended ? `${place} recommended` : place]),
  )
}

test("every connection is returned with its place, also of tools that are not installed", () => {
  const files = { "a/config.json": JSON.stringify({ next: B_ADDRESS }) }
  assert.deepEqual(listPlaces({ installed: ["a", "b", "e"], files }), {
    "a->b": "here",
    "c->a": "not-installed recommended",
    "c->b": "not-installed recommended",
    "f->a": "not-installed recommended",
    "d->e": "not-installed recommended",
    "e->f": "not-installed",
    "a->agents": "here",
  })
})

test("the caller decides first about the place, then the address, then the target", () => {
  const settings: readonly MapSetting[] = [{ env: "D_E_URL", value: "http://192.0.2.10:8003" }]
  const extension = extendWith({ from: "d", to: "e", type: "http", settings })
  assert.equal(listPlaces({ installed: [], extension })["d->e"], "not-installed recommended")
  assert.equal(listPlaces({ installed: ["d"], extension })["d->e"], "elsewhere recommended")
  const env = { D_E_URL: "http://192.0.2.10:8003" }
  assert.equal(listPlaces({ installed: ["d"], extension, env })["d->e"], "elsewhere")
  assert.equal(listPlaces({ installed: ["d"], extension, env, machineAddresses: ["192.0.2.10"] })["d->e"], "not-installed")
})

test("a recommended connection with an own value in effect has no mark", () => {
  const own = "http://127.0.0.1:9001"
  const settings = [fileSetting("a/config.json", "next", own)]
  const extension = extendWith({ from: "a", to: "b", type: "http", settings })
  const installed = ["a", "b"]
  assert.equal(listPlaces({ installed, extension })["a->b"], "here recommended")
  const files = { "a/config.json": JSON.stringify({ next: own }) }
  assert.equal(listPlaces({ installed, extension, files })["a->b"], "here")
  assert.equal(listPlaces({ installed, files })["a->b"], "here recommended")
})

test("libraries of both maps are joined, and a personal part gets a name and a scope", () => {
  const extension = extendWith(
    { from: "own", to: "a", type: "cli" },
    { tools: { components: [{ id: "own" }, { id: "a", what: "text" }], libraries: { lib: { what: "Shared", usedBy: ["own", "a"] } } } },
  )
  const { connections, libraries } = resolveConnectionMap(createMachine({ installed: ["a"], extension }), createBaseMap())
  assert.deepEqual(libraries, { lib: { what: "Shared", usedBy: ["a", "f", "own"] } })
  assert.equal(connections.at(-1)?.from, "own")

  const parts = mergeMaps(createBaseMap(), extension).tools.components
  const own = parts.find(({ id }) => id === "own")
  assert.deepEqual([own?.name, own?.scope], ["own", "personal"])
  const known = parts.find(({ id }) => id === "a")
  assert.deepEqual([known?.name, known?.scope, known?.what], ["a", "cmoniq", "text"])
})

test("the public map returns every public connection and library, and no result on an empty machine", () => {
  const publicMap = createPublicMap()
  for (const installed of [[], [...CMONIQ_TOOL_IDS]]) {
    const data = createMachine({ installed })
    const { connections, libraries } = resolveConnectionMap(data)
    assert.equal(connections.length, publicMap.tools.interfaces.length)
    assert.deepEqual(Object.keys(libraries), PUBLIC_LIBRARIES.map(({ id }) => id))
    assert.deepEqual(checkConnections(data).filter(({ result }) => result === "wrong"), [])
  }
})

test("the public libraries name only tools of the fixed list, in order and once", () => {
  for (const { id, usedBy } of PUBLIC_LIBRARIES) {
    for (const tool of [id, ...usedBy]) assert.ok(CMONIQ_TOOL_IDS.includes(tool), tool)
    assert.deepEqual(usedBy, [...new Set(usedBy)].sort(), id)
  }
})
