import { PUBLIC_INTERFACE_TYPES, PUBLIC_INTERFACE_VIEW_IDS, PUBLIC_PART_IDS } from "./public-catalog.js"
import type { PublicInterface } from "./types.js"

/** The fields allowed on a public interface record (`settings` and `views` are optional). */
export const ALLOWED_PUBLIC_INTERFACE_FIELDS: readonly string[] = Object.freeze(["from", "to", "type", "settings", "views"])

const ALLOWED_FIELD_SET = new Set<string>(ALLOWED_PUBLIC_INTERFACE_FIELDS)
const ALLOWED_SETTING_FIELD_SET = new Set<string>(["file", "key", "env", "value", "secret"])
const ENV_NAME_PATTERN = /^[A-Z][A-Z0-9_]*$/
const LOOPBACK_IPV4 = "127.0.0.1"
const MIN_PORT = 1
const MAX_PORT = 65535

export interface PublicValidationOptions {
  /** Override allowed part IDs (defaults to `PUBLIC_PART_IDS`). */
  readonly allowedParts?: ReadonlySet<string> | readonly string[]
  /** Override allowed connection types (defaults to `PUBLIC_INTERFACE_TYPES`). */
  readonly allowedTypes?: ReadonlySet<string> | readonly string[]
  /** Override allowed public interface view IDs (defaults to `PUBLIC_INTERFACE_VIEW_IDS`). */
  readonly allowedViews?: ReadonlySet<string> | readonly string[]
  /** When `true` (default), refuse duplicate `(from, to, type)` entries. */
  readonly refuseDuplicates?: boolean
}

export interface PublicValidationError {
  readonly index: number
  readonly field: string
  readonly value: unknown
  readonly message: string
}

export interface PublicValidationResult {
  readonly ok: boolean
  readonly errors: readonly PublicValidationError[]
}

function toStringSet(input: ReadonlySet<string> | readonly string[] | undefined, fallback: readonly string[]): ReadonlySet<string> {
  if (input === undefined) return new Set<string>(fallback)
  return input instanceof Set ? input : new Set<string>(input)
}

function formatActualValue(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value)
  if (value === undefined) return "undefined"
  if (value === null) return "null"
  if (typeof value === "object") return Array.isArray(value) ? "array" : "object"
  return String(value)
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function isLoopbackHttpAddress(value: unknown): boolean {
  if (typeof value !== "string") return false
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== "http:" || url.hostname !== LOOPBACK_IPV4) return false
  if (url.username.length > 0 || url.password.length > 0 || url.search.length > 0 || url.hash.length > 0) return false
  if (url.pathname !== "/" && url.pathname !== "") return false
  const port = Number(url.port)
  return Number.isInteger(port) && port >= MIN_PORT && port <= MAX_PORT && String(port) === url.port
}

function validatePublicSetting(
  setting: unknown,
  entryIndex: number,
  settingIndex: number,
  fromValue: unknown,
  errors: PublicValidationError[],
): void {
  const path = `settings[${settingIndex}]`
  const prefix = `REFUSED entry[${entryIndex}].${path}`

  if (!isPlainRecord(setting)) {
    errors.push({
      index: entryIndex,
      field: path,
      value: setting,
      message: `${prefix}: expected a plain setting object, got ${formatActualValue(setting)}.`,
    })
    return
  }

  for (const key of Object.getOwnPropertyNames(setting)) {
    if (!ALLOWED_SETTING_FIELD_SET.has(key)) {
      errors.push({
        index: entryIndex,
        field: `${path}.${key}`,
        value: setting[key],
        message: `${prefix}: disallowed field ${JSON.stringify(key)}. Allowed setting fields: file, key, env, value, secret.`,
      })
    }
  }
  for (const sym of Object.getOwnPropertySymbols(setting)) {
    errors.push({
      index: entryIndex,
      field: `${path}.${String(sym)}`,
      value: (setting as Record<symbol, unknown>)[sym],
      message: `${prefix}: disallowed symbol field ${String(sym)}.`,
    })
  }

  const hasFile = setting.file !== undefined
  const hasKey = setting.key !== undefined
  const hasEnv = setting.env !== undefined
  if (hasEnv && (hasFile || hasKey)) {
    errors.push({
      index: entryIndex,
      field: path,
      value: setting,
      message: `${prefix}: cannot combine "env" with "file" or "key". Name either a settings file or an environment variable.`,
    })
  } else if (hasEnv) {
    if (typeof setting.env !== "string" || !ENV_NAME_PATTERN.test(setting.env)) {
      errors.push({
        index: entryIndex,
        field: `${path}.env`,
        value: setting.env,
        message: `${prefix}.env: invalid environment variable name ${formatActualValue(setting.env)}.`,
      })
    }
  } else if (hasFile || hasKey) {
    const validFile =
      typeof setting.file === "string" &&
      setting.file.length > 0 &&
      !setting.file.startsWith("/") &&
      !setting.file.split("/").includes("..")
    if (!validFile) {
      errors.push({
        index: entryIndex,
        field: `${path}.file`,
        value: setting.file,
        message: `${prefix}.file: expected a relative settings file path, got ${formatActualValue(setting.file)}.`,
      })
    } else if (typeof fromValue === "string" && !(setting.file as string).startsWith(`${fromValue}/`)) {
      errors.push({
        index: entryIndex,
        field: `${path}.file`,
        value: setting.file,
        message: `${prefix}.file: settings file ${JSON.stringify(setting.file)} does not belong to tool ${JSON.stringify(fromValue)} (must start with "${fromValue}/").`,
      })
    }
    const validKey =
      Array.isArray(setting.key) &&
      setting.key.length > 0 &&
      setting.key.every((segment) => typeof segment === "string" && segment.length > 0)
    if (!validKey) {
      errors.push({
        index: entryIndex,
        field: `${path}.key`,
        value: setting.key,
        message: `${prefix}.key: expected a non-empty array of non-empty key segments, got ${formatActualValue(setting.key)}.`,
      })
    }
  } else {
    errors.push({
      index: entryIndex,
      field: path,
      value: setting,
      message: `${prefix}: must name either { file, key } or { env }.`,
    })
  }

  const hasValue = setting.value !== undefined
  const hasSecret = setting.secret !== undefined
  if (hasSecret) {
    if (setting.secret !== true) {
      errors.push({
        index: entryIndex,
        field: `${path}.secret`,
        value: setting.secret,
        message: `${prefix}["secret"] expected true, got ${formatActualValue(setting.secret)}.`,
      })
    }
    if (hasValue) {
      errors.push({
        index: entryIndex,
        field: `${path}.value`,
        value: setting.value,
        message: `${prefix}: secret setting must not carry a value.`,
      })
    }
  } else if (!hasValue || !isLoopbackHttpAddress(setting.value)) {
    errors.push({
      index: entryIndex,
      field: `${path}.value`,
      value: setting.value,
      message: `${prefix}.value: expected an http://127.0.0.1:<port> address, got ${formatActualValue(setting.value)}.`,
    })
  }
}

/**
 * Validate one public interface entry strictly against the fixed allowlists.
 *
 * Refuses any entry that:
 * - is not a plain object,
 * - carries any own property outside `{ from, to, type, settings }` (including `__proto__` or symbol keys),
 * - has a `from` value outside the allowed part IDs,
 * - has a `to` value outside the allowed part IDs,
 * - has a `type` value outside the allowed seven types, or
 * - carries invalid recommended `settings`.
 */
export function validatePublicInterface(
  entry: unknown,
  index = 0,
  options: PublicValidationOptions = {},
): readonly PublicValidationError[] {
  const allowedParts = toStringSet(options.allowedParts, PUBLIC_PART_IDS)
  const allowedTypes = toStringSet(options.allowedTypes, PUBLIC_INTERFACE_TYPES)
  const allowedViews = toStringSet(options.allowedViews, PUBLIC_INTERFACE_VIEW_IDS)
  const errors: PublicValidationError[] = []

  if (!isPlainRecord(entry)) {
    errors.push({
      index,
      field: "<entry>",
      value: entry,
      message: `REFUSED entry[${index}]: expected plain object { from, to, type }, got ${formatActualValue(entry)}. Provide an object with only from, to, type, and optional settings.`,
    })
    return errors
  }

  const ownKeys = Object.getOwnPropertyNames(entry)
  const ownSymbols = Object.getOwnPropertySymbols(entry)
  for (const key of ownKeys) {
    if (!ALLOWED_FIELD_SET.has(key)) {
      errors.push({
        index,
        field: key,
        value: entry[key],
        message: `REFUSED entry[${index}]: disallowed field ${JSON.stringify(key)} (value: ${formatActualValue(entry[key])}). Public interfaces allow only: ${ALLOWED_PUBLIC_INTERFACE_FIELDS.join(", ")}.`,
      })
    }
  }
  for (const sym of ownSymbols) {
    errors.push({
      index,
      field: String(sym),
      value: (entry as Record<symbol, unknown>)[sym],
      message: `REFUSED entry[${index}]: disallowed symbol field ${String(sym)}. Public interfaces allow only: ${ALLOWED_PUBLIC_INTERFACE_FIELDS.join(", ")}.`,
    })
  }

  const fromValue = entry.from
  if (typeof fromValue !== "string" || !allowedParts.has(fromValue)) {
    errors.push({
      index,
      field: "from",
      value: fromValue,
      message: `REFUSED entry[${index}].from: unknown part ${formatActualValue(fromValue)}. Use one of the allowed public part IDs.`,
    })
  }

  const toValue = entry.to
  if (typeof toValue !== "string" || !allowedParts.has(toValue)) {
    errors.push({
      index,
      field: "to",
      value: toValue,
      message: `REFUSED entry[${index}].to: unknown part ${formatActualValue(toValue)}. Use one of the allowed public part IDs.`,
    })
  }

  const typeValue = entry.type
  if (typeof typeValue !== "string" || !allowedTypes.has(typeValue)) {
    errors.push({
      index,
      field: "type",
      value: typeValue,
      message: `REFUSED entry[${index}].type: unknown type ${formatActualValue(typeValue)}. Allowed types: ${[...allowedTypes].join(", ")}.`,
    })
  }

  if (entry.settings !== undefined) {
    if (!Array.isArray(entry.settings) || entry.settings.length === 0) {
      errors.push({
        index,
        field: "settings",
        value: entry.settings,
        message: `REFUSED entry[${index}].settings: expected a non-empty array of settings, got ${formatActualValue(entry.settings)}.`,
      })
    } else {
      entry.settings.forEach((setting, settingIndex) =>
        validatePublicSetting(setting, index, settingIndex, fromValue, errors),
      )
    }
  }

  if (entry.views !== undefined) {
    if (!Array.isArray(entry.views) || entry.views.length === 0) {
      errors.push({
        index,
        field: "views",
        value: entry.views,
        message: `REFUSED entry[${index}].views: expected a non-empty array of public view IDs, got ${formatActualValue(entry.views)}.`,
      })
    } else {
      const seenViews = new Set<string>()
      entry.views.forEach((viewId, viewIndex) => {
        if (typeof viewId !== "string" || !allowedViews.has(viewId)) {
          errors.push({
            index,
            field: `views[${viewIndex}]`,
            value: viewId,
            message: `REFUSED entry[${index}].views[${viewIndex}]: unknown public view ${formatActualValue(viewId)}. Allowed views: ${[...allowedViews].join(", ")}.`,
          })
          return
        }
        if (seenViews.has(viewId)) {
          errors.push({
            index,
            field: `views[${viewIndex}]`,
            value: viewId,
            message: `REFUSED entry[${index}].views[${viewIndex}]: duplicate view ${JSON.stringify(viewId)}.`,
          })
        } else {
          seenViews.add(viewId)
        }
      })
    }
  }

  return errors
}

/**
 * Strictly validate an entire public interface list.
 * Fails closed on any unknown `from`, unknown `to`, unknown `type`, extra field, or duplicate tuple.
 */
export function validatePublicInterfaces(
  entries: unknown,
  options: PublicValidationOptions = {},
): PublicValidationResult {
  if (!Array.isArray(entries)) {
    return {
      ok: false,
      errors: [
        {
          index: -1,
          field: "<list>",
          value: entries,
          message: `REFUSED public interface list: expected an array, got ${formatActualValue(entries)}. Pass an array of { from, to, type } entries.`,
        },
      ],
    }
  }

  const errors: PublicValidationError[] = []
  const seen = new Set<string>()
  const refuseDuplicates = options.refuseDuplicates ?? true

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]
    const entryErrors = validatePublicInterface(entry, index, options)
    if (entryErrors.length > 0) {
      errors.push(...entryErrors)
      continue
    }
    if (refuseDuplicates) {
      const valid = entry as PublicInterface
      const key = `${valid.from}\0${valid.to}\0${valid.type}`
      if (seen.has(key)) {
        errors.push({
          index,
          field: "<entry>",
          value: valid,
          message: `REFUSED entry[${index}]: duplicate interface ${valid.from} -> ${valid.to} (${valid.type}). Remove the duplicate entry.`,
        })
      } else {
        seen.add(key)
      }
    }
  }

  return { ok: errors.length === 0, errors }
}

/** Assert that `entries` is a valid public interface list, throwing with every refusal message if not. */
export function assertValidPublicInterfaces(
  entries: unknown,
  options: PublicValidationOptions = {},
): asserts entries is readonly PublicInterface[] {
  const result = validatePublicInterfaces(entries, options)
  if (!result.ok) {
    throw new Error(result.errors.map((err) => err.message).join("\n"))
  }
}
