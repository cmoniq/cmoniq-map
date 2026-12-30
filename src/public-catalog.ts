import type {
  CmoniqToolId,
  GridPoint,
  MapDocument,
  MapGroup,
  MapPart,
  MapZone,
  NeutralPartId,
  PublicInterface,
  PublicInterfaceType,
  PublicPartId,
  TopologyLinkType,
} from "./types.js"

/** Fixed list of Cmoniq tools and shared libraries from the Cmoniq umbrella catalog. */
export const CMONIQ_TOOL_IDS: readonly CmoniqToolId[] = Object.freeze([
  "benchhound",
  "cmon-logging",
  "cmoniq-config",
  "cmoniq-map",
  "converseal",
  "ide-adapter",
  "lockodile",
  "quotapus",
  "rattorney",
  "redactor",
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

/** The five neutral parts that exist independently of any personal setup. */
export const NEUTRAL_PART_IDS: readonly NeutralPartId[] = Object.freeze([
  "user",
  "agents",
  "providers",
  "registry",
  "logs",
])

/** Complete fixed allowlist for `from` and `to` in public interfaces. */
export const PUBLIC_PART_IDS: readonly PublicPartId[] = Object.freeze([
  ...CMONIQ_TOOL_IDS,
  ...NEUTRAL_PART_IDS,
])

/** The seven connection types of the interface map. */
export const PUBLIC_INTERFACE_TYPES: readonly PublicInterfaceType[] = Object.freeze([
  "hook",
  "mcp",
  "http",
  "cli",
  "file",
  "git",
  "net",
])

/** Human-readable labels for the seven tools-level connection types. */
export const PUBLIC_TYPE_LABELS: Readonly<Record<PublicInterfaceType, string>> = Object.freeze({
  hook: "Hook",
  mcp: "MCP",
  http: "HTTP",
  cli: "Command or module",
  file: "File",
  git: "Git",
  net: "Other protocol",
})

/** Human-readable labels for the seven machines/topology-level link types. */
export const TOPOLOGY_TYPE_LABELS: Readonly<Record<TopologyLinkType, string>> = Object.freeze({
  vpn: "VPN",
  http: "HTTPS or HTTP",
  git: "Git or image push",
  ssh: "SSH",
  net: "Other protocol",
  dns: "DNS",
  file: "File copy",
})

/** Default compact canvas dimensions `[columns, rows]` for the public-only map. */
export const PUBLIC_MAP_SIZE: GridPoint = Object.freeze([8.6, 7.05])

/** Default zones for the public-only map (no private machines or personal zones). */
export const PUBLIC_ZONES: readonly MapZone[] = Object.freeze([
  Object.freeze({ id: "user", name: "User" }),
  Object.freeze({ id: "station", name: "Workstation", icon: "desktop", frame: Object.freeze([0, 0, 6, 7.05] as const) }),
  Object.freeze({ id: "services", name: "External services", icon: "plug", frame: Object.freeze([6.4, 3.1, 2.2, 3.95] as const) }),
])

/** Default logical groups inside the public workstation frame. */
export const PUBLIC_GROUPS: readonly MapGroup[] = Object.freeze([
  Object.freeze({ id: "session", zone: "station", name: "Agent session", y: 0.42 }),
  Object.freeze({ id: "requirements", zone: "station", name: "Requirements and tests", y: 2.6 }),
  Object.freeze({ id: "batch", zone: "station", name: "Quota and batch work", y: 3.72 }),
  Object.freeze({ id: "operation", zone: "station", name: "Operation and release", y: 4.84 }),
])

/** Default public parts placed on the tools level (zero personal names, addresses, or pictures). */
export const PUBLIC_PARTS: readonly MapPart[] = Object.freeze([
  Object.freeze({ id: "user", zone: "user", scope: "outside", name: "User", icon: "person", pos: Object.freeze([7.5, 1.5] as const) }),
  Object.freeze({ id: "agents", zone: "station", scope: "outside", name: "Agent programs", icon: "terminal", group: "session", pos: Object.freeze([4, 1.95] as const) }),
  Object.freeze({ id: "ide-adapter", zone: "station", scope: "cmoniq", name: "ide-adapter", mark: "ide-adapter", icon: "plug", group: "session", pos: Object.freeze([1, 0.98] as const) }),
  Object.freeze({ id: "rizzstructions", zone: "station", scope: "cmoniq", name: "rizzstructions", mark: "rizzstructions", icon: "list", group: "session", pos: Object.freeze([0.5, 1.95] as const) }),
  Object.freeze({ id: "rattorney", zone: "station", scope: "cmoniq", name: "rattorney", mark: "rattorney", icon: "shield", group: "session", pos: Object.freeze([2, 1.95] as const) }),
  Object.freeze({ id: "squirrelevant", zone: "station", scope: "cmoniq", name: "squirrelevant", mark: "squirrelevant", icon: "split", group: "session", pos: Object.freeze([3, 0.98] as const) }),
  Object.freeze({ id: "converseal", zone: "station", scope: "cmoniq", name: "converseal", mark: "converseal", icon: "chat", group: "session", pos: Object.freeze([5.5, 0.98] as const) }),
  Object.freeze({ id: "quotapus", zone: "station", scope: "cmoniq", name: "quotapus", mark: "quotapus", icon: "clock", group: "batch", pos: Object.freeze([3, 4.24] as const) }),
  Object.freeze({ id: "reqcoon", zone: "station", scope: "cmoniq", name: "reqcoon", mark: "reqcoon", icon: "signpost", group: "requirements", pos: Object.freeze([2.5, 3.12] as const) }),
  Object.freeze({ id: "reqflect", zone: "station", scope: "cmoniq", name: "reqflect", mark: "reqflect", icon: "eye", group: "requirements", pos: Object.freeze([1, 3.12] as const) }),
  Object.freeze({ id: "reqoncile", zone: "station", scope: "cmoniq", name: "reqoncile", mark: "reqoncile", icon: "shield", group: "requirements", pos: Object.freeze([4, 3.12] as const) }),
  Object.freeze({ id: "taskybara", zone: "station", scope: "cmoniq", name: "taskybara", mark: "taskybara", icon: "play", group: "batch", pos: Object.freeze([5, 4.24] as const) }),
  Object.freeze({ id: "benchhound", zone: "station", scope: "cmoniq", name: "benchhound", mark: "benchhound", icon: "pulse", group: "requirements", pos: Object.freeze([5.5, 3.12] as const) }),
  Object.freeze({ id: "tracehound", zone: "station", scope: "cmoniq", name: "tracehound", mark: "tracehound", icon: "eye", group: "operation", pos: Object.freeze([3.5, 6.36] as const) }),
  Object.freeze({ id: "wotter", zone: "station", scope: "cmoniq", name: "wotter", mark: "wotter", icon: "package", group: "operation", pos: Object.freeze([2.5, 5.38] as const) }),
  Object.freeze({ id: "rizzler", zone: "station", scope: "cmoniq", name: "rizzler", mark: "rizzler", icon: "pen", group: "operation", pos: Object.freeze([0.5, 6.36] as const) }),
  Object.freeze({ id: "registry", zone: "station", scope: "cmoniq", name: "Tools registry", icon: "list", group: "operation", pos: Object.freeze([1, 5.38] as const) }),
  Object.freeze({ id: "logs", zone: "station", scope: "cmoniq", name: "Log archive", mark: "cmon-logging", icon: "archive", group: "operation", pos: Object.freeze([2, 6.36] as const) }),
  Object.freeze({ id: "providers", zone: "services", scope: "outside", name: "Model providers", icon: "chip", pos: Object.freeze([7.5, 4.6] as const) }),
])

/**
 * The 72 public connections between Cmoniq tools and the five neutral parts.
 * Every entry contains strictly `from`, `to`, and `type`.
 */
export const PUBLIC_INTERFACES: readonly PublicInterface[] = Object.freeze([
  Object.freeze({ from: "user", to: "agents", type: "net" }),
  Object.freeze({ from: "user", to: "wotter", type: "http" }),
  Object.freeze({ from: "agents", to: "ide-adapter", type: "hook" }),
  Object.freeze({ from: "agents", to: "rattorney", type: "mcp" }),
  Object.freeze({ from: "agents", to: "reqcoon", type: "mcp" }),
  Object.freeze({ from: "agents", to: "converseal", type: "mcp" }),
  Object.freeze({ from: "agents", to: "squirrelevant", type: "http" }),
  Object.freeze({ from: "registry", to: "ide-adapter", type: "file" }),
  Object.freeze({ from: "registry", to: "wotter", type: "file" }),
  Object.freeze({ from: "registry", to: "tracehound", type: "file" }),
  Object.freeze({ from: "wotter", to: "registry", type: "file" }),
  Object.freeze({ from: "ide-adapter", to: "rizzstructions", type: "hook" }),
  Object.freeze({ from: "ide-adapter", to: "rattorney", type: "hook" }),
  Object.freeze({ from: "ide-adapter", to: "squirrelevant", type: "hook" }),
  Object.freeze({ from: "ide-adapter", to: "logs", type: "file" }),
  Object.freeze({ from: "rattorney", to: "rizzstructions", type: "http" }),
  Object.freeze({ from: "rattorney", to: "quotapus", type: "http" }),
  Object.freeze({ from: "rattorney", to: "reqcoon", type: "cli" }),
  Object.freeze({ from: "rattorney", to: "reqflect", type: "cli" }),
  Object.freeze({ from: "rattorney", to: "logs", type: "file" }),
  Object.freeze({ from: "squirrelevant", to: "providers", type: "http" }),
  Object.freeze({ from: "squirrelevant", to: "quotapus", type: "http" }),
  Object.freeze({ from: "squirrelevant", to: "logs", type: "file" }),
  Object.freeze({ from: "rizzler", to: "rizzstructions", type: "file" }),
  Object.freeze({ from: "rizzler", to: "logs", type: "file" }),
  Object.freeze({ from: "quotapus", to: "rizzstructions", type: "http" }),
  Object.freeze({ from: "quotapus", to: "providers", type: "http" }),
  Object.freeze({ from: "quotapus", to: "agents", type: "cli" }),
  Object.freeze({ from: "quotapus", to: "logs", type: "file" }),
  Object.freeze({ from: "rizzstructions", to: "squirrelevant", type: "http" }),
  Object.freeze({ from: "reqoncile", to: "squirrelevant", type: "http" }),
  Object.freeze({ from: "reqoncile", to: "quotapus", type: "http" }),
  Object.freeze({ from: "reqflect", to: "reqcoon", type: "cli" }),
  Object.freeze({ from: "reqoncile", to: "reqcoon", type: "cli" }),
  Object.freeze({ from: "taskybara", to: "rattorney", type: "cli" }),
  Object.freeze({ from: "taskybara", to: "agents", type: "cli" }),
  Object.freeze({ from: "wotter", to: "ide-adapter", type: "file" }),
  Object.freeze({ from: "wotter", to: "rattorney", type: "cli" }),
  Object.freeze({ from: "wotter", to: "reqcoon", type: "cli" }),
  Object.freeze({ from: "wotter", to: "rizzstructions", type: "cli" }),
  Object.freeze({ from: "wotter", to: "rizzler", type: "cli" }),
  Object.freeze({ from: "reqcoon", to: "rattorney", type: "http" }),
  Object.freeze({ from: "reqcoon", to: "reqflect", type: "cli" }),
  Object.freeze({ from: "reqoncile", to: "rattorney", type: "cli" }),
  Object.freeze({ from: "taskybara", to: "reqoncile", type: "cli" }),
  Object.freeze({ from: "taskybara", to: "quotapus", type: "cli" }),
  Object.freeze({ from: "taskybara", to: "wotter", type: "cli" }),
  Object.freeze({ from: "converseal", to: "agents", type: "cli" }),
  Object.freeze({ from: "benchhound", to: "reqcoon", type: "cli" }),
  Object.freeze({ from: "benchhound", to: "providers", type: "http" }),
  Object.freeze({ from: "tracehound", to: "rattorney", type: "cli" }),
  Object.freeze({ from: "tracehound", to: "squirrelevant", type: "cli" }),
  Object.freeze({ from: "tracehound", to: "reqcoon", type: "cli" }),
  Object.freeze({ from: "tracehound", to: "quotapus", type: "cli" }),
  Object.freeze({ from: "wotter", to: "agents", type: "cli" }),
  Object.freeze({ from: "wotter", to: "rizzstructions", type: "http" }),
  Object.freeze({ from: "wotter", to: "rattorney", type: "http" }),
  Object.freeze({ from: "wotter", to: "squirrelevant", type: "http" }),
  Object.freeze({ from: "wotter", to: "quotapus", type: "http" }),
  Object.freeze({ from: "wotter", to: "reqcoon", type: "http" }),
  Object.freeze({ from: "wotter", to: "taskybara", type: "cli" }),
  Object.freeze({ from: "wotter", to: "benchhound", type: "http" }),
  Object.freeze({ from: "wotter", to: "tracehound", type: "http" }),
  Object.freeze({ from: "rizzstructions", to: "logs", type: "file" }),
  Object.freeze({ from: "converseal", to: "logs", type: "file" }),
  Object.freeze({ from: "reqcoon", to: "logs", type: "file" }),
  Object.freeze({ from: "reqflect", to: "logs", type: "file" }),
  Object.freeze({ from: "reqoncile", to: "logs", type: "file" }),
  Object.freeze({ from: "taskybara", to: "logs", type: "file" }),
  Object.freeze({ from: "tracehound", to: "logs", type: "file" }),
  Object.freeze({ from: "wotter", to: "logs", type: "file" }),
  Object.freeze({ from: "logs", to: "tracehound", type: "file" }),
])

/** Build a fresh public-only `MapDocument` containing the public parts and all 72 public connections. */
export function createPublicMap(): MapDocument {
  return {
    version: 1,
    tools: {
      size: [...PUBLIC_MAP_SIZE] as GridPoint,
      zones: PUBLIC_ZONES.map((zone) => ({ ...zone, ...(zone.frame ? { frame: [...zone.frame] as [number, number, number, number] } : {}) })),
      groups: PUBLIC_GROUPS.map((group) => ({ ...group })),
      types: { ...PUBLIC_TYPE_LABELS },
      components: PUBLIC_PARTS.map((part) => ({
        ...part,
        ...(part.pos ? { pos: [...part.pos] as GridPoint } : {}),
      })),
      interfaces: PUBLIC_INTERFACES.map((edge) => ({ from: edge.from, to: edge.to, type: edge.type })),
    },
  }
}
