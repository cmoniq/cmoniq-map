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

Each public interface entry contains strictly `from`, `to`, and `type`:

```json
{ "from": "tracehound", "to": "quotapus", "type": "cli" }
```

- `from` and `to` come from the fixed allowlist (`PUBLIC_PART_IDS`: Cmoniq tools plus the five
  neutral parts `user`, `agents`, `providers`, `registry`, and `logs`).
- `type` is one of the seven interface types (`PUBLIC_INTERFACE_TYPES`: `hook`, `mcp`, `http`,
  `cli`, `file`, `git`, `net`).
- `validatePublicInterfaces()` refuses any unknown part ID, unknown type, or additional field.

Private overlays passed at runtime by a host tool may add custom parts, zones, addresses,
descriptions, sources, views, and an optional `topology` (machines) level. Unpositioned private
parts are placed automatically beside the public zones.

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

## API

| Export | What it does |
|---|---|
| `createPublicMap()` | Builds a fresh public-only `MapDocument` from `PUBLIC_PARTS` and `PUBLIC_INTERFACES` |
| `validatePublicInterfaces(entries, options?)` | Strictly validates `{ from, to, type }` entries against `PUBLIC_PART_IDS` and `PUBLIC_INTERFACE_TYPES`, refusing extra fields or duplicates |
| `mergeMaps(base, overlay?)` | Merges a host-loaded private overlay onto the public map and places unpositioned parts deterministically |
| `filterVisibleMap(map, installedParts?)` | Keeps installed Cmoniq tools plus neutral and non-Cmoniq parts and edges with both ends visible |
| `prepareMapForRender(map, options?)` | Places unpositioned parts and skips connections with unknown types, returning structured `MapWarning` notices |
| `mountMap(container, map, options?)` | Mounts the interactive tools/machines SVG map, side inspector, scoped keyboard controls, and async layer timers |
| `createLayerStore`, `beginLayerLoad`, `applyLayerSnapshot`, `markLayerUnavailable`, `expireTimedOutLayers`, `collectPartLayerEntries` | Pure layer state machine with timeout expiration, `MapPart.project` matching, and stale-entry clearing |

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
