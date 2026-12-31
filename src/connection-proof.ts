import { isSameValue, withoutCredentials } from "./connection-addresses.js"
import type { ConnectionData, MapConnection, MapSetting, MapSettingValue } from "./types.js"

/** Whether a proof holds. An `unreadable` proof does not hold, but nobody can say that it is false. */
export type ProofJudgement =
  | { readonly state: "holds" }
  | { readonly state: "fails"; readonly reason: string }
  | { readonly state: "unreadable"; readonly reason: string; readonly wayOut: string }

/** What a proof is compared with. */
export interface ProofContext {
  readonly data: ConnectionData
  readonly roots: Readonly<Record<string, string>>
}

type SettingState =
  | { readonly state: "set"; readonly value: unknown }
  | { readonly state: "unset" }
  | { readonly state: "unreadable" }

const HOLDS: ProofJudgement = { state: "holds" }

export function hasProof(connection: MapConnection): boolean {
  return connection.proof !== undefined || connection.settings !== undefined
}

/** The files in `src`. A `src` that is a text is a note for readers and names no file to check. */
export function listSources(connection: MapConnection): readonly string[] {
  return Array.isArray(connection.src) ? connection.src : []
}

/** Split `<root>:<path>`, or return `null` when one of both is missing. */
export function splitSource(source: string): { readonly root: string; readonly path: string } | null {
  const colon = source.indexOf(":")
  if (colon <= 0 || colon === source.length - 1) return null
  return { root: source.slice(0, colon), path: source.slice(colon + 1) }
}

/** A name for a setting that a user can find: the variable, or the file with the key. */
export function nameSetting(setting: MapSetting): string {
  return setting.env ?? `${setting.file} (${setting.key.join(" > ")})`
}

/** Whether two entries name the same place, whatever their values are. */
export function isSameSetting(first: MapSetting, second: MapSetting): boolean {
  return JSON.stringify([first.env, first.file, first.key]) === JSON.stringify([second.env, second.file, second.key])
}

/** Judge the proof of a connection: its text, or every entry in its settings. `null` means that it has none. */
export function judgeProof(connection: MapConnection, context: ProofContext): ProofJudgement | null {
  const sources = listSources(connection)
  if (connection.proof !== undefined) return judgeTexts([connection.proof], sources, context)
  if (connection.settings === undefined) return null
  const judgements = connection.settings.map((setting) => judgeSetting(setting, sources, context))
  return (
    judgements.find((judgement) => judgement.state === "fails") ??
    judgements.find((judgement) => judgement.state === "unreadable") ??
    HOLDS
  )
}

/** The value that is set on this machine, or `null` when there is none that can be shown. */
export function readActualValue(setting: MapSetting, data: ConnectionData): MapSettingValue | null {
  const actual = readSetting(setting, data)
  return actual.state === "set" ? showValue(actual.value) : null
}

function showValue(value: unknown): MapSettingValue {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return withoutCredentials(value)
  }
  return "a list or an object"
}

/** One file has to contain every text. A file that cannot be read only matters when no other file does. */
function judgeTexts(texts: readonly string[], sources: readonly string[], context: ProofContext): ProofJudgement {
  let unreadable: ProofJudgement | null = null
  for (const source of sources) {
    const { root, path } = splitSource(source) ?? { root: "", path: source }
    const file = context.data.readFile(path, context.roots[root])
    if (file.state === "read" && texts.every((text) => file.text.includes(text))) return HOLDS
    if (file.state === "folder-missing") {
      unreadable ??= {
        state: "unreadable",
        reason: `the folder of the root "${root}" is not on this machine`,
        wayOut: `correct "${root}" in "roots" of the personal extension, or check on the machine that has the folder`,
      }
    } else if (file.state === "unreadable") {
      unreadable ??= unreadableFile(source)
    }
  }
  if (unreadable !== null) return unreadable
  const wanted = texts.map((text) => `"${String(withoutCredentials(text))}"`).join(" and ")
  const files = sources.length > 0 ? `no file in "src" contains ${wanted}` : `"src" is no list of files for ${wanted}`
  return { state: "fails", reason: files }
}

function judgeSetting(setting: MapSetting, sources: readonly string[], context: ProofContext): ProofJudgement {
  if (setting.env !== undefined && sources.length > 0) {
    const texts = setting.value === undefined ? [setting.env] : [setting.env, String(setting.value)]
    return judgeTexts(texts, sources, context)
  }

  const actual = readSetting(setting, context.data)
  if (actual.state === "unreadable") return unreadableFile(setting.file ?? nameSetting(setting))
  if (actual.state === "unset") {
    if (setting.env === undefined) return { state: "fails", reason: `${nameSetting(setting)} is not set` }
    return {
      state: "unreadable",
      reason: `the environment variable ${setting.env} is not set here`,
      wayOut: `name the file that sets ${setting.env} in "src" of the connection in the personal extension`,
    }
  }
  // Only a secret has no value; it holds as soon as it is set.
  if (setting.value === undefined) return HOLDS
  // An environment variable is always a text, so a number in the map is compared as a text.
  const expected = setting.env === undefined ? setting.value : String(setting.value)
  if (isSameValue(actual.value, expected)) return HOLDS
  const shown = `${String(showValue(actual.value))}, not ${String(withoutCredentials(setting.value))}`
  return { state: "fails", reason: `${nameSetting(setting)} is ${shown}` }
}

function unreadableFile(file: string): ProofJudgement {
  return { state: "unreadable", reason: `the file ${file} cannot be read`, wayOut: "make the file readable and valid" }
}

function readSetting(setting: MapSetting, data: ConnectionData): SettingState {
  if (setting.env !== undefined) {
    const value = data.env[setting.env]
    return value === undefined ? { state: "unset" } : { state: "set", value }
  }
  const file = data.readFile(setting.file)
  if (file.state === "missing") return { state: "unset" }
  if (file.state !== "read") return { state: "unreadable" }
  let value: unknown
  try {
    value = JSON.parse(file.text)
  } catch {
    return { state: "unreadable" }
  }
  for (const field of setting.key) {
    if (typeof value !== "object" || value === null || !Object.hasOwn(value, field)) return { state: "unset" }
    value = (value as Record<string, unknown>)[field]
  }
  return value === null ? { state: "unset" } : { state: "set", value }
}
