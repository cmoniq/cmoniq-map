import assert from "node:assert/strict"
import { test } from "node:test"
import {
  checkConnections,
  isDeclarationProvenConnection,
  resolveInstalledParts,
  withoutProSuffix,
  type CheckedConnection,
  type MapConnection,
  type MapSetting,
} from "../src/index.js"
import {
  A_ADDRESS,
  B_ADDRESS,
  createBaseMap,
  createMachine,
  E_ADDRESS,
  extendWith,
  fileSetting,
  type MachineOptions,
} from "./connection-machine-double.js"

const OWN_ADDRESS = "http://127.0.0.1:9001"
const FULL_SUITE = ["a", "b", "c", "d", "e", "f"]
const ALL_VARIABLES = { A_ENDPOINT: A_ADDRESS, D_E_URL: E_ADDRESS, D_E_TOKEN: "secret-text" }
const ownPort: MapConnection = {
  from: "a",
  to: "b",
  type: "http",
  settings: [fileSetting("a/config.json", "next", OWN_ADDRESS)],
}

function check(options: MachineOptions): readonly CheckedConnection[] {
  return checkConnections(createMachine(options), createBaseMap())
}

function listResults(options: MachineOptions): readonly string[] {
  return check(options).map(({ from, to, result }) => `${from}->${to} ${result}`)
}

function checkOne(options: MachineOptions): CheckedConnection {
  const results = check(options)
  assert.equal(results.length, 1, JSON.stringify(results))
  return results[0]
}

const nextOfA = (value: unknown): Record<string, string> => ({ "a/config.json": JSON.stringify({ next: value }) })
const endpointOfC = (value: unknown): Record<string, string> => ({ "c/config.json": JSON.stringify({ endpoint: value }) })

test("installations without a personal extension give only results that concern them", () => {
  const cases: readonly (readonly [string, MachineOptions, readonly string[]])[] = [
    ["one tool with another target", { installed: ["a"], files: nextOfA("https://provider.example") }, []],
    ["one tool with a local target", { installed: ["a"], files: nextOfA("http://127.0.0.1:11434") }, []],
    ["one tool with nothing set", { installed: ["a"] }, []],
    ["both tools, recommended", { installed: ["a", "b"], files: nextOfA(B_ADDRESS) }, ["a->b proven"]],
    ["both tools, other target", { installed: ["a", "b"], files: nextOfA(OWN_ADDRESS) }, ["a->b proposed"]],
    ["both tools, nothing set", { installed: ["a", "b"] }, ["a->b proposed"]],
    ["target removed", { installed: ["a"], files: nextOfA(B_ADDRESS) }, ["a->b not-installed"]],
    ["removed, localhost", { installed: ["a"], files: nextOfA("http://localhost:8001") }, ["a->b not-installed"]],
    ["removed, IPv6", { installed: ["a"], files: nextOfA("http://[::1]:8001/v1") }, ["a->b not-installed"]],
    ["caller removed", { installed: ["b"], files: nextOfA(B_ADDRESS) }, []],
    ["unreadable file", { installed: ["a", "b"], files: { "a/config.json": null } }, ["a->b not-checkable"]],
    ["invalid JSON", { installed: ["a", "b"], files: { "a/config.json": "{" } }, ["a->b not-checkable"]],
  ]
  for (const [name, options, expected] of cases) assert.deepEqual(listResults(options), expected, name)
})

test("of the recommendations for one setting only one counts", () => {
  const cases: readonly (readonly [string, MachineOptions, readonly string[]])[] = [
    ["the one in effect", { installed: ["c", "a", "b"], files: endpointOfC(B_ADDRESS) }, ["a->b proposed", "c->b proven"]],
    ["in effect, target removed", { installed: ["c"], files: endpointOfC(`${A_ADDRESS}/`) }, ["c->a not-installed"]],
    ["the installed target", { installed: ["c", "b"] }, ["c->b proposed"]],
    ["the first of two", { installed: ["c", "a", "b"], files: nextOfA(B_ADDRESS) }, ["a->b proven", "c->a proposed"]],
    ["no target installed", { installed: ["c"] }, []],
  ]
  for (const [name, options, expected] of cases) assert.deepEqual(listResults(options), expected, name)
})

test("the full suite is quiet when every recommendation is followed", () => {
  const files = { ...nextOfA(B_ADDRESS), ...endpointOfC(A_ADDRESS) }
  const proven = ["a->b", "c->a", "f->a", "d->e"].map((name) => `${name} proven`)
  assert.deepEqual(listResults({ installed: FULL_SUITE, files, env: ALL_VARIABLES }), proven)

  const hidden = check({ installed: FULL_SUITE, files })
  assert.deepEqual(
    hidden.filter(({ result }) => result !== "proven").map(({ from, result }) => `${from} ${result}`),
    ["f not-checkable", "d not-checkable"],
  )
  assert.equal(hidden[2].reason, "the environment variable A_ENDPOINT is not set here")
  assert.match(hidden[2].wayOut ?? "", /name the file that sets A_ENDPOINT/)
})

test("a value of the personal extension that differs from the recommendation is judged once", () => {
  const extension = extendWith(ownPort)
  const results = check({ installed: ["a", "b"], extension, files: nextOfA(OWN_ADDRESS) })
  const setting = "a/config.json (next)"
  assert.deepEqual(results, [
    {
      from: "a",
      to: "b",
      type: "http",
      result: "differs",
      values: [{ setting, recommended: B_ADDRESS, actual: OWN_ADDRESS }],
    },
  ])
  assert.deepEqual(listResults({ installed: ["a"], extension, files: nextOfA(OWN_ADDRESS) }), ["a->b not-installed"])

  const wrong = checkOne({ installed: ["a", "b"], extension, files: nextOfA("https://provider.example") })
  assert.equal(wrong.result, "wrong")
  assert.equal(wrong.reason, `${setting} is https://provider.example, not ${OWN_ADDRESS}`)
  assert.ok(wrong.wayOut)
  assert.equal(checkOne({ installed: ["a", "b"], extension }).reason, `${setting} is not set`)
})

test("a value of the personal extension that equals the recommendation is proven, not different", () => {
  const settings = [fileSetting("a/config.json", "next", "http://localhost:8001")]
  const extension = extendWith({ ...ownPort, settings })
  assert.deepEqual(listResults({ installed: ["a", "b"], extension, files: nextOfA(B_ADDRESS) }), ["a->b proven"])
})

test("a proposal shows both values, the reason and the way out", () => {
  const proposed = checkOne({ installed: ["a", "b"], files: nextOfA(OWN_ADDRESS) })
  assert.deepEqual(proposed.values, [{ setting: "a/config.json (next)", recommended: B_ADDRESS, actual: OWN_ADDRESS }])
  assert.equal(proposed.reason, `a/config.json (next) is ${OWN_ADDRESS}, not ${B_ADDRESS}`)
  assert.match(proposed.wayOut ?? "", /recommended value/)
  assert.equal(checkOne({ installed: ["a", "b"] }).values?.[0].actual, null)
  assert.equal(checkOne({ installed: ["a", "b"], files: nextOfA([1]) }).values?.[0].actual, "a list or an object")
})

test("a missing target shows the setting that still points to it", () => {
  const missing = checkOne({ installed: ["a"], files: nextOfA("http://localhost:8001") })
  assert.equal(missing.reason, `b is not installed, but a/config.json (next) is ${B_ADDRESS}`)
  assert.equal(missing.wayOut, "install b, or remove the setting")

  const settings: readonly MapSetting[] = [{ env: "D_E_TOKEN", "secret": true }, { env: "D_E_URL", value: OWN_ADDRESS }]
  const extension = extendWith({ from: "d", to: "e", type: "http", settings })
  const env = { D_E_TOKEN: "secret-text", D_E_URL: OWN_ADDRESS }
  assert.equal(checkOne({ installed: ["d"], extension, env }).reason, `e is not installed, but D_E_URL is ${OWN_ADDRESS}`)
})

test("a number in the map is compared with the text of an environment variable", () => {
  const extension = extendWith({ from: "a", to: "own", type: "http", settings: [{ env: "OWN_PORT", value: 9001 }] })
  assert.deepEqual(listResults({ installed: ["a"], extension, env: { OWN_PORT: "9001" } }), ["a->own proven"])
  assert.deepEqual(listResults({ installed: ["a"], extension, env: { OWN_PORT: "9002" } }), ["a->own wrong"])
})

test("another machine is shown with its address, also when nothing else can be checked", () => {
  const settings: readonly MapSetting[] = [{ env: "D_E_URL", value: "http://192.0.2.10:8003/api" }]
  const extension = extendWith({ from: "d", to: "e", type: "http", settings })
  const result = { from: "d", to: "e", type: "http", result: "elsewhere", address: "http://192.0.2.10:8003" }
  assert.deepEqual(check({ installed: ["d"], extension }), [result])
  assert.deepEqual(listResults({ installed: ["a"], extension }), ["d->e not-checkable"])

  const env = { D_E_URL: "http://192.0.2.10:8003" }
  const own = { installed: ["d", "e"], extension, env, machineAddresses: ["192.0.2.10"] }
  assert.deepEqual(listResults(own), ["d->e differs"])
})

test("a tunnel to a personal part replaces the recommendation for the same setting", () => {
  const settings: readonly MapSetting[] = [{ env: "D_E_URL", value: E_ADDRESS }]
  const extension = extendWith({ from: "d", to: "own", type: "http", settings })
  assert.deepEqual(listResults({ installed: ["d", "e"], extension, env: ALL_VARIABLES }), ["d->own proven"])
})

test("a quote holds when one file contains it, whatever the other files are", () => {
  const quote = (src: readonly string[]): MachineOptions => ({
    installed: ["a"],
    extension: extendWith({ from: "own", to: "own", type: "http", src, proof: "PAY_URL" }),
    files: { "/shop/pay.ts": "const url = PAY_URL", "/shop/other.ts": "PAYMENT", "/shop/locked.ts": null },
    missingFolders: ["/board"],
  })
  assert.equal(checkOne(quote(["board:a.yml", "shop:pay.ts"])).result, "proven")
  assert.equal(checkOne(quote(["shop:locked.ts", "shop:pay.ts"])).result, "proven")
  assert.equal(checkOne(quote(["shop:other.ts", "shop:gone.ts"])).result, "wrong")
  assert.equal(checkOne(quote(["shop:other.ts"])).reason, 'no file in "src" contains "PAY_URL"')

  const absent = checkOne(quote(["shop:other.ts", "board:a.yml"]))
  assert.equal(absent.result, "not-checkable")
  assert.equal(absent.reason, 'the folder of the root "board" is not on this machine')
  assert.equal(checkOne(quote(["shop:locked.ts"])).reason, "the file shop:locked.ts cannot be read")
})

test("a variable with a source is searched in the file, with its name and its value", () => {
  const variable = (text: string): MachineOptions => ({
    installed: ["d", "e"],
    extension: extendWith({
      from: "d",
      to: "e",
      type: "http",
      src: ["shop:env"],
      settings: [{ env: "D_E_URL", value: OWN_ADDRESS }, { env: "D_E_TOKEN", "secret": true }],
    }),
    files: { "/shop/env": text },
  })
  assert.equal(checkOne(variable(`D_E_URL=${OWN_ADDRESS}\nD_E_TOKEN=x`)).result, "differs")
  assert.equal(checkOne(variable(`D_E_URL=${OWN_ADDRESS}`)).result, "wrong")
  assert.equal(checkOne(variable("D_E_URL=\nD_E_TOKEN=x")).result, "wrong")
})

test("a connection that names an unknown part, root or source is wrong", () => {
  const own = { from: "a", to: "own", type: "http" }
  const cases: readonly (readonly [MapConnection, string])[] = [
    [{ ...own, to: "gone" }, 'the map has no part "gone"'],
    [{ ...own, from: "gone" }, 'the map has no part "gone"'],
    [{ ...own, src: ["other:file"], proof: "x" }, '"roots" has no folder for "other"'],
    [{ ...own, src: ["file"], proof: "x" }, '"src" names "file" without a root'],
    [{ ...own, src: "shop:file", proof: "x" }, '"src" is no list of files for "x"'],
  ]
  for (const [connection, reason] of cases) {
    const result = checkOne({ installed: ["a"], extension: extendWith(connection) })
    assert.deepEqual([result.result, result.reason], ["wrong", reason])
    assert.ok(result.wayOut, reason)
  }
})

test("a connection without a proof is unproven, unless the base map holds it", () => {
  const unproven = { from: "a", to: "own", type: "http", src: "a note for readers" }
  const result = checkOne({ installed: ["a"], extension: extendWith(unproven) })
  assert.equal(result.result, "unproven")
  assert.ok(result.reason && result.wayOut)

  assert.deepEqual(listResults({ installed: ["e", "f"], extension: extendWith({ from: "e", to: "f", type: "cli" }) }), [])
  const newType = { from: "e", to: "f", type: "file" }
  assert.deepEqual(listResults({ installed: ["e", "f"], extension: extendWith(newType) }), ["e->f unproven"])
  assert.deepEqual(listResults({ installed: ["e"], extension: extendWith(newType) }), ["e->f not-installed"])
})

test("a Pro package counts as its tool, and a library as installed with its user", () => {
  const files = nextOfA(OWN_ADDRESS)
  const pro = extendWith({ ...ownPort, from: "a-pro" })
  assert.deepEqual(listResults({ installed: ["a-pro", "b"], extension: pro, files }), ["a-pro->b differs"])
  assert.deepEqual(listResults({ installed: ["a-pro", "b"], files: nextOfA(B_ADDRESS) }), ["a->b proven"])

  const library = extendWith({ from: "own", to: "lib", type: "file" })
  assert.deepEqual(listResults({ installed: ["f"], extension: library, env: ALL_VARIABLES }).slice(0, 1), ["own->lib unproven"])
  assert.deepEqual(listResults({ installed: ["b"], extension: library }), ["own->lib not-installed"])

  // Only the library `middle` uses the library `deep`, and `deep` stands before `middle`.
  const { tools } = createBaseMap()
  const base = { tools: { ...tools, libraries: { deep: { usedBy: ["middle"] }, middle: { usedBy: ["b"] } } } }
  const chain = extendWith({ from: "own", to: "deep", type: "file" })
  const checkChain = (installed: readonly string[]): readonly string[] =>
    checkConnections(createMachine({ installed, extension: chain }), base).map(({ result }) => result)
  assert.deepEqual(checkChain(["b"]), ["unproven"])
  assert.deepEqual(checkChain(["e"]), ["not-installed"])
})

test("no result contains a secret or the credentials of an address", () => {
  const hidden = "secret-text"
  const login = `user:${hidden}@`
  const address = `http://${login}127.0.0.1:9001/v1?key=${hidden}`
  const extension = extendWith({ ...ownPort, settings: [fileSetting("a/config.json", "next", address)] })
  const proposedD = { installed: ["d", "e"], env: { D_E_URL: address, D_E_TOKEN: hidden } }
  const installations: readonly MachineOptions[] = [
    proposedD,
    { installed: ["a", "b"], files: nextOfA(address) },
    { installed: ["a", "b"], extension, files: nextOfA(address) },
    { installed: ["a", "b"], extension, files: nextOfA(`https://${hidden}@provider.example`) },
    { installed: ["a"], extension, files: nextOfA(address) },
  ]
  const results = installations.flatMap(check)
  assert.deepEqual(results.map(({ result }) => result), ["proposed", "proposed", "differs", "wrong", "not-installed"])
  assert.ok(!JSON.stringify(results).includes(hidden), JSON.stringify(results))
})

test("a secret that is not set is named without a value", () => {
  const file: MapSetting = { file: "a/config.json", key: ["token"], "secret": true }
  const extension = extendWith({ from: "a", to: "own", type: "http", settings: [file] })
  const result = checkOne({ installed: ["a"], extension })
  assert.deepEqual([result.result, result.reason], ["wrong", "a/config.json (token) is not set"])
  const files = { "a/config.json": '{"token":"secret-text"}' }
  assert.deepEqual(listResults({ installed: ["a"], extension, files }), ["a->own proven"])

  // Every object inherits `toString`; only a key that stands in the file counts.
  const inherited = extendWith({ from: "a", to: "own", type: "http", settings: [{ ...file, key: ["toString"] }] })
  assert.deepEqual(listResults({ installed: ["a"], extension: inherited, files }), ["a->own wrong"])
})

test("resolveInstalledParts, withoutProSuffix, and isDeclarationProvenConnection match map rules", () => {
  const base = createBaseMap()
  const tools = new Set(["a", "b", "c", "d", "e", "f", "lib"])
  assert.equal(withoutProSuffix("a-pro", tools), "a")
  assert.equal(withoutProSuffix("own-pro", tools), "own-pro")

  const installed = resolveInstalledParts(createMachine({ installed: ["a-pro"] }), base)
  assert.equal(installed.has("a"), true)
  assert.equal(installed.has("lib"), true)
  assert.equal(installed.has("b"), false)

  assert.equal(isDeclarationProvenConnection({ from: "a", to: "b", type: "http" }, base), true)
  assert.equal(isDeclarationProvenConnection({ from: "a-pro", to: "b", type: "http" }, base), true)
  assert.equal(isDeclarationProvenConnection({ from: "a", to: "own", type: "http" }, base), false)
  assert.equal(isDeclarationProvenConnection({ from: "registry", to: "a", type: "file" }, base), false)
  assert.equal(isDeclarationProvenConnection({ from: "a", to: "logs", type: "file" }, base), false)
  assert.equal(isDeclarationProvenConnection({ from: "agents", to: "a", type: "mcp" }, base), false)
})
