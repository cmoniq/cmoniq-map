/**
 * Tools-canvas zoom and fit-to-width controller for `@cmoniq/cmoniq-map`.
 *
 * Applies proportional CSS scaling inside `.lc-map-zoom-stage` while keeping `100%`
 * byte-identical to the default unscaled layout, and computes the exact fit scale for
 * wide multi-column maps inside pop-up modals or narrow panes.
 */
import type { MapDocument } from "./types.js"

export const MIN_MAP_ZOOM = 0.5
export const MAX_MAP_ZOOM = 1.5
export const ZOOM_STEP = 0.15
const NATURAL_COL_PX = 72
const MIN_NATURAL_WIDTH_PX = 720
const ROW_PX = 96

export interface ZoomControlsRefs {
  readonly group: HTMLDivElement
  readonly outButton: HTMLButtonElement
  readonly resetButton: HTMLButtonElement
  readonly inButton: HTMLButtonElement
  readonly fitButton: HTMLButtonElement
  readonly scrollEl: HTMLDivElement
  readonly zoomStage: HTMLDivElement
  readonly toolsCanvas: HTMLDivElement
}

export interface MapZoomController {
  getScale(): number
  isFitted(): boolean
  zoomIn(): void
  zoomOut(): void
  reset(): void
  toggleFit(): void
  sync(map: MapDocument, isToolsLevel: boolean): void
}

function clampZoom(value: number): number {
  return Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, Math.round(value * 100) / 100))
}

/** Create a tools-canvas fit/zoom controller bound to `.lc-map-zoom` buttons and `.lc-map-zoom-stage`. */
export function createMapZoomController(
  refs: ZoomControlsRefs,
  onZoomChange: () => void,
): MapZoomController {
  let scale = 1
  let fitted = false
  let currentMap: MapDocument | null = null

  function computeNaturalSize(map: MapDocument): readonly [number, number] {
    const size = map.tools.size ?? [10, 7]
    const width = Math.max(MIN_NATURAL_WIDTH_PX, Math.round(size[0] * NATURAL_COL_PX))
    const height = Math.round(size[1] * ROW_PX)
    return [width, height]
  }

  function applyLayout(): void {
    const map = currentMap
    if (!map) return
    const [naturalWidth, naturalHeight] = computeNaturalSize(map)
    if (fitted) {
      const available = refs.scrollEl.clientWidth
      scale = available > 0 ? clampZoom(Math.min(1, available / naturalWidth)) : 1
    }

    if (scale === 1 && !fitted) {
      refs.toolsCanvas.style.width = ""
      refs.toolsCanvas.style.transform = ""
      refs.zoomStage.style.width = ""
      refs.zoomStage.style.height = ""
    } else {
      refs.toolsCanvas.style.width = `${naturalWidth}px`
      refs.toolsCanvas.style.transform = `scale(${scale})`
      refs.zoomStage.style.width = `${Math.ceil(naturalWidth * scale)}px`
      refs.zoomStage.style.height = `${Math.ceil(naturalHeight * scale)}px`
    }

    const pct = `${Math.round(scale * 100)}%`
    refs.resetButton.textContent = pct
    refs.resetButton.disabled = scale === 1 && !fitted
    refs.outButton.disabled = scale <= MIN_MAP_ZOOM
    refs.inButton.disabled = scale >= MAX_MAP_ZOOM
    refs.fitButton.setAttribute("aria-pressed", String(fitted))
  }

  function setScale(next: number, nextFitted: boolean): void {
    fitted = nextFitted
    scale = clampZoom(next)
    applyLayout()
    onZoomChange()
  }

  const controller: MapZoomController = {
    getScale: () => scale,
    isFitted: () => fitted,
    zoomIn: () => setScale(scale + ZOOM_STEP, false),
    zoomOut: () => setScale(scale - ZOOM_STEP, false),
    reset: () => setScale(1, false),
    toggleFit: () => {
      if (fitted) setScale(1, false)
      else setScale(scale, true)
    },
    sync(map: MapDocument, isToolsLevel: boolean): void {
      currentMap = map
      refs.group.hidden = !isToolsLevel
      refs.scrollEl.hidden = !isToolsLevel
      if (isToolsLevel) applyLayout()
    },
  }

  refs.outButton.addEventListener("click", () => controller.zoomOut())
  refs.resetButton.addEventListener("click", () => controller.reset())
  refs.inButton.addEventListener("click", () => controller.zoomIn())
  refs.fitButton.addEventListener("click", () => controller.toggleFit())

  return controller
}
