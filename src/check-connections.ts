/**
 * Compare the connections of the map with the machine.
 *
 * The caller passes everything that is known about the machine. This module opens no file and no
 * network connection, so that every tool gives the same answer and tests need no machine.
 */
import { formatAddress, isMachineAddress, isSameValue, parseAddress, withoutCredentials } from "./connection-addresses.js"
import {
  hasProof,
  isSameSetting,
  judgeProof,
  listSources,
  nameSetting,
  readActualValue,
  splitSource,
  type ProofContext,
} from "./connection-proof.js"
import { mergeMaps } from "./merge-maps.js"
import { CMONIQ_TOOL_IDS, createPublicMap, NEUTRAL_PART_IDS } from "./public-catalog.js"
import type {
  CheckedConnection,
  ConnectionData,
  ConnectionMap,
  ConnectionPlace,
  ConnectionResult,
  ConnectionValue,
  MapConnection,
  MapDocument,
  MapOverlay,
  MapSetting,
} from "./types.js"

const PRO_SUFFIX = "-pro"
const NEUTRAL_SET = new Set<string>(NEUTRAL_PART_IDS)
const DEFAULT_CMONIQ_TOOLS: ReadonlySet<string> = new Set<string>(CMONIQ_TOOL_IDS)
const DECLARATION_PROOF_TYPES: ReadonlySet<string> = new Set(["cli", "http", "file"])
const NON_DECLARATION_CALLERS: ReadonlySet<string> = new Set(["user", "agents", "registry"])
const LOG_ARCHIVE_PART = "logs"

type RecommendedConnection = MapConnection & { readonly settings: readonly MapSetting[] }

interface CheckContext extends ProofContext {
  readonly map: MapDocument
  readonly baseConnections: readonly MapConnection[]
  readonly recommended: readonly RecommendedConnection[]
  readonly personal: readonly MapConnection[]
  /** The Cmoniq tools of the base map, including the shared libraries. */
  readonly tools: ReadonlySet<string>
  readonly installed: ReadonlySet<string>
}

/** Return every connection with its place on this machine, and every library. */
export function resolveConnectionMap(data: ConnectionData, base: MapDocument = createPublicMap()): ConnectionMap {
  const context = createContext(data, base)
  return {
    connections: context.map.tools.interfaces.map((connection) => ({
      ...connection,
      place: findPlace(connection, context),
      ...(isOnlyRecommended(connection, context) ? { recommended: true as const } : {}),
    })),
    libraries: context.map.tools.libraries ?? {},
  }
}

/** Check the connections of the personal extension and the recommended connections of the base map. */
export function checkConnections(
  data: ConnectionData,
  base: MapDocument = createPublicMap(),
): readonly CheckedConnection[] {
  const context = createContext(data, base)
  const personal = context.personal.filter(
    (connection) => hasProof(connection) || !includesConnection(context.baseConnections, connection, context),
  )
  return [
    ...personal.map((connection) => checkPersonalConnection(connection, context)),
    ...context.recommended.flatMap((connection) => checkRecommendedConnection(connection, context) ?? []),
  ]
}

/** Return the normalized set of installed Cmoniq tools and libraries on this machine. */
export function resolveInstalledParts(
  data: ConnectionData,
  base: MapDocument = createPublicMap(),
): ReadonlySet<string> {
  return createContext(data, base).installed
}

/**
 * Whether a connection's proof in code is a declaration (`connectTo` / `connectFrom`), as opposed
 * to a hook/MCP registration, a log-archive import, a tools-registry read, a neutral-caller
 * exception, or a personal-system quote.
 */
export function isDeclarationProvenConnection(
  connection: Pick<MapConnection, "from" | "to" | "type">,
  base: MapDocument = createPublicMap(),
): boolean {
  if (!DECLARATION_PROOF_TYPES.has(connection.type)) return false
  const tools = collectToolIds(base)
  const from = withoutProSuffix(connection.from, tools)
  const to = withoutProSuffix(connection.to, tools)
  if (NON_DECLARATION_CALLERS.has(from) || to === LOG_ARCHIVE_PART) return false
  if (!tools.has(from) && !tools.has(to)) return false
  return base.tools.interfaces.some(
    (entry) =>
      entry.type === connection.type &&
      withoutProSuffix(entry.from, tools) === from &&
      withoutProSuffix(entry.to, tools) === to,
  )
}

function collectToolIds(base: MapDocument): ReadonlySet<string> {
  return new Set([
    ...base.tools.components.filter((part) => part.scope === "cmoniq" && !NEUTRAL_SET.has(part.id)).map(({ id }) => id),
    ...Object.keys(base.tools.libraries ?? {}),
  ])
}

function createContext(data: ConnectionData, base: MapDocument): CheckContext {
  // `readConnectionData` has checked the format of the personal extension.
  const extension = data.extension.map as MapOverlay | null
  const map = mergeMaps(base, extension)
  const tools = collectToolIds(base)
  return {
    data,
    map,
    tools,
    roots: extension?.roots ?? {},
    baseConnections: base.tools.interfaces,
    recommended: base.tools.interfaces.filter(isRecommended),
    personal: extension?.tools?.interfaces ?? [],
    installed: findInstalledTools(data.installedTools, map, tools),
  }
}

function isRecommended(connection: MapConnection): connection is RecommendedConnection {
  return connection.settings !== undefined
}

/** A library has no executable of its own: it is installed when an installed tool uses it. */
function findInstalledTools(
  installedTools: readonly string[],
  map: MapDocument,
  tools: ReadonlySet<string>,
): ReadonlySet<string> {
  const installed = new Set(installedTools.map((tool) => withoutProSuffix(tool, tools)))
  let before: number
  do {
    before = installed.size
    for (const [library, { usedBy }] of Object.entries(map.tools.libraries ?? {})) {
      if (usedBy.some((tool) => installed.has(withoutProSuffix(tool, tools)))) installed.add(library)
    }
  } while (installed.size > before)
  return installed
}

/** On the map, the package `<tool>-pro` counts as `<tool>`. */
export function withoutProSuffix(part: string, tools: ReadonlySet<string> = DEFAULT_CMONIQ_TOOLS): string {
  const tool = part.endsWith(PRO_SUFFIX) ? part.slice(0, -PRO_SUFFIX.length) : part
  return tools.has(tool) ? tool : part
}

function isMissingTool(part: string, { tools, installed }: CheckContext): boolean {
  const tool = withoutProSuffix(part, tools)
  return tools.has(tool) && !installed.has(tool)
}

function isSameConnection(first: MapConnection, second: MapConnection, { tools }: CheckContext): boolean {
  return (
    first.type === second.type &&
    withoutProSuffix(first.from, tools) === withoutProSuffix(second.from, tools) &&
    withoutProSuffix(first.to, tools) === withoutProSuffix(second.to, tools)
  )
}

function includesConnection(
  connections: readonly MapConnection[],
  wanted: MapConnection,
  context: CheckContext,
): boolean {
  return connections.some((connection) => isSameConnection(connection, wanted, context))
}

function findPlace(connection: MapConnection, context: CheckContext): ConnectionPlace {
  if (isMissingTool(connection.from, context)) return "not-installed"
  if (findOtherMachine(connection, context) !== null) return "elsewhere"
  return isMissingTool(connection.to, context) ? "not-installed" : "here"
}

function findOtherMachine(connection: MapConnection, { data }: CheckContext): string | null {
  for (const setting of connection.settings ?? []) {
    const address = parseAddress(setting.value)
    if (address !== null && !isMachineAddress(address, data.machineAddresses)) return formatAddress(address)
  }
  return null
}

/** The proof in the personal extension counts, because it names the values that the user has chosen. */
function isOnlyRecommended(connection: MapConnection, context: CheckContext): boolean {
  const recommended = context.recommended.filter((candidate) => isSameConnection(candidate, connection, context))
  if (recommended.length === 0) return false
  const own = context.personal.filter(
    (candidate) => hasProof(candidate) && isSameConnection(candidate, connection, context),
  )
  return !(own.length > 0 ? own : recommended).some((candidate) => judgeProof(candidate, context)?.state === "holds")
}

function describeResult(
  { from, to, type }: MapConnection,
  result: ConnectionResult,
  details: Omit<CheckedConnection, "from" | "to" | "type" | "result"> = {},
): CheckedConnection {
  return { from, to, type, result, ...details }
}

function checkPersonalConnection(connection: MapConnection, context: CheckContext): CheckedConnection {
  const fault = findMapFault(connection, context)
  if (fault !== null) return describeResult(connection, "wrong", fault)

  const proof = judgeProof(connection, context)
  if (proof?.state === "fails") {
    const wayOut = "correct the connection in the personal extension, or the file that it names"
    return describeResult(connection, "wrong", { reason: proof.reason, wayOut })
  }

  const place = findPlace(connection, context)
  const address = findOtherMachine(connection, context)
  if (place === "elsewhere" && address !== null) return describeResult(connection, "elsewhere", { address })
  if (proof?.state === "unreadable") {
    return describeResult(connection, "not-checkable", { reason: proof.reason, wayOut: proof.wayOut })
  }
  if (place === "not-installed") return describeMissingTool(connection, context)
  if (proof === null) {
    const wayOut = 'add "proof" with a list of files in "src", or "settings", to the connection'
    return describeResult(connection, "unproven", { reason: "the connection names no proof and no settings", wayOut })
  }

  const values = listDifferences(connection, context)
  return values.length > 0 ? describeResult(connection, "differs", { values }) : describeResult(connection, "proven")
}

/** What the personal extension itself does not say: a part, or the folder of a source. */
function findMapFault(
  connection: MapConnection,
  { map, roots, tools }: CheckContext,
): { readonly reason: string; readonly wayOut: string } | null {
  const parts = new Set([...map.tools.components.map(({ id }) => id), ...Object.keys(map.tools.libraries ?? {})])
  for (const part of [connection.from, connection.to]) {
    if (parts.has(part) || parts.has(withoutProSuffix(part, tools))) continue
    return {
      reason: `the map has no part "${part}"`,
      wayOut: `add "${part}" to "tools.components" of the personal extension, or correct the name`,
    }
  }
  for (const source of listSources(connection)) {
    const parsed = splitSource(source)
    if (parsed === null) {
      return { reason: `"src" names "${source}" without a root`, wayOut: 'write the source as "<root>:<path>"' }
    }
    if (!Object.hasOwn(roots, parsed.root)) {
      return {
        reason: `"roots" has no folder for "${parsed.root}"`,
        wayOut: `add "${parsed.root}" to "roots" of the personal extension`,
      }
    }
  }
  return null
}

function describeMissingTool(connection: MapConnection, context: CheckContext): CheckedConnection {
  const missing = isMissingTool(connection.from, context) ? connection.from : connection.to
  const pointer = (connection.settings ?? []).find((setting) => setting.secret !== true)
  if (pointer === undefined || pointer.value === undefined) {
    return describeResult(connection, "not-installed", {
      reason: `${missing} is not installed`,
      wayOut: `install ${missing}, or remove the connection from the personal extension`,
    })
  }
  const address = parseAddress(pointer.value)
  const target = address === null ? String(withoutCredentials(pointer.value)) : formatAddress(address)
  return describeResult(connection, "not-installed", {
    reason: `${missing} is not installed, but ${nameSetting(pointer)} is ${target}`,
    wayOut: `install ${missing}, or remove the setting`,
  })
}

/** The settings that hold with another value than the recommended one. */
function listDifferences(connection: MapConnection, context: CheckContext): readonly ConnectionValue[] {
  const recommended = context.recommended
    .filter((candidate) => isSameConnection(candidate, connection, context))
    .flatMap(({ settings }) => settings)
  return (connection.settings ?? []).flatMap((setting) => {
    const proposal = recommended.find((candidate) => isSameSetting(candidate, setting))
    if (proposal?.value === undefined || setting.value === undefined) return []
    if (isSameValue(setting.value, proposal.value)) return []
    const actual = withoutCredentials(setting.value)
    return [{ setting: nameSetting(setting), recommended: proposal.value, actual }]
  })
}

/** Check a recommended connection, or return `null` when it says nothing about this machine. */
function checkRecommendedConnection(
  connection: RecommendedConnection,
  context: CheckContext,
): CheckedConnection | null {
  if (isMissingTool(connection.from, context) || !isCounted(connection, context)) return null
  const named = context.personal.flatMap(({ settings }) => settings ?? [])
  if (sharesSetting(connection.settings, named)) return null

  const proof = judgeProof(connection, context)
  const isTargetMissing = isMissingTool(connection.to, context)
  if (proof === null || (proof.state !== "holds" && isTargetMissing)) return null
  if (isTargetMissing) return describeMissingTool(connection, context)
  if (proof.state === "holds") return describeResult(connection, "proven")
  if (proof.state === "unreadable") {
    return describeResult(connection, "not-checkable", { reason: proof.reason, wayOut: proof.wayOut })
  }
  return describeResult(connection, "proposed", {
    values: listProposals(connection, context),
    reason: proof.reason,
    wayOut: "set the recommended value, or name your own value in the personal extension",
  })
}

function listProposals(connection: RecommendedConnection, { data }: CheckContext): readonly ConnectionValue[] {
  return connection.settings.flatMap((setting) =>
    setting.value === undefined
      ? []
      : [{ setting: nameSetting(setting), recommended: setting.value, actual: readActualValue(setting, data) }],
  )
}

function sharesSetting(first: readonly MapSetting[], second: readonly MapSetting[]): boolean {
  return first.some((setting) => second.some((candidate) => isSameSetting(setting, candidate)))
}

/**
 * Of several recommended connections for the same setting only one counts: the one that is in
 * effect, otherwise the first with an installed target, otherwise the first.
 */
function isCounted(connection: RecommendedConnection, context: CheckContext): boolean {
  const rivals = context.recommended.filter((candidate) => sharesSetting(candidate.settings, connection.settings))
  const counted =
    rivals.find((candidate) => judgeProof(candidate, context)?.state === "holds") ??
    rivals.find((candidate) => !isMissingTool(candidate.to, context)) ??
    rivals[0]
  return counted === connection
}
