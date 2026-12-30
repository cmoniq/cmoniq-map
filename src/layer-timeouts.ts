import { DEFAULT_LAYER_TIMEOUT_MS, expireTimedOutLayers } from "./layers.js"
import type { LayerSnapshot } from "./types.js"

/** Timer controller that automatically expires `"loading"` layers past their `timeoutMs` budget. */
export interface LayerTimeoutScheduler {
  schedule(): void
  destroy(): void
}

/**
 * Create a single-timer scheduler over `layerStore` that stamps missing `startedAtMs` on
 * `"loading"` snapshots and invokes `onExpire` whenever one or more layers reach `timeoutMs`.
 */
export function createLayerTimeoutScheduler(
  layerStore: Map<string, LayerSnapshot>,
  onExpire: (expiredIds: readonly string[]) => void,
): LayerTimeoutScheduler {
  let timer: ReturnType<typeof setTimeout> | null = null
  let destroyed = false

  function clear(): void {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  function schedule(): void {
    clear()
    if (destroyed) return
    const nowMs = Date.now()
    let earliestRemaining: number | null = null
    for (const [id, layer] of layerStore) {
      if (layer.status !== "loading") continue
      const startedAtMs = layer.startedAtMs ?? nowMs
      if (layer.startedAtMs === undefined) {
        layerStore.set(id, { ...layer, startedAtMs })
      }
      const limit = layer.timeoutMs ?? DEFAULT_LAYER_TIMEOUT_MS
      const remaining = Math.max(0, startedAtMs + limit - nowMs)
      if (earliestRemaining === null || remaining < earliestRemaining) {
        earliestRemaining = remaining
      }
    }
    if (earliestRemaining === null) return
    timer = setTimeout(() => {
      timer = null
      if (destroyed) return
      const expired = expireTimedOutLayers(layerStore, Date.now())
      if (expired.length > 0) onExpire(expired)
      schedule()
    }, earliestRemaining)
  }

  return {
    schedule,
    destroy(): void {
      destroyed = true
      clear()
    },
  }
}
