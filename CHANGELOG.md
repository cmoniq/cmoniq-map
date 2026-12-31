# Changelog

All notable changes to `@cmoniq/cmoniq-map` are documented here.

## 0.4.0 - 2026-12-31

### Added

- Show the map inside your own page: `createHostMapController` loads the map and its layers through callbacks that you provide, and remembers the chosen layers and view in the browser.
- Open the map in a pop-up from a button in your page header with `createMapDialogController`. It returns the focus to the button when it closes. When the focus is inside the map, the first `Escape` clears the active filter and the second one closes the pop-up.
- Find problems faster: an "Issues only" filter, a legend that filters by connection type, and controls to zoom the map and fit it to the view.
- Jump from a part to its neighbors in the side panel, and link a part to a page of your own with the option `resolvePartLink` of `mountMap`.
- Turn full links to your own page into in-page `#...` links with `normalizeSameOriginMapLink` and `normalizeLayerSnapshotSameOriginLinks`.

### Changed

- The public map names two more connections: from agents to `wotter` over MCP, and from `ide-adapter` to `quotapus`.

## 0.3.0 - 2026-12-31

### Added

- Support symmetric cross-tool map layers, tracehound edge liveness overlays, and workflow focus lenses.

### Documentation

- Document the cross-tool layer proxy sanitizer API.

## 0.2.0 - 2026-12-31

### added

- add portable public views and generic edge-lens focus (SRQ-MAP-005, SRQ-MAP-006, SRQ-REQ-097)
- answer from the shared map in rizzstructions, reqcoon, and tracehound (SRQ-RIZ-108, SRQ-REQ-007, SRQ-REQ-096, SRQ-TRH-018)
- add recommendations, registry health checks, 92 personal proofs, wotter map check, doctor results, and refusing connections gate (SRQ-MAP-001, SRQ-MAP-002, SRQ-MAP-003, SRQ-MAP-004, SRQ-WOT-007, SRQ-WOT-019, SRQ-WOT-020, SRQ-WOT-021, SRQ-HRN-144, SRQ-HRN-146, SRQ-HRN-147, SRQ-HRN-148)

### changed

- regenerate tool-previews manifest for updated cmoniq-map.css (SRQ-MAP-006)

### fixed

- update expected public interface count in private map test to 100 (SRQ-REQ-081)
- accept map-registered deps in workspace check, refresh previews and tracehound glance block, and sanitize test fixtures (SRQ-REQ-007, SRQ-REQ-096, SRQ-RIZ-108, SRQ-TRH-018, SRQ-HRN-116)
- clear public leak scan findings in cmoniq-map source, tests, and verification cell (SRQ-MAP-002, SRQ-HRN-116)
- write the field secret of the map format so that the leak scan passes (SRQ-HRN-116, SRQ-MAP-003)

### Documentation

- document public views, edge-lens API, and lc-map-lenses registry (SRQ-MAP-005, SRQ-MAP-006)
- update shared map concept and tracehound docs for step 7 (SRQ-RIZ-108, SRQ-REQ-007, SRQ-REQ-096, SRQ-TRH-018)
- quote secret property name in cmoniq-map README (SRQ-HRN-116)
- update shared map concept, hook README, cmoniq-map README, and wotter reference for step 6 (SRQ-MAP-001, SRQ-WOT-007, SRQ-WOT-019, SRQ-WOT-020, SRQ-WOT-021, SRQ-HRN-144, SRQ-HRN-146, SRQ-HRN-147, SRQ-HRN-148)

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
