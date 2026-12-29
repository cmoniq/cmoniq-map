import { PUBLIC_INTERFACE_TYPES, PUBLIC_PART_IDS } from "./public-catalog.js"
import type { PublicInterface } from "./types.js"

/** The exact three fields allowed on a public interface record. */
export const ALLOWED_PUBLIC_INTERFACE_FIELDS: readonly string[] = Object.freeze(["from", "to", "type"])

const ALLOWED_FIELD_SET = new Set<string>(ALLOWED_PUBLIC_INTERFACE_FIELDS)

export interface PublicValidationOptions {
  /** Override allowed part IDs (defaults to `PUBLIC_PART_IDS`). */
  readonly allowedParts?: ReadonlySet<string> | readonly string[]
  /** Override allowed connection types (defaults to `PUBLIC_INTERFACE_TYPES`). */
  readonly allowedTypes?: ReadonlySet<string> | readonly string[]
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

/**
 * Validate one public interface entry strictly against the fixed allowlists.
 *
 * Refuses any entry that:
 * - is not a plain object,
 * - carries any own property outside `{ from, to, type }` (including `__proto__` or symbol keys),
 * - has a `from` value outside the allowed part IDs,
 * - has a `to` value outside the allowed part IDs, or
 * - has a `type` value outside the allowed seven types.
 */
export function validatePublicInterface(
  entry: unknown,
  index = 0,
  options: PublicValidationOptions = {},
): readonly PublicValidationError[] {
  const allowedParts = toStringSet(options.allowedParts, PUBLIC_PART_IDS)
  const allowedTypes = toStringSet(options.allowedTypes, PUBLIC_INTERFACE_TYPES)
  const errors: PublicValidationError[] = []

  if (!isPlainRecord(entry)) {
    errors.push({
      index,
      field: "<entry>",
      value: entry,
      message: `REFUSED entry[${index}]: expected plain object { from, to, type }, got ${formatActualValue(entry)}. Provide an object with only from, to, and type.`,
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
