---
title: "UC-MAP-001 — Know whether the map of my connections is still true"
sidebar_position: 1
description: "The developer asks an installed Cmoniq tool for its state and sees every connection that differs from the map, with the way out."
draft_state: ai-generated
ai_reason: "Written from the requirements that the developer approved on 2026-12-30 (draft version 4), not yet reviewed as a page."
---

# UC-MAP-001 — Know whether the map of my connections is still true

> **Status:** Partly built. cmoniq-map gives the results, but no `doctor` shows them yet.
>
> **Required by:** [PRQ-MAP-001](../intent/PRQ-MAP-001-the-map-of-the-connections-is-true-on-every-installation.md)

**Story:** A developer has installed only squirrelevant and quotapus. squirrelevant sends the requests of the agent programs to quotapus. Later the developer removes quotapus, but the settings of squirrelevant still point to the old address. The next request fails, and nothing says why.

**Actors:** the developer (primary), the installed Cmoniq tools. **Trigger:** the developer asks a Cmoniq tool for its state.

1. The developer calls `doctor` of an installed Cmoniq tool.
2. The Cmoniq tool compares its connections with the settings files and the personal extension.
3. The Cmoniq tool shows no line, because the map and the installation agree.

- **2a. A setting points to a removed Cmoniq tool:** the Cmoniq tool names the setting and the address. The developer installs the partner again or removes the setting.
- **2b. The source files no longer contain the quote:** the Cmoniq tool names the connection and the files. The developer corrects the map or the code.
- **2c. The Cmoniq tool cannot check a connection:** the Cmoniq tool names the reason and the way out. The state counts as no error.
- **2d. The personal extension cannot be read:** the Cmoniq tool names the reason and checks the recommended connections alone.
- **2e. A recommended setting is missing or has another value:** the Cmoniq tool shows the recommended and the actual value. The developer sets the recommended value, or adds the own value to the personal extension.
- **2f. The partner runs on another machine:** the Cmoniq tool shows the address.

**Afterwards:** every deviation is visible with its way out. The map, the settings and the code are unchanged.

Covered by SRQ-MAP-001, SRQ-MAP-002, SRQ-MAP-003, and SRQ-MAP-004 in [the system requirements](../system-requirements/cmoniq-map.md).
