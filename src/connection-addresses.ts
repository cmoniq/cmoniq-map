import type { MapSettingValue } from "./types.js"

const LOOPBACK_V4 = /^127(?:\.\d{1,3}){3}$/
const LOOPBACK_V6 = "::1"

/** Scheme, host and port of an address. `port` is empty for the standard port of the scheme. */
export interface ConnectionAddress {
  readonly scheme: string
  readonly host: string
  readonly port: string
}

/** Read the address in a value, or return `null` when the value has no scheme or no host. */
export function parseAddress(value: unknown): ConnectionAddress | null {
  const url = parseUrl(value)
  if (url === null) return null
  return {
    scheme: url.protocol.slice(0, -1),
    host: url.hostname.toLowerCase().replace(/^\[|\]$/g, ""),
    port: url.port,
  }
}

function parseUrl(value: unknown): URL | null {
  if (typeof value !== "string") return null
  try {
    const url = new URL(value.trim())
    return url.hostname.length > 0 ? url : null
  } catch {
    return null
  }
}

function isLoopbackHost(host: string): boolean {
  return host === "localhost" || host.endsWith(".localhost") || LOOPBACK_V4.test(host) || host === LOOPBACK_V6
}

/** Whether the address leads to this machine. */
export function isMachineAddress(address: ConnectionAddress, machineAddresses: readonly string[]): boolean {
  return isLoopbackHost(address.host) || machineAddresses.includes(address.host)
}

/** Whether two values are equal or have the same address. All names of the loopback count as one host. */
export function isSameValue(first: unknown, second: unknown): boolean {
  if (first === second) return true
  const a = parseAddress(first)
  const b = parseAddress(second)
  if (a === null || b === null) return false
  const sameHost = a.host === b.host || (isLoopbackHost(a.host) && isLoopbackHost(b.host))
  return sameHost && a.scheme === b.scheme && a.port === b.port
}

/** Write an address as scheme, host and port. */
export function formatAddress({ scheme, host, port }: ConnectionAddress): string {
  const shownHost = host.includes(":") ? `[${host}]` : host
  return `${scheme}://${shownHost}${port.length > 0 ? `:${port}` : ""}`
}

/** Take the user name, the password and the query out of an address: they can hold a secret. */
export function withoutCredentials(value: MapSettingValue): MapSettingValue {
  const url = parseUrl(value)
  if (url === null || [url.username, url.password, url.search, url.hash].every((part) => part.length === 0)) return value
  url.username = ""
  url.password = ""
  url.search = ""
  url.hash = ""
  return url.href
}
