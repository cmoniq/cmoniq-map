/**
 * Per-tool `doctor` connection selection and rendering (SRQ-HRN-147).
 *
 * Pure, zero-I/O logic shared by every Cmoniq tool with `doctor` so the ownership and
 * fallback rules live in one place and never affect `doctor`'s exit code.
 */
import { checkConnections } from "./check-connections.js"
import { CMONIQ_TOOL_IDS, createPublicMap } from "./public-catalog.js"
import type { CheckedConnection, CmoniqToolId, ConnectionData, MapDocument } from "./types.js"

const PRO_SUFFIX = "-pro"
const WOTTER_ID = "wotter"
const CMONIQ_TOOL_SET = new Set<string>(CMONIQ_TOOL_IDS)

/** Cmoniq tools in `cmoniq-map` that depend on `cmoniq-config` and expose a `doctor` command. */
export const DOCTOR_TOOL_IDS: readonly CmoniqToolId[] = Object.freeze([
  "converseal",
  "ide-adapter",
  "quotapus",
  "rattorney",
  "reqcoon",
  "reqflect",
  "reqoncile",
  "rizzler",
  "rizzstructions",
  "squirrelevant",
  "taskybara",
  "tracehound",
  "wotter",
])

const DOCTOR_TOOL_SET = new Set<string>(DOCTOR_TOOL_IDS)

/** Connection-check lines owned by one tool's `doctor` command (SRQ-HRN-147). */
export interface DoctorConnectionsReport {
  /** Set when the personal extension could not be loaded (`read_error` | `invalid_json` | `invalid_shape`). */
  readonly extensionInvalid?: string
  /** Check results (never `proven` or `differs`) shown by this tool's `doctor`. */
  readonly results: readonly CheckedConnection[]
  /** Count of non-`wrong`, non-`proven`, non-`differs` unowned results (non-zero only for the fallback tool when `wotter` is absent). */
  readonly otherUnownedCount: number
}

function normalizeTool(name: string): string {
  const base = name.endsWith(PRO_SUFFIX) ? name.slice(0, -PRO_SUFFIX.length) : name
  return CMONIQ_TOOL_SET.has(base) ? base : name
}

/**
 * Select the connection check results that `tool`'s `doctor` shall show (SRQ-HRN-147):
 * - Always shows `extensionInvalid` when the personal extension is `invalid`.
 * - Shows every result except `proven` and `differs` where `tool` is the responsible tool
 *   (`from` if enabled and has `doctor`, else `to` under the same condition).
 * - While `wotter` is not installed and `tool` is the first alphabetically of the installed
 *   Cmoniq tools with `doctor`, also shows every `wrong` result and the count of all other
 *   non-`proven`/non-`differs` results for connections without a responsible tool.
 */
export function selectDoctorConnections(
  tool: string,
  data: ConnectionData,
  base: MapDocument = createPublicMap(),
): DoctorConnectionsReport {
  const selfTool = normalizeTool(tool)
  const installed = data.installedTools.map(normalizeTool)
  const callable = new Set(installed.filter((name) => DOCTOR_TOOL_SET.has(name)))
  const hasWotter = installed.includes(WOTTER_ID)
  const firstDoctorTool = [...callable].sort()[0] ?? null

  const checked = checkConnections(data, base)
  const results: CheckedConnection[] = []
  let otherUnownedCount = 0

  for (const entry of checked) {
    if (entry.result === "proven" || entry.result === "differs") continue
    const fromTool = normalizeTool(entry.from)
    const toTool = normalizeTool(entry.to)
    const responsible = callable.has(fromTool) ? fromTool : callable.has(toTool) ? toTool : null

    if (responsible !== null) {
      if (responsible === selfTool) results.push(entry)
    } else if (!hasWotter && firstDoctorTool === selfTool) {
      if (entry.result === "wrong") results.push(entry)
      else otherUnownedCount += 1
    }
  }

  const extensionInvalid =
    data.extension.state === "invalid" ? (data.extension.reason ?? "invalid") : undefined

  return {
    ...(extensionInvalid !== undefined ? { extensionInvalid } : {}),
    results,
    otherUnownedCount,
  }
}

/**
 * Safe wrapper for a tool's `doctor` command: reads connection data through caller-supplied
 * readers (keeping `@cmoniq/cmoniq-map` I/O-free) and never throws on a malformed tools registry.
 */
export function inspectDoctorConnections(
  tool: string,
  readData: () => ConnectionData,
  readExtension?: () => ConnectionData["extension"],
  base: MapDocument = createPublicMap(),
): DoctorConnectionsReport {
  try {
    return selectDoctorConnections(tool, readData(), base)
  } catch {
    const ext = readExtension ? readExtension() : { state: "absent", map: null }
    return {
      ...(ext.state === "invalid" ? { extensionInvalid: ext.reason ?? "invalid" } : {}),
      results: [],
      otherUnownedCount: 0,
    }
  }
}

function formatCheckedEntry(entry: CheckedConnection): string {
  const parts: string[] = [`[${entry.result}] ${entry.from} -> ${entry.to} (${entry.type})`]
  if (entry.address !== undefined) parts.push(`address=${entry.address}`)
  if (entry.values !== undefined && entry.values.length > 0) {
    const rendered = entry.values
      .map(
        (item) =>
          `${item.setting}: actual=${item.actual === null ? "unset" : String(item.actual)}, recommended=${String(item.recommended)}`,
      )
      .join("; ")
    parts.push(rendered)
  }
  if (entry.reason !== undefined) parts.push(`— ${entry.reason}`)
  if (entry.wayOut !== undefined) parts.push(`(way out: ${entry.wayOut})`)
  return parts.join(" ")
}

/**
 * Format a `DoctorConnectionsReport` as human-readable lines.
 * Returns an empty array when there is nothing to show.
 */
export function formatDoctorConnectionLines(report: DoctorConnectionsReport): readonly string[] {
  const lines: string[] = []
  if (report.extensionInvalid !== undefined) {
    lines.push(
      `Personal map extension is invalid (${report.extensionInvalid}); checking recommended connections only.`,
    )
  }
  for (const entry of report.results) {
    lines.push(formatCheckedEntry(entry))
  }
  if (report.otherUnownedCount > 0) {
    const noun = report.otherUnownedCount === 1 ? "result" : "results"
    lines.push(
      `${report.otherUnownedCount} other connection check ${noun} without a responsible tool.`,
    )
  }
  return lines
}
