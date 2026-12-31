import { RECOMMENDED_SETTINGS } from "./public-recommendations.js"
import { freezePublicViews, PUBLIC_INTERFACE_VIEW_IDS, PUBLIC_VIEW_IDS, PUBLIC_VIEWS } from "./public-views.js"
import type {
  CmoniqToolId,
  GridPoint,
  MapDocument,
  MapGroup,
  MapPart,
  MapSetting,
  MapZone,
  NeutralPartId,
  PublicInterface,
  PublicInterfaceType,
  PublicPartId,
  TopologyLinkType,
} from "./types.js"

export { PUBLIC_INTERFACE_VIEW_IDS, PUBLIC_VIEW_IDS, PUBLIC_VIEWS }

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
 * The public connections between Cmoniq tools and the five neutral parts.
 * Every entry contains strictly `from`, `to`, `type`, optional recommended `settings`, and optional public `views`.
 */
export const PUBLIC_INTERFACES: readonly PublicInterface[] = Object.freeze([
  Object.freeze({ from: "user", to: "agents", type: "net", views: freezePublicViews("turn") }),
  Object.freeze({ from: "user", to: "wotter", type: "http", views: freezePublicViews("checks") }),
  Object.freeze({ from: "agents", to: "ide-adapter", type: "hook", views: freezePublicViews("turn") }),
  Object.freeze({ from: "agents", to: "rattorney", type: "mcp", views: freezePublicViews("turn") }),
  Object.freeze({ from: "agents", to: "reqcoon", type: "mcp", views: freezePublicViews("turn", "requirements") }),
  Object.freeze({ from: "agents", to: "converseal", type: "mcp", views: freezePublicViews("turn") }),
  Object.freeze({ from: "agents", to: "squirrelevant", type: "http", views: freezePublicViews("turn", "batch") }),
  Object.freeze({ from: "agents", to: "rizzstructions", type: "mcp", views: freezePublicViews("turn") }),
  Object.freeze({ from: "agents", to: "wotter", type: "mcp", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "ide-adapter", type: "file", views: freezePublicViews("turn", "ops") }),
  Object.freeze({ from: "registry", to: "wotter", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "tracehound", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "registry", to: "converseal", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "quotapus", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "rattorney", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "reqcoon", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "reqflect", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "reqoncile", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "rizzler", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "rizzstructions", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "squirrelevant", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "registry", to: "taskybara", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "wotter", to: "registry", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "ide-adapter", to: "rizzstructions", type: "hook", views: freezePublicViews("turn") }),
  Object.freeze({ from: "ide-adapter", to: "rattorney", type: "hook", views: freezePublicViews("turn") }),
  Object.freeze({ from: "ide-adapter", to: "reqcoon", type: "hook", views: freezePublicViews("turn", "requirements") }),
  Object.freeze({ from: "ide-adapter", to: "squirrelevant", type: "hook", views: freezePublicViews("turn") }),
  Object.freeze({ from: "ide-adapter", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "ide-adapter", to: "agents", type: "cli", views: freezePublicViews("ops") }),
  Object.freeze({ from: "ide-adapter", to: "quotapus", type: "cli", views: freezePublicViews("batch", "ops") }),
  Object.freeze({ from: "rattorney", to: "rizzstructions", type: "http", views: freezePublicViews("turn") }),
  Object.freeze({ from: "rattorney", to: "quotapus", type: "http", views: freezePublicViews("batch") }),
  Object.freeze({ from: "rattorney", to: "reqcoon", type: "cli", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "rattorney", to: "reqflect", type: "cli", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "rattorney", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "rattorney", to: "agents", type: "cli", views: freezePublicViews("turn") }),
  Object.freeze({ from: "squirrelevant", to: "providers", type: "http", views: freezePublicViews("turn", "batch") }),
  Object.freeze({ from: "squirrelevant", to: "quotapus", type: "http", settings: RECOMMENDED_SETTINGS["squirrelevant->quotapus"], views: freezePublicViews("batch") }),
  Object.freeze({ from: "squirrelevant", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "rizzler", to: "rizzstructions", type: "file", views: freezePublicViews("turn", "ops") }),
  Object.freeze({ from: "rizzler", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "quotapus", to: "rizzstructions", type: "http", views: freezePublicViews("turn", "batch") }),
  Object.freeze({ from: "quotapus", to: "providers", type: "http", views: freezePublicViews("batch") }),
  Object.freeze({ from: "quotapus", to: "agents", type: "cli", views: freezePublicViews("batch") }),
  Object.freeze({ from: "quotapus", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "quotapus", to: "rattorney", type: "cli", views: freezePublicViews("batch") }),
  Object.freeze({ from: "rizzstructions", to: "squirrelevant", type: "http", settings: RECOMMENDED_SETTINGS["rizzstructions->squirrelevant"], views: freezePublicViews("turn", "batch") }),
  Object.freeze({ from: "reqoncile", to: "squirrelevant", type: "http", settings: RECOMMENDED_SETTINGS["reqoncile->squirrelevant"], views: freezePublicViews("requirements", "batch") }),
  Object.freeze({ from: "reqoncile", to: "quotapus", type: "http", settings: RECOMMENDED_SETTINGS["reqoncile->quotapus"], views: freezePublicViews("requirements", "batch") }),
  Object.freeze({ from: "reqflect", to: "reqcoon", type: "cli", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "reqoncile", to: "reqcoon", type: "cli", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "taskybara", to: "rattorney", type: "cli", views: freezePublicViews("batch") }),
  Object.freeze({ from: "taskybara", to: "agents", type: "cli", views: freezePublicViews("batch") }),
  Object.freeze({ from: "wotter", to: "ide-adapter", type: "file", views: freezePublicViews("ops") }),
  Object.freeze({ from: "wotter", to: "rattorney", type: "cli", views: freezePublicViews("ops") }),
  Object.freeze({ from: "wotter", to: "reqcoon", type: "cli", views: freezePublicViews("requirements", "ops") }),
  Object.freeze({ from: "wotter", to: "rizzstructions", type: "cli", views: freezePublicViews("ops") }),
  Object.freeze({ from: "wotter", to: "rizzler", type: "cli", views: freezePublicViews("ops") }),
  Object.freeze({ from: "reqcoon", to: "rattorney", type: "http", settings: RECOMMENDED_SETTINGS["reqcoon->rattorney"], views: freezePublicViews("requirements") }),
  Object.freeze({ from: "reqcoon", to: "rizzstructions", type: "http", views: freezePublicViews("turn", "requirements") }),
  Object.freeze({ from: "reqcoon", to: "reqflect", type: "cli", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "reqoncile", to: "rattorney", type: "cli", views: freezePublicViews("requirements", "batch") }),
  Object.freeze({ from: "taskybara", to: "reqoncile", type: "cli", views: freezePublicViews("requirements", "batch") }),
  Object.freeze({ from: "taskybara", to: "quotapus", type: "cli", views: freezePublicViews("batch") }),
  Object.freeze({ from: "taskybara", to: "wotter", type: "cli", views: freezePublicViews("batch", "ops") }),
  Object.freeze({ from: "converseal", to: "agents", type: "cli", views: freezePublicViews("turn") }),
  Object.freeze({ from: "benchhound", to: "providers", type: "http", views: freezePublicViews("requirements", "batch") }),
  Object.freeze({ from: "benchhound", to: "agents", type: "cli", views: freezePublicViews("requirements", "batch") }),
  Object.freeze({ from: "tracehound", to: "rattorney", type: "cli", views: freezePublicViews("logs") }),
  Object.freeze({ from: "tracehound", to: "squirrelevant", type: "cli", views: freezePublicViews("logs") }),
  Object.freeze({ from: "tracehound", to: "reqcoon", type: "cli", views: freezePublicViews("logs") }),
  Object.freeze({ from: "tracehound", to: "quotapus", type: "cli", views: freezePublicViews("logs") }),
  Object.freeze({ from: "wotter", to: "agents", type: "cli", views: freezePublicViews("checks") }),
  Object.freeze({ from: "wotter", to: "rizzstructions", type: "http", views: freezePublicViews("checks", "ops", "turn") }),
  Object.freeze({ from: "wotter", to: "rattorney", type: "http", views: freezePublicViews("checks") }),
  Object.freeze({ from: "wotter", to: "squirrelevant", type: "http", views: freezePublicViews("checks") }),
  Object.freeze({ from: "wotter", to: "quotapus", type: "http", views: freezePublicViews("checks") }),
  Object.freeze({ from: "wotter", to: "reqcoon", type: "http", views: freezePublicViews("checks") }),
  Object.freeze({ from: "wotter", to: "benchhound", type: "http", views: freezePublicViews("checks") }),
  Object.freeze({ from: "wotter", to: "tracehound", type: "http", views: freezePublicViews("checks") }),
  Object.freeze({ from: "rizzstructions", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "rizzstructions", to: "quotapus", type: "http", views: freezePublicViews("turn", "batch") }),
  Object.freeze({ from: "rizzstructions", to: "reqcoon", type: "file", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "rizzstructions", to: "reqoncile", type: "file", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "converseal", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "reqcoon", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "reqcoon", to: "reqoncile", type: "cli", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "reqflect", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "reqflect", to: "reqcoon", type: "http", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "reqoncile", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "reqoncile", to: "reqcoon", type: "http", views: freezePublicViews("requirements") }),
  Object.freeze({ from: "reqoncile", to: "rizzler", type: "cli", views: freezePublicViews("requirements", "ops") }),
  Object.freeze({ from: "taskybara", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "taskybara", to: "rattorney", type: "http", views: freezePublicViews("batch") }),
  Object.freeze({ from: "tracehound", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "wotter", to: "logs", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "wotter", to: "tracehound", type: "cli", views: freezePublicViews("ops") }),
  Object.freeze({ from: "wotter", to: "squirrelevant", type: "cli", views: freezePublicViews("ops") }),
  Object.freeze({ from: "wotter", to: "reqflect", type: "cli", views: freezePublicViews("ops") }),
  Object.freeze({ from: "wotter", to: "quotapus", type: "cli", views: freezePublicViews("ops") }),
  Object.freeze({ from: "wotter", to: "converseal", type: "cli", views: freezePublicViews("ops") }),
  Object.freeze({ from: "logs", to: "tracehound", type: "file", views: freezePublicViews("logs") }),
  Object.freeze({ from: "reqcoon", to: "wotter", type: "http", views: freezePublicViews("checks", "ops") }),
  Object.freeze({ from: "reqcoon", to: "tracehound", type: "http", views: freezePublicViews("logs", "ops") }),
  Object.freeze({ from: "reqcoon", to: "tracehound", type: "cli", views: freezePublicViews("logs", "ops") }),
  Object.freeze({ from: "tracehound", to: "wotter", type: "http", views: freezePublicViews("checks", "logs") }),
  Object.freeze({ from: "tracehound", to: "reqcoon", type: "http", views: freezePublicViews("requirements", "logs") }),
])

/**
 * The shared libraries with the Cmoniq tools that need them at runtime. The check of the map
 * compares this list with the `package.json` of every tool.
 */
export const PUBLIC_LIBRARIES: readonly { readonly id: CmoniqToolId; readonly usedBy: readonly CmoniqToolId[] }[] = [
  {
    id: "cmon-logging",
    usedBy: [
      "benchhound",
      "converseal",
      "ide-adapter",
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
    ],
  },
  {
    id: "cmoniq-config",
    usedBy: [
      "benchhound",
      "cmon-logging",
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
    ],
  },
  {
    id: "cmoniq-map",
    usedBy: [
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
    ],
  },
  {
    id: "ide-adapter",
    usedBy: [
      "converseal",
      "rattorney",
      "reqcoon",
      "rizzler",
      "rizzstructions",
      "squirrelevant",
      "tracehound",
      "wotter",
    ],
  },
  { id: "lockodile", usedBy: ["quotapus", "rattorney"] },
  { id: "redactor", usedBy: ["benchhound", "tracehound"] },
  { id: "reqcoon", usedBy: ["benchhound"] },
  {
    id: "rizzler",
    usedBy: [
      "quotapus",
      "rattorney",
      "reqcoon",
      "reqflect",
      "reqoncile",
      "rizzstructions",
      "squirrelevant",
      "taskybara",
      "tracehound",
      "wotter",
    ],
  },
]

function cloneSetting(setting: MapSetting): MapSetting {
  if (setting.env !== undefined) {
    return setting.value !== undefined
      ? { env: setting.env, value: setting.value }
      : { env: setting.env, "secret": true }
  }
  return setting.value !== undefined
    ? { file: setting.file, key: [...setting.key], value: setting.value }
    : { file: setting.file, key: [...setting.key], "secret": true }
}

/** Build a fresh public-only `MapDocument` containing the public parts, public views, and all public connections. */
export function createPublicMap(): MapDocument {
  return {
    version: 1,
    tools: {
      size: [...PUBLIC_MAP_SIZE] as GridPoint,
      zones: PUBLIC_ZONES.map((zone) => ({ ...zone, ...(zone.frame ? { frame: [...zone.frame] as [number, number, number, number] } : {}) })),
      groups: PUBLIC_GROUPS.map((group) => ({ ...group })),
      types: { ...PUBLIC_TYPE_LABELS },
      views: PUBLIC_VIEWS.map((view) => ({ ...view, ...(view.without ? { without: [...view.without] } : {}) })),
      components: PUBLIC_PARTS.map((part) => ({
        ...part,
        ...(part.pos ? { pos: [...part.pos] as GridPoint } : {}),
      })),
      interfaces: PUBLIC_INTERFACES.map((edge) => ({
        from: edge.from,
        to: edge.to,
        type: edge.type,
        ...(edge.settings !== undefined ? { settings: edge.settings.map(cloneSetting) } : {}),
        ...(edge.views !== undefined ? { views: [...edge.views] } : {}),
      })),
      libraries: Object.fromEntries(PUBLIC_LIBRARIES.map(({ id, usedBy }) => [id, { usedBy: [...usedBy] }])),
    },
  }
}
