import assert from "node:assert/strict"
import test from "node:test"
import {
  assertValidPublicInterfaces,
  CMONIQ_TOOL_IDS,
  NEUTRAL_PART_IDS,
  PUBLIC_INTERFACE_TYPES,
  PUBLIC_INTERFACES,
  PUBLIC_PART_IDS,
  validatePublicInterface,
  validatePublicInterfaces,
} from "../src/index.js"

test("validatePublicInterfaces accepts the real public list and one invented valid entry", () => {
  const realResult = validatePublicInterfaces(PUBLIC_INTERFACES)
  assert.equal(realResult.ok, true, realResult.errors.map((e) => e.message).join("\n"))
  assert.equal(realResult.errors.length, 0)
  assert.equal(PUBLIC_INTERFACES.length, 65)

  const inventedValid = { from: "reqflect", to: "wotter", type: "git" } as const
  const withInvented = validatePublicInterfaces([...PUBLIC_INTERFACES, inventedValid])
  assert.equal(withInvented.ok, true, withInvented.errors.map((e) => e.message).join("\n"))
  assert.doesNotThrow(() => assertValidPublicInterfaces([inventedValid]))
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
