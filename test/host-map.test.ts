import assert from "node:assert/strict"
import test from "node:test"
import {
  createHostMapController,
  createMapDialogController,
  normalizeLayerSnapshotSameOriginLinks,
  normalizeSameOriginMapLink,
  PUBLIC_TYPE_LABELS,
  type HostMapLayerDescriptor,
  type HostMapPayload,
  type HostMapStorage,
  type LayerLens,
  type LayerSnapshot,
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
        { id: "turn", name: "Turn" },
      ],
      components: [
        { id: "a", name: "Part A", scope: "cmoniq", zone: "main", pos: [1, 1.5], mark: "a" },
        { id: "b", name: "Part B", scope: "cmoniq", zone: "main", pos: [3, 1.5], mark: "b" },
        { id: "c", name: "Part C", scope: "personal", zone: "main", pos: [5, 1.5] },
      ],
      interfaces: [
        { from: "a", to: "b", type: "http", views: ["turn"] },
        { from: "b", to: "c", type: "cli", views: ["turn"] },
      ],
    },
  }
}

function makeMemoryStorage(): HostMapStorage & { readonly data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

test("normalizeSameOriginMapLink rewrites same-origin hashes and leaves external URLs intact", () => {
  assert.equal(normalizeSameOriginMapLink("http://127.0.0.1:4176/#target=a", "http://127.0.0.1:4176"), "#target=a")
  assert.equal(normalizeSameOriginMapLink("http://127.0.0.1:4173/#project=b", "http://127.0.0.1:4176"), "http://127.0.0.1:4173/#project=b")
  assert.equal(normalizeSameOriginMapLink("#target=a", "http://127.0.0.1:4176"), "#target=a")

  const normalized = normalizeLayerSnapshotSameOriginLinks(
    {
      id: "layer-a",
      name: "Layer A",
      status: "ready",
      entries: [
        {
          part: "a",
          state: "ok",
          text: "Current",
          link: "http://127.0.0.1:4176/#target=a",
          details: [{ label: "Detail", text: "Sub", link: "http://127.0.0.1:4176/#target=b" }],
        },
      ],
    },
    "http://127.0.0.1:4176",
  )
  assert.equal(normalized.entries[0]?.link, "#target=a")
  assert.equal(normalized.entries[0]?.details?.[0]?.link, "#target=b")
})

test("createHostMapController persists layer/view toggles, renders resolvePartLink, and focuses layer-supplied lenses", async () => {
  const doc = new FakeDocument()
  const mountEl = doc.createElement("div")
  const metaEl = doc.createElement("span")
  const storage = makeMemoryStorage()

  const layers: readonly HostMapLayerDescriptor[] = [
    { id: "layer-a", name: "Primary", endpoint: "/api/map/layers/a", defaultActive: true },
    { id: "layer-b", name: "Secondary", endpoint: "/api/map/layers/b", defaultActive: false },
  ]
  const lens: LayerLens = {
    id: "flow-1",
    title: "Flow 1",
    edges: [{ from: "a", to: "b", type: "http", step: "1" }],
  }
  const fetchedLayers: string[] = []
  const clickedHashes: string[] = []

  const payload: HostMapPayload = {
    map: makeSyntheticMap(),
    availableMarks: ["a"],
    layers,
  }

  const loadLayer = async (desc: HostMapLayerDescriptor): Promise<LayerSnapshot> => {
    fetchedLayers.push(desc.id)
    if (desc.id === "layer-a") {
      return {
        id: "layer-a",
        name: "Primary",
        status: "ready",
        entries: [{ part: "a", state: "ok", text: "In order", link: "http://127.0.0.1:4176/#target=a" }],
      }
    }
    return {
      id: "layer-b",
      name: "Secondary",
      status: "ready",
      entries: [
        {
          part: "b",
          state: "attention",
          text: "1 workflow",
          details: [{ label: "Flow 1", text: "Step", lens }],
        },
      ],
    }
  }

  const host = createHostMapController({
    mountEl: mountEl as unknown as HTMLElement,
    metaEl: metaEl as unknown as HTMLElement,
    loadMap: async () => payload,
    loadLayer,
    origin: "http://127.0.0.1:4176",
    storage,
    storageKey: "cmoniq-map:test",
    resolvePartLink: (part) => (part.id === "a" ? { href: "http://127.0.0.1:4199/", label: "Open A cockpit" } : null),
    onSameOriginLinkClick: (href) => clickedHashes.push(href),
  })

  await host.refresh(false)
  assert.equal(metaEl.textContent, "3 parts · 2 connections")
  assert.deepEqual(fetchedLayers, ["layer-a"], "only default-active layers load initially")

  // Focus part a and verify resolvePartLink renders in inspector facts
  await host.focus({ component: "a" })
  assert.equal(host.getState()?.component, "a")
  const cockpitLink = mountEl.querySelector('[data-part-cockpit-link="a"]')
  assert.ok(cockpitLink, "inspector must render resolvePartLink anchor")
  assert.equal(cockpitLink.getAttribute("href"), "http://127.0.0.1:4199/")
  assert.equal(cockpitLink.textContent, "Open A cockpit")

  // Clicking a normalized same-origin hash link triggers onSameOriginLinkClick
  const hashAnchor = mountEl.querySelector('[href="#target=a"]')
  assert.ok(hashAnchor, "normalized same-origin anchor must exist")
  mountEl.dispatchEvent({ type: "click", target: hashAnchor } as unknown as { type: string })
  assert.deepEqual(clickedHashes, ["#target=a"])

  // Focus a lens belonging to an inactive layer -> activates layer-b, loads it, and selects flow-1
  await host.focus({ activateLayers: ["layer-b"], lensId: "flow-1" })
  assert.deepEqual(fetchedLayers, ["layer-a", "layer-b"])
  assert.equal(host.getState()?.lens?.id, "flow-1")
  assert.ok(storage.data.get("cmoniq-map:test")?.includes("layer-b"))

  host.destroy()

  // Remounting with the same storage restores layer-b as active automatically
  const mountEl2 = doc.createElement("div")
  fetchedLayers.length = 0
  const host2 = createHostMapController({
    mountEl: mountEl2 as unknown as HTMLElement,
    loadMap: async () => payload,
    loadLayer,
    storage,
    storageKey: "cmoniq-map:test",
  })
  await host2.refresh(false)
  assert.deepEqual(fetchedLayers.sort(), ["layer-a", "layer-b"])
  host2.destroy()
})

test("createMapDialogController opens lazily, restores focus, handles two-stage Escape, and closes on scrim/button", async () => {
  const doc = new FakeDocument()
  const triggerEl = doc.createElement("button")
  const modalEl = doc.createElement("div")
  modalEl.hidden = true
  const scrimEl = doc.createElement("div")
  const dialogEl = doc.createElement("section")
  const closeEl = doc.createElement("button")
  const refreshEl = doc.createElement("button")
  const mountEl = doc.createElement("div")
  dialogEl.append(closeEl, refreshEl, mountEl)
  modalEl.append(scrimEl, dialogEl)

  let loadMapCalls = 0
  const host = createHostMapController({
    mountEl: mountEl as unknown as HTMLElement,
    loadMap: async () => {
      loadMapCalls += 1
      return {
        map: makeSyntheticMap(),
        layers: [{ id: "layer-a", name: "Primary", endpoint: "/a", defaultActive: true }],
      }
    },
    loadLayer: async () => ({ id: "layer-a", name: "Primary", status: "ready", entries: [] }),
    storage: null,
  })

  const openEvents: boolean[] = []
  const dialog = createMapDialogController({
    modalEl: modalEl as unknown as HTMLElement,
    dialogEl: dialogEl as unknown as HTMLElement,
    triggerEl: triggerEl as unknown as HTMLElement,
    scrimEl: scrimEl as unknown as HTMLElement,
    closeEl: closeEl as unknown as HTMLElement,
    refreshEl: refreshEl as unknown as HTMLButtonElement,
    host,
    onOpenChange: (open) => openEvents.push(open),
  })

  assert.equal(loadMapCalls, 0, "map must stay lazy until opened")
  assert.equal(triggerEl.getAttribute("aria-expanded"), "false")

  triggerEl.focus()
  await dialog.open({ component: "b" })
  assert.equal(dialog.isOpen(), true)
  assert.equal(modalEl.hidden, false)
  assert.equal(triggerEl.getAttribute("aria-expanded"), "true")
  assert.equal(loadMapCalls, 1)
  assert.equal(host.getState()?.component, "b")
  assert.deepEqual(openEvents, [true])

  // First Escape while focus is inside the map with a selected part does NOT close the modal
  const partBtn = mountEl.querySelector('[data-part-id="b"]')!
  partBtn.focus()
  doc.dispatchEvent({ type: "keydown", key: "Escape", preventDefault: () => {} })
  assert.equal(dialog.isOpen(), true, "first Escape yields to map selection clear")

  // Clear selection, then Escape closes the modal and restores focus to triggerEl
  await host.focus({ component: null })
  doc.dispatchEvent({ type: "keydown", key: "Escape", preventDefault: () => {} })
  assert.equal(dialog.isOpen(), false)
  assert.equal(modalEl.hidden, true)
  assert.equal(triggerEl.getAttribute("aria-expanded"), "false")
  assert.equal(doc.activeElement, triggerEl)
  assert.deepEqual(openEvents, [true, false])

  // Opening again and clicking scrim closes cleanly
  await dialog.open()
  assert.equal(dialog.isOpen(), true)
  scrimEl.click()
  assert.equal(dialog.isOpen(), false)

  dialog.destroy()
  host.destroy()
})
