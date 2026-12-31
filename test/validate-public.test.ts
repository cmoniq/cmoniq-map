import assert from "node:assert/strict"
import test from "node:test"
import {
  assertValidPublicInterfaces,
  CMONIQ_TOOL_IDS,
  NEUTRAL_PART_IDS,
  PUBLIC_INTERFACE_TYPES,
  PUBLIC_INTERFACE_VIEW_IDS,
  PUBLIC_INTERFACES,
  PUBLIC_PART_IDS,
  PUBLIC_PARTS,
  PUBLIC_VIEW_IDS,
  PUBLIC_VIEWS,
  validatePublicInterface,
  validatePublicInterfaces,
} from "../src/index.js"

test("validatePublicInterfaces accepts the real public list and one invented valid entry", () => {
  const realResult = validatePublicInterfaces(PUBLIC_INTERFACES)
  assert.equal(realResult.ok, true, realResult.errors.map((e) => e.message).join("\n"))
  assert.equal(realResult.errors.length, 0)
  assert.equal(PUBLIC_INTERFACES.length, 100)

  const inventedValid = { from: "reqflect", to: "wotter", type: "git" } as const
  const withInvented = validatePublicInterfaces([...PUBLIC_INTERFACES, inventedValid])
  assert.equal(withInvented.ok, true, withInvented.errors.map((e) => e.message).join("\n"))
  assert.doesNotThrow(() => assertValidPublicInterfaces([inventedValid]))
})

test("every public connection joins two parts that the map draws, so that none gets lost", () => {
  const drawn = new Set<string>(PUBLIC_PARTS.map((part) => part.id))
  assert.deepEqual(PUBLIC_INTERFACES.filter(({ from, to }) => !drawn.has(from) || !drawn.has(to)), [])
})

test("validatePublicInterfaces refuses unknown from, unknown to, unknown type, and additional text field", () => {
  const badFrom = validatePublicInterfaces([{ from: "a", to: "wotter", type: "cli" }])
  assert.equal(badFrom.ok, false)
  assert.equal(badFrom.errors.length, 1)
  assert.equal(badFrom.errors[0].field, "from")
  assert.match(badFrom.errors[0].message, /unknown part "a"/)

  const badTo = validatePublicInterfaces([{ from: "wotter", to: "b", type: "cli" }])
  assert.equal(badTo.ok, false)
  assert.equal(badTo.errors.length, 1)
  assert.equal(badTo.errors[0].field, "to")
  assert.match(badTo.errors[0].message, /unknown part "b"/)

  const badType = validatePublicInterfaces([{ from: "wotter", to: "rattorney", type: "grpc" }])
  assert.equal(badType.ok, false)
  assert.equal(badType.errors.length, 1)
  assert.equal(badType.errors[0].field, "type")
  assert.match(badType.errors[0].message, /unknown type "grpc"/)

  const extraField = validatePublicInterfaces([
    { from: "wotter", to: "rattorney", type: "cli", what: "free text field" },
  ])
  assert.equal(extraField.ok, false)
  assert.equal(extraField.errors.length, 1)
  assert.equal(extraField.errors[0].field, "what")
  assert.match(extraField.errors[0].message, /disallowed field "what"/)

  assert.throws(
    () => assertValidPublicInterfaces([{ from: "wotter", to: "rattorney", type: "cli", note: "text" }]),
    /disallowed field "note"/,
  )
})

test("validatePublicInterfaces refuses __proto__ key, duplicates, and non-object entries", () => {
  const withProto = JSON.parse('[{"from":"wotter","to":"rattorney","type":"cli","__proto__":{"x":1}}]')
  const protoResult = validatePublicInterfaces(withProto)
  assert.equal(protoResult.ok, false)
  assert.ok(protoResult.errors.some((err) => err.field === "__proto__"))

  const duplicateResult = validatePublicInterfaces([
    { from: "wotter", to: "rattorney", type: "cli" },
    { from: "wotter", to: "rattorney", type: "cli" },
  ])
  assert.equal(duplicateResult.ok, false)
  assert.match(duplicateResult.errors[0].message, /duplicate/)

  assert.equal(validatePublicInterfaces("not-an-array").ok, false)
  assert.equal(validatePublicInterface(null, 0).length, 1)
})

test("validatePublicInterfaces supports custom synthetic allowlists (a, b, c)", () => {
  const opts = { allowedParts: ["a", "b", "c"], allowedTypes: PUBLIC_INTERFACE_TYPES }
  assert.equal(validatePublicInterfaces([{ from: "a", to: "b", type: "http" }], opts).ok, true)
  assert.equal(validatePublicInterfaces([{ from: "a", to: "d", type: "http" }], opts).ok, false)
  assert.equal(PUBLIC_PART_IDS.length, CMONIQ_TOOL_IDS.length + NEUTRAL_PART_IDS.length)
  assert.equal(PUBLIC_PART_IDS.length, 24)
  assert.equal(PUBLIC_INTERFACE_TYPES.length, 7)
})

test("public catalog carries the five recommended connections and validates settings strictly", () => {
  const recommended = PUBLIC_INTERFACES.filter((edge) => edge.settings !== undefined)
  assert.deepEqual(
    recommended.map((edge) => `${edge.from}->${edge.to}`),
    [
      "squirrelevant->quotapus",
      "rizzstructions->squirrelevant",
      "reqoncile->squirrelevant",
      "reqoncile->quotapus",
      "reqcoon->rattorney",
    ],
  )

  const wrongToolFile = validatePublicInterfaces([
    { from: "squirrelevant", to: "quotapus", type: "http", settings: [{ file: "quotapus/config.json", key: ["a"], value: "http://127.0.0.1:8791" }] },
  ])
  assert.equal(wrongToolFile.ok, false)
  assert.match(wrongToolFile.errors[0].message, /does not belong to tool "squirrelevant"/)

  const nonLoopback = validatePublicInterfaces([
    { from: "squirrelevant", to: "quotapus", type: "http", settings: [{ file: "squirrelevant/config.json", key: ["a"], value: "https://127.0.0.1:8791" }] },
  ])
  assert.equal(nonLoopback.ok, false)
  assert.match(nonLoopback.errors[0].message, /http:\/\/127\.0\.0\.1:<port>/)

  const remoteHost = validatePublicInterfaces([
    { from: "rizzstructions", to: "squirrelevant", type: "http", settings: [{ env: "SQUIRRELEVANT_ENDPOINT", value: "http://192.0.2.5:8792" }] },
  ])
  assert.equal(remoteHost.ok, false)
  assert.match(remoteHost.errors[0].message, /http:\/\/127\.0\.0\.1:<port>/)

  const secretWithValue = validatePublicInterfaces([
    { from: "reqcoon", to: "rattorney", type: "http", settings: [{ env: "REQCOON_RATTORNEY_READ_TOKEN", "secret": true, value: "leaked" }] },
  ])
  assert.equal(secretWithValue.ok, false)
  assert.match(secretWithValue.errors[0].message, /secret setting must not carry a value/)
})

test("public catalog ships fixed public views and validates interface views strictly", () => {
  assert.deepEqual(PUBLIC_VIEW_IDS, ["all", "turn", "requirements", "batch", "ops", "checks", "logs"])
  assert.deepEqual(PUBLIC_INTERFACE_VIEW_IDS, ["turn", "requirements", "batch", "ops", "checks", "logs"])
  assert.deepEqual(
    PUBLIC_VIEWS.map((view) => view.id),
    PUBLIC_VIEW_IDS,
  )
  assert.deepEqual(PUBLIC_VIEWS[0]?.without, ["checks", "logs"])
  assert.ok(
    PUBLIC_INTERFACES.every((edge) => Array.isArray(edge.views) && edge.views.length > 0),
    "every public interface belongs to at least one public view",
  )

  const withOverviewTag = validatePublicInterfaces([{ from: "wotter", to: "rattorney", type: "cli", views: ["all"] }])
  assert.equal(withOverviewTag.ok, false)
  assert.equal(withOverviewTag.errors[0]?.field, "views[0]")
  assert.match(withOverviewTag.errors[0]?.message ?? "", /unknown public view "all"/)

  const withUnknownView = validatePublicInterfaces([
    { from: "wotter", to: "rattorney", type: "cli", views: ["custom-view"] },
  ])
  assert.equal(withUnknownView.ok, false)
  assert.match(withUnknownView.errors[0]?.message ?? "", /unknown public view "custom-view"/)

  const withDuplicateView = validatePublicInterfaces([
    { from: "wotter", to: "rattorney", type: "cli", views: ["ops", "ops"] },
  ])
  assert.equal(withDuplicateView.ok, false)
  assert.match(withDuplicateView.errors[0]?.message ?? "", /duplicate view "ops"/)

  const withEmptyViews = validatePublicInterfaces([{ from: "wotter", to: "rattorney", type: "cli", views: [] }])
  assert.equal(withEmptyViews.ok, false)
  assert.equal(withEmptyViews.errors[0]?.field, "views")

  const syntheticOpts = {
    allowedParts: ["a", "b"],
    allowedTypes: PUBLIC_INTERFACE_TYPES,
    allowedViews: ["flow-a", "flow-b"],
  }
  assert.equal(
    validatePublicInterfaces([{ from: "a", to: "b", type: "http", views: ["flow-a"] }], syntheticOpts).ok,
    true,
  )
  assert.equal(
    validatePublicInterfaces([{ from: "a", to: "b", type: "http", views: ["flow-c"] }], syntheticOpts).ok,
    false,
  )
})
