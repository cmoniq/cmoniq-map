import type { MapSetting } from "./types.js"

const freezeFileSetting = (file: string, key: readonly string[], value: string): MapSetting =>
  Object.freeze({ file, key: Object.freeze([...key]), value })

const freezeEnvSetting = (env: string, value: string): MapSetting => Object.freeze({ env, value })

const freezeEnvSecret = (env: string): MapSetting => Object.freeze({ env, "secret": true as const })

/** Recommended settings for the five public connections that only take effect when configured. */
export const RECOMMENDED_SETTINGS: Readonly<Record<string, readonly MapSetting[]>> = Object.freeze({
  "squirrelevant->quotapus": Object.freeze([
    freezeFileSetting("squirrelevant/config.json", ["nextHops", "/v1/chat/completions"], "http://127.0.0.1:8791"),
  ]),
  "rizzstructions->squirrelevant": Object.freeze([
    freezeEnvSetting("SQUIRRELEVANT_ENDPOINT", "http://127.0.0.1:8792"),
  ]),
  "reqoncile->squirrelevant": Object.freeze([
    freezeFileSetting("reqoncile/auditor.json", ["endpoint"], "http://127.0.0.1:8792"),
  ]),
  "reqoncile->quotapus": Object.freeze([
    freezeFileSetting("reqoncile/auditor.json", ["endpoint"], "http://127.0.0.1:8791"),
  ]),
  "reqcoon->rattorney": Object.freeze([
    freezeEnvSetting("REQCOON_RATTORNEY_URL", "http://127.0.0.1:8787"),
    freezeEnvSecret("REQCOON_RATTORNEY_READ_TOKEN"),
  ]),
})
