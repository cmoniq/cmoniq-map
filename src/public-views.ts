import type { MapView, PublicInterfaceViewId, PublicViewId } from "./types.js"

/** Fixed allowlist of public tools-level view identifiers (`"all"` is the default Overview). */
export const PUBLIC_VIEW_IDS: readonly PublicViewId[] = Object.freeze([
  "all",
  "turn",
  "requirements",
  "batch",
  "ops",
  "checks",
  "logs",
])

/** Public view identifiers permitted on individual `PUBLIC_INTERFACES` entries (excludes `"all"`). */
export const PUBLIC_INTERFACE_VIEW_IDS: readonly PublicInterfaceViewId[] = Object.freeze([
  "turn",
  "requirements",
  "batch",
  "ops",
  "checks",
  "logs",
])

/** Default portable views for the public-only tools map (merged additively with private overlay views). */
export const PUBLIC_VIEWS: readonly MapView[] = Object.freeze([
  Object.freeze({
    id: "all",
    name: "Overview",
    note: "All connections except health checks and log writing, which have their own views.",
    without: Object.freeze(["checks", "logs"]),
  }),
  Object.freeze({
    id: "turn",
    name: "Agent turn",
    note: "What happens around one message of an agent session.",
  }),
  Object.freeze({
    id: "requirements",
    name: "Requirements",
    note: "Requirements, reviews, audits, and benchmarks.",
  }),
  Object.freeze({
    id: "batch",
    name: "Quota and batch",
    note: "Model calls, remaining quota, and unattended task runs.",
  }),
  Object.freeze({
    id: "ops",
    name: "Setup and updates",
    note: "Tools registry, configuration, setup, and updates.",
  }),
  Object.freeze({
    id: "checks",
    name: "Health checks",
    note: "What wotter checks at an address or as a service.",
  }),
  Object.freeze({
    id: "logs",
    name: "Logs",
    note: "Who writes the shared log archive and who reads it.",
  }),
])

/** Freeze a typed list of allowlisted public view IDs for one `PUBLIC_INTERFACES` entry. */
export function freezePublicViews(...ids: readonly PublicInterfaceViewId[]): readonly PublicInterfaceViewId[] {
  return Object.freeze(ids)
}
