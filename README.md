# @cmoniq/cmoniq-map

Shared interface map format, public Cmoniq tool connections, strict public-list validator, and
layered renderer for Cmoniq web interfaces.

Zero runtime dependencies. Zero network calls, zero file I/O, and zero logging while running.
Ships no picture files: host tools supply brand-mark URLs through `resolveMark` and fall back to
built-in generic stroke icons.

## Install

```bash
npm install @cmoniq/cmoniq-map
```

Requires Node.js >= 20 (or any modern browser with ES2022 + SVG + `ResizeObserver`).

## Format

Each public interface entry contains `from`, `to`, and `type`, plus optional `settings` for a
recommended connection and optional `views` from the fixed public view allowlist:

```json
{ "from": "tracehound", "to": "quotapus", "type": "cli", "views": ["logs"] }
```

- `from` and `to` come from the fixed allowlist (`PUBLIC_PART_IDS`: Cmoniq tools plus the five
  neutral parts `user`, `agents`, `providers`, `registry`, and `logs`).
- `type` is one of the seven interface types (`PUBLIC_INTERFACE_TYPES`: `hook`, `mcp`, `http`,
  `cli`, `file`, `git`, `net`).
- Optional `settings` on a recommended connection may only name a settings file owned by `from` or
  an environment variable, with values restricted to `http://127.0.0.1:<port>` (and no value on
  `"secret": true`).
- Optional `views` may only name non-`"all"` view IDs from the fixed public view allowlist
  (`PUBLIC_INTERFACE_VIEW_IDS`: `turn`, `requirements`, `batch`, `ops`, `checks`, `logs`).
  `createPublicMap()` ships `PUBLIC_VIEWS` (`all` Overview excluding `checks` and `logs`, plus the
  six filtered views), and `mergeMaps()` merges private overlay views and edge `views` additively.
- `validatePublicInterfaces()` refuses any unknown part ID, unknown type, unknown/duplicate/`"all"`
  view ID, invalid setting, or additional field.

Private overlays passed at runtime by a host tool may add custom parts, zones, addresses,
descriptions, sources, views, and an optional `topology` (machines) level. Unpositioned private
parts are placed automatically beside the public zones.

An overlay can also say what proves a connection. `roots` names folders, `src` lists files in the form
`<root>:<path>`, and `proof` is a text that one of these files contains. `settings` names the values
that are really set, as a key in a settings file or as an environment variable:

```json
{
  "roots": { "shop": "~/projects/shop" },
  "tools": {
    "components": [{ "id": "shop" }],
    "interfaces": [
      { "from": "shop", "to": "rattorney", "type": "cli",
        "src": ["shop:src/board.ts"], "proof": "rattorney task list" },
      { "from": "squirrelevant", "to": "quotapus", "type": "http",
        "settings": [{ "file": "squirrelevant/config.json", "key": ["nextHops", "/v1/chat/completions"],
                       "value": "http://127.0.0.1:9000" }] }
    ]
  }
}
```

A setting that holds a secret has `"secret": true` and no value.

## Usage

```ts
import {
  createPublicMap,
  filterVisibleMap,
  mergeMaps,
  mountMap,
  prepareMapForRender,
  validatePublicInterfaces,
  PUBLIC_INTERFACES,
  DEFAULT_LAYER_TIMEOUT_MS,
} from "@cmoniq/cmoniq-map"

// Strict build/pre-land check for public lists
const check = validatePublicInterfaces(PUBLIC_INTERFACES)
if (!check.ok) throw new Error(check.errors.join("\n"))

// Compose public map + optional host-loaded private overlay, filtered to installed tools
const base = createPublicMap()
const merged = mergeMaps(base, privateOverlay)
const visible = filterVisibleMap(merged, ["wotter", "rattorney"])
const prepared = prepareMapForRender(visible)

// Mount into a browser container (host serves styles.css and optional brand marks)
const controller = mountMap(container, prepared.map, {
  warnings: prepared.warnings,
  resolveMark: (part) => (part.mark ? `/assets/brands/mark-${part.mark}.svg` : null),
  initialLayers: [
    { id: "wotter", name: "Health", status: "loading", entries: [], timeoutMs: DEFAULT_LAYER_TIMEOUT_MS },
  ],
})

// Push async layer snapshots as host endpoints respond (never blocks initial render)
controller.setLayer({
  id: "wotter",
  name: "Health",
  status: "ready",
  checkedAt: new Date().toISOString(),
  entries: [{ part: "rattorney", state: "ok", text: "Package and service are current" }],
})
```

## Check of the connections

`checkConnections(data)` compares the map with one machine. This library opens no file, so the caller
passes what it knows about the machine. `readConnectionData()` of `@cmoniq/cmoniq-config` returns it:

```ts
import { readConnectionData } from "@cmoniq/cmoniq-config"
import { checkConnections, resolveConnectionMap } from "@cmoniq/cmoniq-map"

const data = readConnectionData()
const { connections, libraries } = resolveConnectionMap(data) // every connection with its place
const problems = checkConnections(data).filter(({ result }) => result !== "proven")
```

| Result | Meaning |
|---|---|
| `wrong` | A part or a root is unknown, or no file or setting proves the connection |
| `elsewhere` | The other end runs on another machine; `address` names it |
| `not-checkable` | A folder, a file or an environment variable cannot be read here |
| `not-installed` | One of the two tools is not installed |
| `unproven` | The connection names neither `proof` nor `settings` |
| `differs` | The setting has another value than the recommended one, and the overlay says so |
| `proposed` | A recommended setting is missing or has another value |
| `proven` | The proof holds |

Every result except `proven` comes with what helps to act on it: `address`, `values`, `reason` or
`wayOut`. A secret or the credentials of an address never stand in a result.

## API

| Export | What it does |
|---|---|
| `createPublicMap()` | Builds a fresh public-only `MapDocument` from `PUBLIC_PARTS`, `PUBLIC_VIEWS`, and `PUBLIC_INTERFACES` |
| `validatePublicInterfaces(entries, options?)` | Strictly validates `{ from, to, type, settings?, views? }` entries against `PUBLIC_PART_IDS`, `PUBLIC_INTERFACE_TYPES`, `PUBLIC_INTERFACE_VIEW_IDS`, and recommendation rules, refusing extra fields or duplicates |
| `mergeMaps(base, overlay?)` | Merges a host-loaded private overlay additively onto the public map (including views and edge `views`) and places unpositioned parts deterministically |
| `filterVisibleMap(map, installedParts?, keepConnections?)` | Keeps installed Cmoniq tools plus neutral and non-Cmoniq parts and edges with both ends visible (plus any explicitly marked connections and their endpoints) |
| `prepareMapForRender(map, options?)` | Places unpositioned parts and skips connections with unknown types, returning structured `MapWarning` notices |
| `resolveConnectionMap(data, base?)` | Returns every connection with its `place` (`here`, `elsewhere`, `not-installed`) and every library, also of tools that are not installed |
| `checkConnections(data, base?)` | Compares the connections with the machine and returns one result for each |
| `selectDoctorConnections`, `inspectDoctorConnections`, `formatDoctorConnectionLines`, `DOCTOR_TOOL_IDS` | Selects and formats per-tool `doctor` connection check reports (with `wotter`-absent fallback for unowned connections) |
| `PUBLIC_LIBRARIES`, `PUBLIC_VIEWS`, `PUBLIC_VIEW_IDS`, `PUBLIC_INTERFACE_VIEW_IDS` | Shared Cmoniq libraries with their runtime consumers, plus the fixed public tools-level view catalog and allowlists |
| `mountMap(container, map, options?)` | Mounts the interactive tools/machines SVG map, side inspector (with clickable neighbor hops and optional `resolvePartLink` cockpit links), `"Issues only"` and interactive connection-type legend filters, tools-canvas fit/zoom controls, focus lenses, scoped keyboard controls, and async layer timers |
| `createHostMapController(options)` | Shared zero-network browser host controller wiring host-provided `loadMap` / `loadLayer` callbacks, lazy layer toggles, `localStorage` persistence, same-origin `#...` link normalization, and deferred `focus()` (including activating a layer to focus a `lensId`) |
| `createMapDialogController(options)` | Shared pop-up modal controller binding `.lc-map-trigger`, `.lc-modal-layer` / `.lc-map-dialog`, scrim/close dismissal, focus restoration, two-stage `Escape`, and lazy mount/redraw |
| `normalizeSameOriginMapLink`, `normalizeLayerSnapshotSameOriginLinks` | Rewrites `<origin>/#...` links in layer snapshots into SPA `#...` hashes |
| `createLayerStore`, `beginLayerLoad`, `applyLayerSnapshot`, `markLayerUnavailable`, `expireTimedOutLayers`, `collectPartLayerEntries`, `collectConnectionLayerEntries` | Pure layer state machine with timeout expiration, `MapPart.project` matching, and stale-entry/lens clearing. A layer marks parts in `entries`, connections in `connections` (`from`, `to`, `type`, `state`, `text`), and optional focus paths in `lenses` / `details[].lens` |
| `sanitizeProxiedLayerSnapshot`, `buildUnavailableLayerSnapshot`, `readLayerUpstreamReason` | Pure allowlist sanitizer for cross-tool proxied `LayerSnapshot` JSON (clamping layer identity, normalizing safe `#...` links, preserving valid `LayerDetail.lens` / `LayerSnapshot.lenses`, and failing closed to `unavailable`) |
| `cloneLayerLens`, `matchesLensEdge`, `isEdgeInLens`, `collectLensEdgeStep`, `orderEdgesForLens`, `collectLensPartIds`, `collectActiveLayerLenses`, `layerOwnsLens` | Pure generic edge-lens helpers matching directed edges, ordering rows by lens sequence, formatting optional `step` markers, collecting participating parts, and tracking layer-owned lenses |

## Stylesheet

Import or serve `@cmoniq/cmoniq-map/styles.css` after your Ligne Claire base sheets (`tokens.css`,
`core.css`, `components.css`).

## Compatibility

- **Marks of tools:** Hosts pass `resolveMark(part)` to supply local SVG marks. When omitted or
  when loading fails, nodes render their built-in generic stroke icon.
- **Private placement:** Private parts with explicit `pos` keep their coordinates; private parts
  without `pos` receive deterministic non-overlapping grid slots beside the public zones.
- **Layer time limit:** Layers update asynchronously without blocking map rendering. The default
  budget is `DEFAULT_LAYER_TIMEOUT_MS` (10 000 ms). A timed-out or failed layer becomes
  `unavailable`, clears previous badges, and says `"not available"`.
- **Unknown types in older libraries:** `prepareMapForRender()` skips connections whose `type` is
  not in the library's known types map and reports a visible warning instead of losing the map.

<!-- generated: public-kit.readme-footer -->
## Documentation

| Document | What's Inside |
| :--- | :--- |
| **[`llms.txt`](llms.txt)** | Compact machine-friendly entry point for coding agents |

## License

> [!NOTE]
> Licensed under **Apache License 2.0 (`Apache-2.0`)** — free, local, open source software running on your machine.

---

<p align="center">
  <sub>Part of the <strong>Cmoniq</strong> modular AI-engineering toolset &middot; <code>@cmoniq/cmoniq-map</code></sub>
</p>
<!-- /generated -->
