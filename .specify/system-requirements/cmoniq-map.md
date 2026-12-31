---
title: "System requirements — cmoniq-map"
sidebar_position: 1
description: "System requirements for cmoniq-map, the zero-dependency library that holds the map of the connections and judges the map."
draft_state: ai-generated
ai_reason: "Written from the requirements that the developer approved on 2026-12-30 (draft version 4), not yet reviewed as a page."
---

# System requirements — cmoniq-map

cmoniq-map (`@cmoniq/cmoniq-map`) holds the public map of the connections between the Cmoniq tools, adds the personal extension of an installation, and checks the connections. cmoniq-map opens no file and no network connection: the caller passes the data of the machine.

**`verified`** means that linked tests cover the whole row and passed. **`implemented`** means completely built, but with missing or incomplete proof. **`open`** means not built yet.

These rows cover the connection check, public views, and generic layer focus lenses of the map. The placement and low-level SVG routing concept lives in `05_documentation/06_design/shared-map-library.md`.

## Terms

| Term | Meaning |
|---|---|
| **personal extension** | The file `~/.config/cmoniq/map.json`, or the file named in `CMONIQ_MAP_FILE`. |
| **personal part** | A part that only the personal extension names. |
| **Pro package** | A package `<tool>-pro`. On the map, a Pro package counts as `<tool>`. |
| **map** | All connections and libraries of cmoniq-map and of the personal extension. |
| **connection** | An entry with `from`, `to` and `type`. For the type `file`, `from` is the writer and `to` the reader. For every other type, `from` is the caller. |
| **settings** | A list in a connection. Each entry names a settings file with a key, or an environment variable, and the value. In cmoniq-map the value is the recommended one, in the personal extension the actual one. An entry with `secret` has no value. |
| **recommended connection** | A connection in cmoniq-map with the field `settings`. When several recommended connections name the same setting, only one counts: the connection whose proof holds, otherwise the first whose `to` is installed, otherwise the first. |
| **installed** | A Cmoniq tool is installed when the tools registry names the tool, the entry is not switched off, and the executable of the tool is on `PATH`. A Cmoniq tool that is a library in the map is also installed when an installed Cmoniq tool uses the library. |
| **connection data** | What cmoniq-config knows about the machine: the installed Cmoniq tools, the addresses and the environment variables of the machine, the personal extension with its state, and a function that reads a file. |
| **address of the machine** | `localhost`, a name that ends in `.localhost`, a loopback address, or an address of a network interface of the machine. |
| **same address** | Two addresses with the same scheme, host and port. `localhost`, every name that ends in `.localhost` and every loopback address count as one host. |
| **place** | The first that applies: `not-installed` (`from` is a Cmoniq tool that is not installed), `elsewhere` (an entry in `settings` has an address of another machine), `not-installed` (`to` is a Cmoniq tool that is not installed) or `here`. |
| **responsible tool** | The Cmoniq tool in `from` when the tools registry names the tool as switched on and the tool has `doctor`, otherwise the Cmoniq tool in `to` under the same condition. Every other connection has no responsible tool. |
| **root** | A folder that the personal extension names under `roots`. A `src` is a list of files in the form `<root>:<path>`. |
| **proof** | The text in the field `proof`, or every entry in the field `settings`. The text holds when one file in `src` contains the text. An entry with a settings file holds when the settings file has the value or the same address. An entry with an environment variable holds when one file in `src` contains the variable and the value or, without `src`, when the environment has the value or the same address. For a secret, the setting only has to exist. |
| **unreadable proof** | A proof that does not hold, while a folder of a root is not on the machine, a file cannot be read, or an environment variable without `src` is not set. |
| **outgoing call** | In the source of a Cmoniq tool or of a Pro package (`src`, `scripts` and `page`): the start of a process whose program is a Cmoniq tool, Node, a shell or not named in the code; an HTTP request or a socket connection that does not go to the own server; the loading of a module whose path is not named in the code; or a start or request function that is passed on as a value. |
| **declaration** | A call of `connectTo(<target>, <type>)` or `connectFrom(<source>, <type>)` in the function that makes the outgoing call. When only the settings decide, the target is an address and the declaration also names every possible target: `connectTo(<address>, <type>, [<part>, …])`. Where the code searches for the executable first, the declaration stands after the search. |
| **connection comment** | `// connection: outside — <target>` (the outgoing call reaches no Cmoniq tool) or `// connection: callers` (the check treats every call of the function as an outgoing call). |
| **proof in code** | A declaration; for `hook` and `mcp` the hook or the MCP server that the tool registers in the tools registry; for the log archive the dependency on cmon-logging; for the tools registry a call of a read function of cmoniq-config; for a recommended connection a declaration and the names of all settings in the source of the tool in `from`. |
| **public view** | One of the fixed public tools-level views in `PUBLIC_VIEWS`: `all` (default Overview, excluding `checks` and `logs`), `turn`, `requirements`, `batch`, `ops`, `checks`, and `logs`. Every public interface may tag only non-`all` IDs from `PUBLIC_INTERFACE_VIEW_IDS`. |
| **focus lens** | A generic `LayerLens` (`id`, `title`, optional `note`, `edges[]` with optional `step`, optional `parts[]`) supplied by a ready runtime layer or passed to `MapController.select()` that narrows the tools-level canvas to those directed edges without adding workflow parsing to cmoniq-map. |

## Results of the check

| Result | Meaning |
|---|---|
| `wrong` | The map lacks `from` or `to`, `roots` lacks a root, or the proof does not hold and is not unreadable |
| `elsewhere` | The `place` is `elsewhere` |
| `not-checkable` | The proof is unreadable |
| `not-installed` | The `place` is `not-installed` |
| `unproven` | The connection has neither `proof` nor `settings` |
| `differs` | The proof holds with another value than the recommended one |
| `proposed` | The proof of a recommended connection does not hold and is not unreadable |
| `proven` | The proof holds |

## System requirements

| ID | Requirement | Verification | Serves | State |
|---|---|---|---|---|
| SRQ-MAP-001 | WHEN a caller passes the connection data to cmoniq-map, cmoniq-map shall return every connection and every library of the map, each connection with the `place`, and each recommended connection whose proof does not hold with the mark `recommended`. | Test — `test/connection-map.test.ts` and `test/validate-public.test.ts` cover the `place` of every connection, also of tools that are not installed, the order in which the `place` is decided, the mark `recommended`, the joined libraries of both maps, the five public recommendations, and the public map on an empty machine. | UC-MAP-001 | verified |
| SRQ-MAP-002 | WHEN a caller asks cmoniq-map for the check, cmoniq-map shall give every connection of the personal extension that has a proof or that cmoniq-map does not hold the first result that applies in the order `wrong`, `elsewhere`, `not-checkable`, `not-installed`, `unproven`, `differs`, `proven`. | Test — `test/check-connections.test.ts`, `test/doctor-connections.test.ts`, and `08_devOps_projects/wotter/test/map-check-and-marks.test.ts` cover every result and their order for connections of a personal extension: quotes in one of several files, missing files and folders, environment variables with and without a source, unknown parts and roots, other machines, Pro packages, libraries, and a full workstation personal extension with 92 personal proofs (zero `wrong`, zero `unproven`). | UC-MAP-001 | verified |
| SRQ-MAP-003 | WHEN a caller asks cmoniq-map for the check, cmoniq-map shall give every recommended connection that counts, whose `from` is installed, whose settings the personal extension does not name, and whose proof holds or whose `to` is installed, the first result that applies in the order `not-installed`, `proven`, `not-checkable`, `proposed`. | Test — `test/check-connections.test.ts`, `test/doctor-connections.test.ts`, and `08_devOps_projects/lib/test_doctor_connections.mjs` cover every installation row in the table below with both synthetic maps and the five real public recommendations in `@cmoniq/cmoniq-map`. | UC-MAP-001 | verified |
| SRQ-MAP-004 | cmoniq-map shall add the address to the result `elsewhere`, the recommended value and the actual value to the results `differs` and `proposed`, and the reason and the way out to the results `wrong`, `not-checkable`, `not-installed`, `unproven` and `proposed`, without the value of a secret. | Test — `test/check-connections.test.ts` and `test/doctor-connections.test.ts` cover the address, both values, the reason and the way out, and that no result holds a secret or the credentials of an address. | UC-MAP-001 | verified |
| SRQ-MAP-005 | `createPublicMap()` shall include the fixed public views (`all`, `turn`, `requirements`, `batch`, `ops`, `checks`, `logs`) and per-connection allowlisted `views`, `validatePublicInterfaces()` shall refuse any unknown, duplicate, or `"all"` view ID, and `mergeMaps()` shall merge overlay views and connection `views` additively with the public map. | Test — `test/validate-public.test.ts` and `test/merge-and-layout.test.ts` cover `PUBLIC_VIEWS`, `PUBLIC_INTERFACE_VIEW_IDS`, strict refusal of unknown/duplicate/`"all"` view IDs, and additive `mergeMaps()` view and edge-view composition. | UC-MAP-002 | verified |
| SRQ-MAP-006 | WHEN an active ready runtime layer supplies a `LayerLens` (via `LayerDetail.lens` or `LayerSnapshot.lenses`) or a host calls `MapController.select({ lens })`, cmoniq-map shall narrow the tools-level canvas and inspector to the matching connections of the `LayerLens` (in lens order with optional `step` markers) and participating parts while keeping active ready layer badges and connection marks live, and shall clear any layer-owned lens when the supplying layer reloads, becomes unavailable, or is switched off. | Test — `test/lens.test.ts` and `test/layers-and-routing.test.ts` cover edge matching, lens edge ordering, explicit step label formatting, participating part collection, snapshot normalization/stripping on non-ready layers, and interactive DOM focus/toggle/clear behavior. | UC-MAP-002 | verified |

## Installations for the tests

| Installation | Expected |
|---|---|
| Each of the five packs, no personal extension, nothing set | No result `wrong`, and no line about a tool that is not installed |
| squirrelevant alone, with the address of the provider or of a local model server | No line |
| squirrelevant and quotapus with the recommended address | `proven`, no line |
| The same, then quotapus is removed, also with `localhost` in the address | `not-installed` with the setting and the address |
| squirrelevant and quotapus on an own port, no personal extension | `proposed` with both values |
| The same with the own port in the personal extension | `differs` in `wotter map check`, no line in `doctor` |
| The same, then quotapus is removed | `not-installed` |
| The personal extension names a value that the settings file does not have | `wrong` |
| rattorney and rizzstructions, and an own shop with a broken quote | One tool shows `wrong`, although wotter is missing |
| The same, and the folder of the shop is not on the machine | One tool shows the number 1 |
| A quote that holds in the second of two files, and the folder of the first is missing | `proven` |
| reqcoon, with rattorney on another machine in the personal extension | `elsewhere` with the address |
| The full suite, every settings file followed, environment variables not visible | Two lines `not-checkable` |
| A personal extension with invalid JSON | The reason `invalid_json`, no private text, every tool still works |
| User Mode with rattorney, whose web interface was started once and is stopped | One `health-check` target `unknown`, exit code 0 |
| All tools with the extension of the developer | No result `wrong` |
