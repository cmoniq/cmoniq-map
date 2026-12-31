---
title: "UC-MAP-002 — Filter the map by public view or focus a layer-supplied path"
sidebar_position: 2
description: "The developer narrows the tools-level interface map to a portable public view or activates a layer-supplied edge lens to inspect one path alongside live layer badges."
draft_state: ai-generated
ai_reason: "Drafted from the developer's 2026-12-30 1A/2A decision for Slice 1 (t-0ff4ce), not yet reviewed as a page."
---

# UC-MAP-002 — Filter the map by public view or focus a layer-supplied path

> **Status:** Built (`t-0ff4ce`).
>
> **Required by:** [PRQ-MAP-001](../intent/PRQ-MAP-001-the-map-of-the-connections-is-true-on-every-installation.md)

**Story:** A developer opens the interface map on a fresh Cmoniq installation with no personal extension. Showing all 99 public connections at once makes the tools level hard to scan, and switching on a runtime layer (such as `Workflows`) still leaves unrelated connections visible. The developer wants portable built-in views on the public map and a generic way for any active layer to focus the canvas onto a specific path of connections while keeping every active layer's status badges live.

**Actors:** the developer (primary), `@cmoniq/cmoniq-map` renderer, active runtime layers. **Trigger:** the developer chooses a view button or activates a focus lens supplied by a ready runtime layer.

1. On initial render of a public-only map, `@cmoniq/cmoniq-map` shows the default `Overview` (`all`) view (hiding `checks` and `logs`) and offers portable public views (`turn`, `requirements`, `batch`, `ops`, `checks`, `logs`).
2. When a personal extension is merged via `mergeMaps()`, its private views and edge view tags merge additively with the public views so portable public view IDs keep working alongside personal views.
3. When an active ready layer supplies a focus lens (on a part detail row or on the layer snapshot), the developer clicks its focus control.
4. `@cmoniq/cmoniq-map` narrows the tools-level canvas to the lens's connections and participating parts, displays any explicit step markers on the focused lines and inspector rows, and keeps badges and connection marks from all active ready layers visible.
5. Clicking the active focus control again, pressing `Escape`, clicking `Clear`, or switching off the owning layer clears the lens cleanly.

- **3a. The layer supplying the active lens reloads, fails, or is switched off:** `@cmoniq/cmoniq-map` clears the stale lens immediately so unavailable layers never hold stale focus state.
- **1a. A public catalog entry names an unknown or private view ID:** `validatePublicInterfaces()` refuses it loudly at test and pre-land time.

**Afterwards:** the developer reads only the relevant slice or path of the map without duplicating workflow logic inside `@cmoniq/cmoniq-map`.

Covered by SRQ-MAP-005 and SRQ-MAP-006 in [the system requirements](../system-requirements/cmoniq-map.md).
