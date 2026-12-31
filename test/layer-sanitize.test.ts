import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  buildUnavailableLayerSnapshot,
  DEFAULT_LAYER_TIMEOUT_MS,
  readLayerUpstreamReason,
  sanitizeProxiedLayerSnapshot,
} from "../src/index.js"

describe("sanitizeProxiedLayerSnapshot", () => {
  it("clamps id/name, normalizes relative links, drops unsafe URLs, and preserves valid detail/snapshot lenses", () => {
    const result = sanitizeProxiedLayerSnapshot(
      {
        id: "hijacked-layer",
        name: "Hijacked",
        status: "ready",
        checkedAt: "2026-12-30T22:00:00.000Z",
        timeoutMs: 4500,
        entries: [
          {
            part: "wotter",
            state: "ok",
            text: "1 workflow",
            link: "#project=wotter",
            details: [
              {
                label: "WF-WOT-03 (ui)",
                text: "System map",
                state: "ok",
                link: "#project=wotter&node=WF-WOT-03",
                lens: {
                  id: "wotter:WF-WOT-03",
                  title: "WF-WOT-03 — System map",
                  note: "ui workflow",
                  edges: [
                    { from: "user", to: "wotter", type: "http", step: "1" },
                    { from: "", to: "broken", type: "http" },
                  ],
                  parts: ["user", "wotter", ""],
                },
              },
              {
                label: "Unsafe link & empty lens",
                text: "Stripped safely",
                link: "javascript:alert(1)",
                lens: { id: "empty", title: "Empty", edges: [] },
              },
            ],
          },
          { part: "", state: "ok", text: "invalid empty part" },
        ],
        connections: [
          { from: "wotter", to: "reqcoon", type: "http", state: "ok", text: "Recorded in 24h" },
          { from: "wotter", to: "reqcoon", type: "http", state: "bogus", text: "dropped" },
        ],
        lenses: [
          {
            id: "ws:WF-SYS-01",
            title: "WF-SYS-01 — Turn loop",
            edges: [{ from: "agents", to: "ide-adapter", type: "hook", step: "1" }],
          },
          { id: "bad", title: "Missing edges" },
        ],
      },
      {
        id: "reqcoon-workflows",
        name: "Workflows",
        baseUrl: "http://127.0.0.1:4173/",
      },
    )

    assert.equal(result.id, "reqcoon-workflows")
    assert.equal(result.name, "Workflows")
    assert.equal(result.status, "ready")
    assert.equal(result.timeoutMs, 4500)
    assert.equal(result.entries.length, 1)
    assert.equal(result.entries[0]?.link, "http://127.0.0.1:4173/#project=wotter")
    assert.equal(result.entries[0]?.details?.[0]?.link, "http://127.0.0.1:4173/#project=wotter&node=WF-WOT-03")
    assert.deepEqual(result.entries[0]?.details?.[0]?.lens, {
      id: "wotter:WF-WOT-03",
      title: "WF-WOT-03 — System map",
      note: "ui workflow",
      edges: [{ from: "user", to: "wotter", type: "http", step: "1" }],
      parts: ["user", "wotter"],
    })
    assert.equal(result.entries[0]?.details?.[1]?.link, undefined)
    assert.equal(result.entries[0]?.details?.[1]?.lens, undefined)
    assert.deepEqual(result.connections, [
      { from: "wotter", to: "reqcoon", type: "http", state: "ok", text: "Recorded in 24h" },
    ])
    assert.deepEqual(result.lenses, [
      {
        id: "ws:WF-SYS-01",
        title: "WF-SYS-01 — Turn loop",
        edges: [{ from: "agents", to: "ide-adapter", type: "hook", step: "1" }],
      },
    ])
  })

  it("fails closed to unavailable with empty entries on non-ready or malformed payloads", () => {
    const nonObject = sanitizeProxiedLayerSnapshot("not-json", { id: "tracehound", name: "Activity" })
    assert.equal(nonObject.status, "unavailable")
    assert.deepEqual(nonObject.entries, [])
    assert.match(nonObject.reason ?? "", /unreadable/i)

    const upstreamDown = sanitizeProxiedLayerSnapshot(
      { status: "unavailable", reason: "Archive folder offline", entries: [{ part: "wotter", state: "ok", text: "stale" }] },
      { id: "tracehound", name: "Activity", timeoutMs: 2500 },
    )
    assert.equal(upstreamDown.status, "unavailable")
    assert.equal(upstreamDown.reason, "Archive folder offline")
    assert.equal(upstreamDown.timeoutMs, 2500)
    assert.deepEqual(upstreamDown.entries, [])

    const badEntries = sanitizeProxiedLayerSnapshot(
      { status: "ready", entries: "not-an-array" },
      { id: "wotter", name: "Health" },
    )
    assert.equal(badEntries.status, "unavailable")
    assert.match(badEntries.reason ?? "", /invalid layer entries/i)

    assert.equal(readLayerUpstreamReason({ reason: "  cache warming  " }), "cache warming")
    assert.equal(readLayerUpstreamReason({ reason: "   " }), null)

    const helper = buildUnavailableLayerSnapshot({ id: "wotter", name: "Health", reason: "offline" })
    assert.equal(helper.timeoutMs, DEFAULT_LAYER_TIMEOUT_MS)
    assert.deepEqual(helper.entries, [])
  })
})
