import type { ConnectionData, ConnectionFile, MapConnection, MapDocument, MapOverlay, MapSetting } from "../src/index.js"

/** The addresses that the recommended connections of `createBaseMap` name. */
export const B_ADDRESS = "http://127.0.0.1:8001"
export const A_ADDRESS = "http://127.0.0.1:8002"
export const E_ADDRESS = "http://127.0.0.1:8003"

export function fileSetting(file: string, key: string, value: string): MapSetting {
  return { file, key: [key], value }
}

/**
 * A base map with the tools `a` to `f`, the shared library `lib` of `a` and `f`, and one neutral part.
 *
 * `a` calls `b`. `c` calls `a` or `b` with the same setting. `d` calls `e` with an address and a
 * secret. `f` calls `a` with an address. `e` calls `f` without a setting.
 */
export function createBaseMap(): MapDocument {
  const tools = ["a", "b", "c", "d", "e", "f"]
  return {
    tools: {
      zones: [{ id: "tools", name: "Tools" }],
      types: { http: "HTTP", cli: "Command", file: "File" },
      components: [
        ...tools.map((id, index) => ({ id, name: id, scope: "cmoniq" as const, zone: "tools", pos: [index, 0] as const })),
        { id: "agents", name: "Agents", scope: "outside", zone: "tools", pos: [0, 1] },
      ],
      interfaces: [
        { from: "a", to: "b", type: "http", settings: [fileSetting("a/config.json", "next", B_ADDRESS)] },
        { from: "c", to: "a", type: "http", settings: [fileSetting("c/config.json", "endpoint", A_ADDRESS)] },
        { from: "c", to: "b", type: "http", settings: [fileSetting("c/config.json", "endpoint", B_ADDRESS)] },
        { from: "f", to: "a", type: "http", settings: [{ env: "A_ENDPOINT", value: A_ADDRESS }] },
        {
          from: "d",
          to: "e",
          type: "http",
          settings: [{ env: "D_E_URL", value: E_ADDRESS }, { env: "D_E_TOKEN", "secret": true }],
        },
        { from: "e", to: "f", type: "cli" },
        { from: "a", to: "agents", type: "cli" },
      ],
      libraries: { lib: { usedBy: ["a", "f"] } },
    },
  }
}

export interface MachineOptions {
  readonly installed: readonly string[]
  readonly extension?: MapOverlay
  readonly env?: Readonly<Record<string, string>>
  /** The text of a file by its path, or `<folder>/<path>`. `null` is a file that cannot be read. */
  readonly files?: Readonly<Record<string, string | null>>
  readonly missingFolders?: readonly string[]
  readonly machineAddresses?: readonly string[]
}

/** The connection data of a machine that only exists in the test. */
export function createMachine(options: MachineOptions): ConnectionData {
  const { installed, extension, env = {}, files = {}, missingFolders = [], machineAddresses = [] } = options
  return {
    installedTools: installed,
    machineAddresses,
    env,
    extension: extension
      ? { state: "loaded", map: extension as Readonly<Record<string, unknown>> }
      : { state: "absent", map: null },
    readFile: (path, folder): ConnectionFile => {
      if (folder !== undefined && missingFolders.includes(folder)) return { state: "folder-missing" }
      const text = files[folder === undefined ? path : `${folder}/${path}`]
      if (text === undefined) return { state: "missing" }
      return text === null ? { state: "unreadable" } : { state: "read", text }
    },
  }
}

/** A personal extension with one connection, and the part `own` and the root `shop` for it. */
export function extendWith(connection: MapConnection, overlay: MapOverlay = {}): MapOverlay {
  return {
    roots: { shop: "/shop", board: "/board" },
    ...overlay,
    tools: { components: [{ id: "own" }], ...overlay.tools, interfaces: [connection] },
  }
}
