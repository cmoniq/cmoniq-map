import { placeUnpositionedParts } from "./layout-parts.js"
import { NEUTRAL_PART_IDS, PUBLIC_PART_IDS, PUBLIC_TYPE_LABELS, TOPOLOGY_TYPE_LABELS } from "./public-catalog.js"
import type {
  MapConnection,
  MapDocument,
  MapGroup,
  MapLibraryInfo,
  MapOverlay,
  MapOverlayPart,
  MapPart,
  MapView,
  MapWarning,
  MapZone,
  ToolsLevel,
  TopologyLevel,
} from "./types.js"

const NEUTRAL_SET = new Set<string>(NEUTRAL_PART_IDS)
const PUBLIC_SET = new Set<string>(PUBLIC_PART_IDS)

function mergeById<T extends { readonly id: string }>(
  base: readonly T[],
  additions: readonly T[] | undefined,
): readonly T[] {
  if (!additions || additions.length === 0) return base.map((item) => ({ ...item }))
  const result = base.map((item) => ({ ...item }))
  const indexById = new Map<string, number>()
  result.forEach((item, index) => indexById.set(item.id, index))
  for (const addition of additions) {
    const existing = indexById.get(addition.id)
    if (existing !== undefined) result[existing] = { ...result[existing], ...addition }
    else {
      indexById.set(addition.id, result.length)
      result.push({ ...addition })
    }
  }
  return result
}

function mergeConnectionViews(
  baseViews: readonly string[] | undefined,
  overlayViews: readonly string[] | undefined,
): readonly string[] | undefined {
  if (!baseViews || baseViews.length === 0) return overlayViews ? [...overlayViews] : undefined
  if (!overlayViews || overlayViews.length === 0) return [...baseViews]
  return [...new Set([...baseViews, ...overlayViews])]
}

function mergeConnections(
  base: readonly MapConnection[],
  additions: readonly MapConnection[] | undefined,
): readonly MapConnection[] {
  if (!additions || additions.length === 0) return base.map((edge) => ({ ...edge }))
  const merged = base.map((edge) => ({ ...edge }))
  const indexByTriple = new Map<string, number>()
  merged.forEach((edge, index) => {
    const key = `${edge.from}\0${edge.to}\0${edge.type}`
    if (!indexByTriple.has(key)) indexByTriple.set(key, index)
  })
  for (const addition of additions) {
    const key = `${addition.from}\0${addition.to}\0${addition.type}`
    const existing = indexByTriple.get(key)
    if (existing !== undefined && merged[existing].at === undefined && merged[existing].what === undefined) {
      const views = mergeConnectionViews(merged[existing].views, addition.views)
      merged[existing] = {
        ...merged[existing],
        ...addition,
        ...(views !== undefined ? { views } : {}),
      }
    } else {
      merged.push({ ...addition })
    }
  }
  return merged
}

/** Give every part that only the overlay names a name and a scope, so that it can be drawn. */
function completeParts(
  base: readonly MapPart[],
  additions: readonly MapOverlayPart[] | undefined,
): readonly MapPart[] | undefined {
  const known = new Map(base.map((part) => [part.id, part]))
  return additions?.map((part) => {
    const existing = known.get(part.id)
    const hasName = part.name !== undefined && part.name.length > 0
    return {
      ...part,
      name: hasName ? (part.name as string) : (existing?.name ?? part.id),
      scope: part.scope ?? existing?.scope ?? (PUBLIC_SET.has(part.id) ? "cmoniq" : "personal"),
    }
  })
}

/** Join the libraries of both maps: a tool that only the overlay names is one more user of the library. */
function mergeLibraries(
  base: Readonly<Record<string, MapLibraryInfo>>,
  additions: Readonly<Record<string, MapLibraryInfo>>,
): Readonly<Record<string, MapLibraryInfo>> {
  const merged: Record<string, MapLibraryInfo> = { ...base }
  for (const [id, addition] of Object.entries(additions)) {
    const users = new Set([...(base[id]?.usedBy ?? []), ...addition.usedBy])
    merged[id] = { ...base[id], ...addition, usedBy: [...users].sort() }
  }
  return merged
}

/**
 * Merge a base map (typically `createPublicMap()`) with an optional private or user overlay.
 * Automatically places any private part that omits `pos` beside the public zones.
 */
export function mergeMaps(base: MapDocument, overlay?: MapOverlay | null): MapDocument {
  if (!overlay) return { ...base, tools: placeUnpositionedParts(base.tools) }

  const baseTools = base.tools
  const overTools = overlay.tools
  let components = mergeById<MapPart>(
    baseTools.components,
    completeParts(baseTools.components, overTools?.components),
  )
  if (overTools?.partOverrides) {
    components = components.map((part) => {
      const patch = overTools.partOverrides?.[part.id]
      return patch ? { ...part, ...patch } : part
    })
  }

  const mergedViews =
    (baseTools.views && baseTools.views.length > 0) || (overTools?.views && overTools.views.length > 0)
      ? mergeById<MapView>(baseTools.views ?? [], overTools?.views).map((view) => ({
          ...view,
          ...(view.without ? { without: [...view.without] } : {}),
        }))
      : undefined

  const mergedTools: ToolsLevel = placeUnpositionedParts({
    size: overTools?.size ?? baseTools.size,
    zones: mergeById<MapZone>(baseTools.zones, overTools?.zones),
    groups: mergeById<MapGroup>(baseTools.groups ?? [], overTools?.groups),
    types: { ...baseTools.types, ...(overTools?.types ?? {}) },
    ...(mergedViews !== undefined ? { views: mergedViews } : {}),
    components,
    interfaces: mergeConnections(baseTools.interfaces, overTools?.interfaces),
    ...(overTools?.libraries || baseTools.libraries
      ? { libraries: mergeLibraries(baseTools.libraries ?? {}, overTools?.libraries ?? {}) }
      : {}),
  })

  return {
    version: base.version ?? 1,
    ...(overlay.readOn ?? base.readOn ? { readOn: overlay.readOn ?? base.readOn } : {}),
    ...(overlay.docsBase ?? base.docsBase ? { docsBase: overlay.docsBase ?? base.docsBase } : {}),
    tools: mergedTools,
    ...(overlay.topology ?? base.topology ? { topology: overlay.topology ?? base.topology } : {}),
  }
}

/**
 * Keep only neutral parts, private/outside parts, and Cmoniq tools listed in `installedParts`,
 * plus connections where both ends are visible. Any connection listed in `keepConnections` is kept
 * together with its `from` and `to` parts even when one or both are not installed (SRQ-WOT-020).
 */
export function filterVisibleMap(
  map: MapDocument,
  installedParts?: ReadonlySet<string> | readonly string[] | null,
  keepConnections?: readonly Pick<MapConnection, "from" | "to" | "type">[],
): MapDocument {
  if (installedParts === undefined || installedParts === null) return map
  const installed = installedParts instanceof Set ? installedParts : new Set<string>(installedParts)
  const keptEdgeKeys = new Set(
    (keepConnections ?? []).map((edge) => `${edge.from}\0${edge.to}\0${edge.type}`),
  )
  const baseVisibleIds = new Set(
    map.tools.components
      .filter((part) => NEUTRAL_SET.has(part.id) || part.scope !== "cmoniq" || installed.has(part.id))
      .map((part) => part.id),
  )
  const forcedPartIds = new Set<string>()
  const visibleInterfaces = map.tools.interfaces.filter((edge) => {
    if (baseVisibleIds.has(edge.from) && baseVisibleIds.has(edge.to)) return true
    if (keptEdgeKeys.has(`${edge.from}\0${edge.to}\0${edge.type}`)) {
      forcedPartIds.add(edge.from)
      forcedPartIds.add(edge.to)
      return true
    }
    return false
  })
  const visibleComponents = map.tools.components.filter(
    (part) => baseVisibleIds.has(part.id) || forcedPartIds.has(part.id),
  )
  return {
    ...map,
    tools: {
      ...map.tools,
      components: visibleComponents,
      interfaces: visibleInterfaces,
    },
  }
}

export interface PrepareMapOptions {
  /** Known tools-level connection types supported by this library version (defaults to the 7 public types). */
  readonly knownToolsTypes?: ReadonlySet<string> | readonly string[]
  /** Known topology-level link types supported by this library version (defaults to the 7 topology types). */
  readonly knownTopologyTypes?: ReadonlySet<string> | readonly string[]
}

export interface PreparedMap {
  readonly map: MapDocument
  readonly warnings: readonly MapWarning[]
}

function toSet(input: ReadonlySet<string> | readonly string[] | undefined, fallbackKeys: readonly string[]): ReadonlySet<string> {
  if (input === undefined) return new Set<string>(fallbackKeys)
  return input instanceof Set ? input : new Set<string>(input)
}

function filterLevelEdges<E extends { readonly from: string; readonly to: string; readonly type: string }>(
  edges: readonly E[],
  validIds: ReadonlySet<string>,
  knownTypes: ReadonlySet<string>,
  level: "tools" | "topology",
  warnings: MapWarning[],
): readonly E[] {
  const unknownCounts = new Map<string, number>()
  let missingEndpoints = 0
  const kept: E[] = []

  for (const edge of edges) {
    if (!knownTypes.has(edge.type)) {
      unknownCounts.set(edge.type, (unknownCounts.get(edge.type) ?? 0) + 1)
      continue
    }
    if (!validIds.has(edge.from) || !validIds.has(edge.to)) {
      missingEndpoints += 1
      continue
    }
    kept.push(edge)
  }

  const unit = level === "tools" ? "connection" : "link"
  const suffix = level === "topology" ? " on the machines level" : ""
  for (const [type, count] of unknownCounts) {
    warnings.push({
      kind: "unknown-type",
      level,
      type,
      count,
      message: `Skipped ${count} ${unit}${count === 1 ? "" : "s"} with unknown type "${type}"${suffix} (this tool uses an older map library).`,
    })
  }
  if (missingEndpoints > 0) {
    warnings.push({
      kind: "missing-endpoint",
      level,
      count: missingEndpoints,
      message: `Skipped ${missingEndpoints} ${unit}${missingEndpoints === 1 ? "" : "s"} referencing an unknown ${level === "tools" ? "part" : "machine node"}.`,
    })
  }
  return kept
}

function filterTypeLabels(
  labels: Readonly<Record<string, string>>,
  knownTypes: ReadonlySet<string>,
): Record<string, string> {
  const kept: Record<string, string> = {}
  for (const [type, label] of Object.entries(labels)) {
    if (knownTypes.has(type)) kept[type] = label
  }
  return kept
}

/**
 * Prepare a map document for safe rendering, including older-library forward compatibility:
 * lays out unpositioned parts, skips connections whose `type` is unknown to this library
 * version instead of crashing, and emits explicit `MapWarning` records for every skipped entry.
 */
export function prepareMapForRender(map: MapDocument, options: PrepareMapOptions = {}): PreparedMap {
  const knownToolsTypes = toSet(options.knownToolsTypes, Object.keys(PUBLIC_TYPE_LABELS))
  const knownTopologyTypes = toSet(options.knownTopologyTypes, Object.keys(TOPOLOGY_TYPE_LABELS))
  const warnings: MapWarning[] = []

  const laidOutTools = placeUnpositionedParts(map.tools)
  const partIds = new Set(laidOutTools.components.map((part) => part.id))
  const keptToolEdges = filterLevelEdges(laidOutTools.interfaces, partIds, knownToolsTypes, "tools", warnings)

  let preparedTopology: TopologyLevel | undefined
  if (map.topology) {
    const nodeIds = new Set(map.topology.nodes.map((node) => node.id))
    const keptLinks = filterLevelEdges(map.topology.links, nodeIds, knownTopologyTypes, "topology", warnings)
    preparedTopology = {
      ...map.topology,
      types: filterTypeLabels(map.topology.types, knownTopologyTypes),
      links: keptLinks,
    }
  }

  return {
    map: {
      ...map,
      tools: {
        ...laidOutTools,
        types: filterTypeLabels(laidOutTools.types, knownToolsTypes),
        interfaces: keptToolEdges,
      },
      ...(preparedTopology ? { topology: preparedTopology } : {}),
    },
    warnings,
  }
}
