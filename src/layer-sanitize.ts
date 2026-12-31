/**
 * Pure allowlist sanitizer for untrusted `@cmoniq/cmoniq-map` `LayerSnapshot` payloads
 * proxied across sibling local tool servers (`wotter`, `reqcoon`, `tracehound-pro`) or
 * parsed from CLI JSON output (`tracehound map-layer --json`).
 *
 * Performs zero I/O, validates every entry, connection mark, and `LayerLens`, rewrites
 * safe relative `#...` hash links onto an optional loopback `baseUrl`, drops unsafe URL
 * schemes (`javascript:`, `data:`, etc.), clamps `id`/`name` to the requested layer spec,
 * and fails closed to an explicit `unavailable` snapshot with cleared entries.
 */
import { DEFAULT_LAYER_TIMEOUT_MS, LAYER_STATE_ORDER } from "./layers.js"
import type {
  ConnectionLayerEntry,
  LayerDetail,
  LayerEntry,
  LayerLens,
  LayerLensEdge,
  LayerSnapshot,
  LayerState,
} from "./layer-types.js"

const VALID_LAYER_STATES = new Set<string>(LAYER_STATE_ORDER)
const SAFE_EXTERNAL_PROTOCOLS = new Set(["http:", "https:"])

/** Options controlling `sanitizeProxiedLayerSnapshot()`. */
export interface SanitizeProxiedLayerOptions {
  /** Authoritative layer ID to stamp onto the sanitized snapshot (prevents ID hijacking). */
  readonly id: string
  /** Authoritative display name for the layer. */
  readonly name: string
  /** Optional loopback base URL (e.g. `http://127.0.0.1:4173`) used to expand `#...` links. */
  readonly baseUrl?: string
  /** Fallback timeout budget (ms) when the upstream snapshot omits a valid positive `timeoutMs`. */
  readonly timeoutMs?: number
  /** Fallback reason when upstream returns non-ready/malformed data without an explicit `reason`. */
  readonly unavailableReason?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isLayerState(value: unknown): value is LayerState {
  return typeof value === "string" && VALID_LAYER_STATES.has(value)
}

function resolvePositiveTimeoutMs(raw: unknown, fallback: number): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return Math.trunc(raw)
  return fallback
}

function readNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

/** Read an optional non-empty `reason` string from an upstream layer response payload. */
export function readLayerUpstreamReason(payload: unknown): string | null {
  if (!isRecord(payload)) return null
  return readNonEmptyString(payload["reason"]) ?? null
}

/** Build an explicit `unavailable` snapshot with cleared entries, connections, and lenses. */
export function buildUnavailableLayerSnapshot(options: {
  readonly id: string
  readonly name: string
  readonly reason: string
  readonly timeoutMs?: number
}): LayerSnapshot {
  const timeoutMs = resolvePositiveTimeoutMs(options.timeoutMs, DEFAULT_LAYER_TIMEOUT_MS)
  return {
    id: options.id,
    name: options.name,
    status: "unavailable",
    reason: options.reason,
    timeoutMs,
    entries: [],
  }
}

function normalizeProxiedLink(rawLink: unknown, baseUrl: string | undefined): string | undefined {
  const trimmed = readNonEmptyString(rawLink)
  if (trimmed === undefined) return undefined
  if (trimmed.startsWith("#")) {
    return baseUrl ? `${baseUrl.replace(/\/+$/, "")}/${trimmed}` : trimmed
  }
  try {
    const parsed = new URL(trimmed)
    return SAFE_EXTERNAL_PROTOCOLS.has(parsed.protocol) ? trimmed : undefined
  } catch {
    return undefined
  }
}

function sanitizeLensEdge(raw: unknown): LayerLensEdge | null {
  if (!isRecord(raw)) return null
  const from = readNonEmptyString(raw["from"])
  const to = readNonEmptyString(raw["to"])
  const type = readNonEmptyString(raw["type"])
  if (!from || !to || !type) return null
  const step = readNonEmptyString(raw["step"])
  return {
    from,
    to,
    type,
    ...(step !== undefined ? { step } : {}),
  }
}

function sanitizeLayerLens(raw: unknown): LayerLens | undefined {
  if (!isRecord(raw)) return undefined
  const id = readNonEmptyString(raw["id"])
  const title = readNonEmptyString(raw["title"])
  if (!id || !title || !Array.isArray(raw["edges"])) return undefined
  const edges: LayerLensEdge[] = []
  for (const item of raw["edges"]) {
    const sanitized = sanitizeLensEdge(item)
    if (sanitized !== null) edges.push(sanitized)
  }
  if (edges.length === 0) return undefined
  const note = readNonEmptyString(raw["note"])
  const rawParts = Array.isArray(raw["parts"]) ? raw["parts"] : undefined
  const parts = rawParts
    ?.map((item) => readNonEmptyString(item))
    .filter((item): item is string => item !== undefined)
  return {
    id,
    title,
    ...(note !== undefined ? { note } : {}),
    edges,
    ...(parts && parts.length > 0 ? { parts } : {}),
  }
}

function sanitizeDetails(rawDetails: unknown, baseUrl: string | undefined): readonly LayerDetail[] | undefined {
  if (!Array.isArray(rawDetails)) return undefined
  const out: LayerDetail[] = []
  for (const item of rawDetails) {
    if (!isRecord(item)) continue
    if (typeof item["label"] !== "string" || typeof item["text"] !== "string") continue
    const state = isLayerState(item["state"]) ? item["state"] : undefined
    const link = normalizeProxiedLink(item["link"], baseUrl)
    const lens = sanitizeLayerLens(item["lens"])
    out.push({
      label: item["label"],
      text: item["text"],
      ...(state !== undefined ? { state } : {}),
      ...(link !== undefined ? { link } : {}),
      ...(lens !== undefined ? { lens } : {}),
    })
  }
  return out.length > 0 ? out : undefined
}

function sanitizeEntries(rawEntries: readonly unknown[], baseUrl: string | undefined): readonly LayerEntry[] {
  const out: LayerEntry[] = []
  for (const item of rawEntries) {
    if (!isRecord(item)) continue
    if (typeof item["part"] !== "string" || item["part"].length === 0) continue
    if (!isLayerState(item["state"]) || typeof item["text"] !== "string") continue
    const link = normalizeProxiedLink(item["link"], baseUrl)
    const details = sanitizeDetails(item["details"], baseUrl)
    out.push({
      part: item["part"],
      state: item["state"],
      text: item["text"],
      ...(link !== undefined ? { link } : {}),
      ...(details !== undefined ? { details } : {}),
    })
  }
  return out
}

function sanitizeConnections(rawConnections: unknown): readonly ConnectionLayerEntry[] | undefined {
  if (!Array.isArray(rawConnections)) return undefined
  const out: ConnectionLayerEntry[] = []
  for (const item of rawConnections) {
    if (!isRecord(item)) continue
    if (
      typeof item["from"] !== "string" ||
      typeof item["to"] !== "string" ||
      typeof item["type"] !== "string" ||
      !isLayerState(item["state"]) ||
      typeof item["text"] !== "string"
    ) {
      continue
    }
    out.push({
      from: item["from"],
      to: item["to"],
      type: item["type"],
      state: item["state"],
      text: item["text"],
    })
  }
  return out.length > 0 ? out : undefined
}

function sanitizeLenses(rawLenses: unknown): readonly LayerLens[] | undefined {
  if (!Array.isArray(rawLenses)) return undefined
  const out: LayerLens[] = []
  for (const item of rawLenses) {
    const lens = sanitizeLayerLens(item)
    if (lens !== undefined) out.push(lens)
  }
  return out.length > 0 ? out : undefined
}

/**
 * Validate and normalize an untrusted upstream `LayerSnapshot` payload.
 *
 * Always returns a valid `LayerSnapshot`: transitions cleanly to `status: "unavailable"` with
 * empty `entries` on any non-object, non-ready status, or missing `entries` array.
 */
export function sanitizeProxiedLayerSnapshot(
  payload: unknown,
  options: SanitizeProxiedLayerOptions,
): LayerSnapshot {
  const timeoutMs = resolvePositiveTimeoutMs(options.timeoutMs, DEFAULT_LAYER_TIMEOUT_MS)
  const fallbackReason = options.unavailableReason ?? `${options.name} layer unavailable`

  if (!isRecord(payload)) {
    return buildUnavailableLayerSnapshot({
      id: options.id,
      name: options.name,
      reason: `${options.name} returned unreadable layer data`,
      timeoutMs,
    })
  }

  if (payload["status"] !== "ready") {
    return buildUnavailableLayerSnapshot({
      id: options.id,
      name: options.name,
      reason: readLayerUpstreamReason(payload) ?? fallbackReason,
      timeoutMs,
    })
  }

  if (!Array.isArray(payload["entries"])) {
    return buildUnavailableLayerSnapshot({
      id: options.id,
      name: options.name,
      reason: `${options.name} returned invalid layer entries`,
      timeoutMs,
    })
  }

  const entries = sanitizeEntries(payload["entries"], options.baseUrl)
  const connections = sanitizeConnections(payload["connections"])
  const lenses = sanitizeLenses(payload["lenses"])
  const checkedAt = typeof payload["checkedAt"] === "string" ? payload["checkedAt"] : undefined
  const reportedTimeout = resolvePositiveTimeoutMs(payload["timeoutMs"], timeoutMs)

  return {
    id: options.id,
    name: options.name,
    status: "ready",
    ...(checkedAt !== undefined ? { checkedAt } : {}),
    timeoutMs: reportedTimeout,
    entries,
    ...(connections !== undefined ? { connections } : {}),
    ...(lenses !== undefined ? { lenses } : {}),
  }
}
