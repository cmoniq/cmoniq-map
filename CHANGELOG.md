# Changelog

All notable changes to `@cmoniq/cmoniq-map` are documented here.

## 0.1.1 - 2026-12-29

### Fixed

- Wire `MapPart.project` into `collectPartLayerEntries()` so project-scoped layer entries apply to secondary instances without duplicating entries when `id === project`.
- Aggregate member layer entries in the side inspector when a machine node is selected on the `machines` level, matching the machine badge.
- Scope the `Escape` key handler inside `mountMap()` to focus inside the map root and un-prevented events so host modals, drawers, and command palettes keep `Escape`.
- Render `LayerDetail.link` (and external links) in the side inspector panel with `rel="noopener noreferrer"` for HTTP(S) URLs.
- Enforce layer `timeoutMs` automatically inside `mountMap()` so `"loading"` layers transition to `"unavailable"` on timeout, with timers cleaned up on `destroy()`.
- Skip empty group headings when sparse tool subsets leave groups with zero visible parts.
- Add 7 missing public Cmoniq tool connections to `PUBLIC_INTERFACES` (65 → 72): `reqcoon -> rattorney`, `wotter -> reqcoon`, `wotter -> rizzstructions` (`cli`), `benchhound -> reqcoon`, `reqoncile -> quotapus`, `wotter -> registry`, and `registry -> tracehound`.

## 0.1.0 - 2026-12-29

- Initial public map format (`from`, `to`, `type`), public Cmoniq tool connections list, strict fail-closed public-list validator, automatic placement for private overlay parts, layer state machine with explicit timeout contract, unknown-type skip-and-warn compatibility, deterministic SVG line routing, and interactive browser renderer.
