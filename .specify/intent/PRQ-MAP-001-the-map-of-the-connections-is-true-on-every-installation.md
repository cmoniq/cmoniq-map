---
title: "PRQ-MAP-001 — The map of the connections is true on every installation"
sidebar_position: 1
description: "The map of the connections agrees with what the Cmoniq tools and the personal systems really do, with every selection of installed tools."
draft_state: ai-generated
ai_reason: "Written from the requirements that the developer approved on 2026-12-30 (draft version 4), not yet reviewed as a page."
---

# PRQ-MAP-001 — The map of the connections is true on every installation

> **Vision:** VIS-HRN-003 of the workspace that holds the Cmoniq tools (`.specify/vision/`)

## Statement

The map of the connections shall agree with what the Cmoniq tools and the personal systems of the developer really do, on every installation and with every selection of installed Cmoniq tools.

## Scope

**In scope:** connections between Cmoniq tools, and the personal systems that the developer adds.

**Not in scope:** a correction or a recommended setting that is applied without the developer; new connections of personal systems that nobody has added; a connection comment that is false on purpose.

## Success evidence

The deviations of 2026-12-30 are corrected; an outgoing call without a declaration or a connection comment, and a declaration that the map lacks, do not reach `main`; and the check gives the expected result for every installation in the table [Installations for the tests](../system-requirements/cmoniq-map.md#installations-for-the-tests).

See [UC-MAP-001](../use-cases/UC-MAP-001-know-whether-the-map-of-my-connections-is-still-true.md).
