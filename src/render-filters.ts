/**
 * Pure issue-filtering helpers for `@cmoniq/cmoniq-map`'s "Issues only" mode.
 *
 * Separates directly flagged parts/machines (`partIssueIds`) from endpoints highlighted
 * because of a flagged connection (`highlightedNodeIds`), so "Issues only" isolates
 * faulty parts and faulty connections without pulling in unrelated healthy neighbors.
 */
import { collectConnectionLayerEntries, collectPartLayerEntries } from "./layers.js"
import { getMachineMembers } from "./render-canvas.js"
import type {
  LayerSnapshot,
  MapConnection,
  MapDocument,
  MapLevelId,
  TopologyLink,
  TopologyNode,
} from "./types.js"

export interface IssueFilterSummary {
  /** Parts (or machines) directly flagged with `attention` or `failed`. */
  readonly partIssueIds: ReadonlySet<string>
  /** All nodes to keep un-dimmed and named when "Issues only" is active (flagged parts + ends of flagged edges). */
  readonly highlightedNodeIds: ReadonlySet<string>
  /** Total distinct flagged parts/machines plus directly flagged connections for the button badge count. */
  readonly issueCount: number
}

function isIssueState(state: "ok" | "attention" | "failed"): boolean {
  return state === "attention" || state === "failed"
}

/** Collect directly flagged parts/machines, highlighted nodes, and issue count for the active layers. */
export function collectIssueSummary(
  map: MapDocument,
  level: MapLevelId,
  machineById: ReadonlyMap<string, TopologyNode>,
  layerStore: ReadonlyMap<string, LayerSnapshot>,
  activeLayers: ReadonlySet<string>,
): IssueFilterSummary {
  const partIssueIds = new Set<string>()
  const highlightedNodeIds = new Set<string>()
  const partById = new Map(map.tools.components.map((part) => [part.id, part]))
  let flaggedEdgeCount = 0

  if (level === "tools") {
    for (const part of map.tools.components) {
      const records = collectPartLayerEntries(layerStore, activeLayers, part)
      if (records.some((r) => isIssueState(r.entry.state))) {
        partIssueIds.add(part.id)
        highlightedNodeIds.add(part.id)
      }
    }
    for (const edge of map.tools.interfaces) {
      const marks = collectConnectionLayerEntries(layerStore, activeLayers, edge)
      if (marks.some((m) => isIssueState(m.entry.state))) {
        flaggedEdgeCount += 1
        highlightedNodeIds.add(edge.from)
        highlightedNodeIds.add(edge.to)
      }
    }
    return { partIssueIds, highlightedNodeIds, issueCount: partIssueIds.size + flaggedEdgeCount }
  }

  for (const [id, node] of machineById) {
    const memberIds = [id, ...getMachineMembers(node, map.tools.components)]
    const hasIssue = memberIds.some((memberId) =>
      collectPartLayerEntries(layerStore, activeLayers, partById.get(memberId) ?? memberId).some((r) =>
        isIssueState(r.entry.state),
      ),
    )
    if (hasIssue) {
      partIssueIds.add(id)
      highlightedNodeIds.add(id)
    }
  }
  return { partIssueIds, highlightedNodeIds, issueCount: partIssueIds.size }
}

/** Return true when an edge is directly marked with an issue or touches a directly flagged part/machine. */
export function isEdgeRelevantToIssues(
  edge: MapConnection | TopologyLink,
  level: MapLevelId,
  partIssueIds: ReadonlySet<string>,
  layerStore: ReadonlyMap<string, LayerSnapshot>,
  activeLayers: ReadonlySet<string>,
): boolean {
  if (level === "tools") {
    const marks = collectConnectionLayerEntries(layerStore, activeLayers, edge as MapConnection)
    if (marks.some((m) => isIssueState(m.entry.state))) return true
  }
  return partIssueIds.has(edge.from) || partIssueIds.has(edge.to)
}
