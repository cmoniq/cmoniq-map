import assert from "node:assert/strict"
import test from "node:test"
import {
  checkConnections,
  formatDoctorConnectionLines,
  selectDoctorConnections,
  type ConnectionData,
  type ConnectionFile,
} from "../src/index.js"

const PACKS = {
  core: ["rattorney", "rizzstructions"],
  alignment: ["rattorney", "rizzstructions", "reqcoon"],
  capacity: ["squirrelevant", "quotapus"],
  diagnosis: ["tracehound", "rattorney"],
  full: [
    "rattorney",
    "rizzstructions",
    "reqcoon",
    "squirrelevant",
    "quotapus",
    "tracehound",
    "reqflect",
    "converseal",
    "wotter",
  ],
} as const

function makeData(options: {
  readonly installedTools: readonly string[]
  readonly files?: Readonly<Record<string, ConnectionFile | string | Record<string, unknown>>>
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly extension?: ConnectionData["extension"]
}): ConnectionData {
  const files = options.files ?? {}
  return {
    installedTools: options.installedTools,
    machineAddresses: ["127.0.0.1"],
    env: options.env ?? {},
    extension: options.extension ?? { state: "absent", map: null },
    readFile(path, folder) {
      const key = folder === undefined ? path : `${folder}/${path}`
      const entry = Object.hasOwn(files, key) ? files[key] : Object.hasOwn(files, path) ? files[path] : undefined
      if (entry === undefined) {
        if (folder !== undefined && folder.startsWith("/missing")) return { state: "folder-missing" }
        return { state: "missing" }
      }
      if (typeof entry === "string") return { state: "read", text: entry }
      if ("state" in entry && typeof entry.state === "string") return entry as ConnectionFile
      return { state: "read", text: JSON.stringify(entry) }
    },
  }
}

const sqConfig = (url: string) => ({ "squirrelevant/config.json": { nextHops: { "/v1/chat/completions": url } } })
const shopExtension = (src: readonly string[]) => ({
  state: "loaded",
  map: {
    roots: { shop: "/shop", board: "/missing-board" },
    tools: {
      components: [{ id: "shop" }, { id: "pay" }],
      interfaces: [{ from: "shop", to: "pay", type: "http", src, proof: "PAY_URL" }],
    },
  },
})

function collectDoctorLines(tools: readonly string[], data: ConnectionData) {
  return tools.flatMap((tool) => {
    const report = selectDoctorConnections(tool, data)
    const lines = formatDoctorConnectionLines(report)
    return lines.length > 0 ? [{ tool, report, lines }] : []
  })
}

test("each of the five packs without extension and with nothing set produces no wrong result and no uninstalled tool", () => {
  for (const [name, tools] of Object.entries(PACKS)) {
    const data = makeData({ installedTools: tools })
    const checked = checkConnections(data)
    assert.equal(checked.some((r) => r.result === "wrong"), false, `pack ${name} had wrong result`)
    const installedSet = new Set<string>(tools)
    for (const entry of checked) {
      assert.equal(installedSet.has(entry.from), true, `pack ${name} reported uninstalled from ${entry.from}`)
      assert.equal(installedSet.has(entry.to), true, `pack ${name} reported uninstalled to ${entry.to}`)
    }
  }
})

test("squirrelevant alone with provider or local model server produces no doctor line", () => {
  for (const url of ["https://api.openai.com", "http://127.0.0.1:11434"]) {
    const data = makeData({ installedTools: ["squirrelevant"], files: sqConfig(url) })
    assert.deepEqual(collectDoctorLines(["squirrelevant"], data), [])
  }
})

test("squirrelevant + quotapus lifecycle: recommended -> removed (localhost) -> own port -> extension -> wrong", () => {
  // Recommended address -> proven, no doctor line.
  const recommended = makeData({
    installedTools: PACKS.capacity,
    files: sqConfig("http://127.0.0.1:8791"),
  })
  assert.deepEqual(checkConnections(recommended).map((r) => r.result), ["proven"])
  assert.deepEqual(collectDoctorLines(PACKS.capacity, recommended), [])

  // Quotapus removed with localhost -> not-installed with setting and address.
  const removed = makeData({
    installedTools: ["squirrelevant"],
    files: sqConfig("http://localhost:8791"),
  })
  const removedShown = collectDoctorLines(["squirrelevant"], removed)
  assert.equal(removedShown.length, 1)
  assert.equal(removedShown[0]?.report.results[0]?.result, "not-installed")
  assert.match(removedShown[0]?.lines[0] ?? "", /squirrelevant\/config\.json.*8791/)

  // Own port without personal extension -> proposed with both values.
  const ownPortNoExt = makeData({
    installedTools: PACKS.capacity,
    files: sqConfig("http://127.0.0.1:9791"),
  })
  const proposed = collectDoctorLines(PACKS.capacity, ownPortNoExt)
  assert.equal(proposed.length, 1)
  assert.equal(proposed[0]?.tool, "squirrelevant")
  assert.equal(proposed[0]?.report.results[0]?.result, "proposed")
  assert.match(proposed[0]?.lines[0] ?? "", /actual=http:\/\/127\.0\.0\.1:9791, recommended=http:\/\/127\.0\.0\.1:8791/)

  // Same own port in personal extension -> differs in checkConnections, NO line in doctor.
  const ownPortExt = makeData({
    installedTools: PACKS.capacity,
    files: sqConfig("http://127.0.0.1:9791"),
    extension: {
      state: "loaded",
      map: {
        tools: {
          interfaces: [
            {
              from: "squirrelevant",
              to: "quotapus",
              type: "http",
              settings: [
                { file: "squirrelevant/config.json", key: ["nextHops", "/v1/chat/completions"], value: "http://127.0.0.1:9791" },
              ],
            },
          ],
        },
      },
    },
  })
  assert.deepEqual(checkConnections(ownPortExt).map((r) => r.result), ["differs"])
  assert.deepEqual(collectDoctorLines(PACKS.capacity, ownPortExt), [])

  // Same own port in personal extension, then quotapus is removed -> not-installed.
  const ownPortRemoved = makeData({
    installedTools: ["squirrelevant"],
    files: sqConfig("http://127.0.0.1:9791"),
    extension: ownPortExt.extension,
  })
  assert.deepEqual(checkConnections(ownPortRemoved).map((r) => r.result), ["not-installed"])

  // Personal extension names a value the file does not have -> wrong.
  const wrongExt = makeData({
    installedTools: PACKS.capacity,
    files: sqConfig("https://api.openai.com"),
    extension: ownPortExt.extension,
  })
  assert.deepEqual(checkConnections(wrongExt).map((r) => r.result), ["wrong"])
})

test("unowned connections fall back to first doctor tool alphabetically only when wotter is not installed", () => {
  // Broken quote without wotter -> rattorney (first alphabetically) shows wrong; rizzstructions shows nothing.
  const brokenShop = makeData({
    installedTools: PACKS.core,
    files: { "/shop/pay.ts": "export const PAYMENT = 1" },
    extension: shopExtension(["shop:pay.ts"]),
  })
  const brokenShown = collectDoctorLines(PACKS.core, brokenShop)
  assert.equal(brokenShown.length, 1)
  assert.equal(brokenShown[0]?.tool, "rattorney")
  assert.equal(brokenShown[0]?.report.results[0]?.result, "wrong")

  // Missing shop folder without wotter -> rattorney shows count 1; rizzstructions shows nothing.
  const missingShop = makeData({
    installedTools: PACKS.core,
    extension: shopExtension(["board:a.yml"]),
  })
  const missingShown = collectDoctorLines(PACKS.core, missingShop)
  assert.equal(missingShown.length, 1)
  assert.equal(missingShown[0]?.tool, "rattorney")
  assert.equal(missingShown[0]?.report.otherUnownedCount, 1)
  assert.match(missingShown[0]?.lines[0] ?? "", /^1 other connection check result/)

  // When wotter IS installed, no tool's doctor shows unowned fallback results (wotter map check owns them).
  const withWotter = makeData({
    installedTools: [...PACKS.core, "wotter"],
    files: { "/shop/pay.ts": "export const PAYMENT = 1" },
    extension: shopExtension(["shop:pay.ts"]),
  })
  assert.deepEqual(collectDoctorLines([...PACKS.core, "wotter"], withWotter), [])

  // Quote holding in second file while first root folder is missing -> proven.
  const secondFileProves = makeData({
    installedTools: PACKS.core,
    files: { "/shop/pay.ts": "export const PAY_URL = 'https://pay.example'" },
    extension: shopExtension(["board:a.yml", "shop:pay.ts"]),
  })
  assert.deepEqual(checkConnections(secondFileProves).map((r) => r.result), ["proven"])
})

test("elsewhere, full suite with unset env vars, and invalid JSON extension behave as specified", () => {
  // reqcoon with rattorney on another machine -> elsewhere with address.
  const remote = makeData({
    installedTools: ["reqcoon"],
    extension: {
      state: "loaded",
      map: {
        tools: {
          interfaces: [
            { from: "reqcoon", to: "rattorney", type: "http", settings: [{ env: "REQCOON_RATTORNEY_URL", value: "http://192.0.2.10:8787" }] },
          ],
        },
      },
    },
  })
  const remoteShown = collectDoctorLines(["reqcoon"], remote)
  assert.equal(remoteShown.length, 1)
  assert.equal(remoteShown[0]?.report.results[0]?.result, "elsewhere")
  assert.equal(remoteShown[0]?.report.results[0]?.address, "http://192.0.2.10:8787")

  // Full suite, settings file followed, env vars not visible -> exactly two not-checkable lines.
  const full = makeData({
    installedTools: PACKS.full,
    files: sqConfig("http://127.0.0.1:8791"),
  })
  const fullShown = collectDoctorLines(PACKS.full, full)
  const fullResults = fullShown.flatMap((item) => item.report.results.map((r) => `${item.tool}:${r.result}`))
  assert.deepEqual(fullResults.sort(), ["reqcoon:not-checkable", "rizzstructions:not-checkable"])

  // Invalid JSON extension -> reason invalid_json, no private text, still checks recommended connections.
  const invalidExt = makeData({
    installedTools: PACKS.capacity,
    files: sqConfig("http://127.0.0.1:8791"),
    extension: { state: "invalid", map: null, reason: "invalid_json" },
  })
  const invReport = selectDoctorConnections("squirrelevant", invalidExt)
  assert.equal(invReport.extensionInvalid, "invalid_json")
  const invLines = formatDoctorConnectionLines(invReport)
  assert.equal(invLines.length, 1)
  assert.match(invLines[0] ?? "", /invalid_json/)
})
