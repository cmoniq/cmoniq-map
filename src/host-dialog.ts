/**
 * Shared modal pop-up dialog controller for `@cmoniq/cmoniq-map`.
 *
 * Wires the canonical `.lc-map-trigger` header button, `.lc-modal-layer` backdrop,
 * `.lc-map-dialog` focus restoration, two-stage `Escape` handling (clears map selection
 * first when focused inside the map, then closes the dialog), and lazy map refresh/redraw.
 */
import type { HostMapController, HostMapFocusRequest } from "./host-map.js"
import type { MapSelectionState } from "./types.js"

/** DOM elements and callbacks bound by `createMapDialogController()`. */
export interface MapDialogOptions {
  readonly modalEl: HTMLElement
  readonly dialogEl: HTMLElement
  readonly triggerEl?: HTMLElement | null
  readonly scrimEl?: HTMLElement | null
  readonly closeEl?: HTMLElement | null
  readonly refreshEl?: HTMLButtonElement | null
  readonly host: HostMapController
  readonly onOpenChange?: (open: boolean, selection: MapSelectionState | null) => void
}

/** Modal dialog controller returned by `createMapDialogController()`. */
export interface MapDialogController {
  open(focus?: HostMapFocusRequest): Promise<void>
  close(options?: { readonly restoreFocus?: boolean }): void
  toggle(): void
  isOpen(): boolean
  refresh(forceRefresh?: boolean): Promise<void>
  destroy(): void
}

/** Bind a shared `.lc-map-trigger` header button and `.lc-modal-layer` / `.lc-map-dialog` pop-up. */
export function createMapDialogController(options: MapDialogOptions): MapDialogController {
  const { modalEl, dialogEl, triggerEl, scrimEl, closeEl, refreshEl, host } = options
  const doc = modalEl.ownerDocument
  const win = doc.defaultView
  let opened = !modalEl.hidden
  let previousFocus: HTMLElement | null = null

  function syncTriggerAria(isOpenNow: boolean): void {
    if (!triggerEl) return
    triggerEl.setAttribute("aria-expanded", isOpenNow ? "true" : "false")
  }

  function scheduleRedraw(): void {
    if (win && typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(() => host.redraw())
    } else {
      host.redraw()
    }
  }

  async function open(focus?: HostMapFocusRequest): Promise<void> {
    if (!opened) {
      const currentActive = doc.activeElement as HTMLElement | null
      previousFocus = currentActive && typeof currentActive.focus === "function" ? currentActive : null
      opened = true
      modalEl.hidden = false
      syncTriggerAria(true)
      dialogEl.focus()
      options.onOpenChange?.(true, host.getState())
    }

    if (focus) {
      await host.focus(focus)
    } else {
      await host.refresh(false)
    }
    if (opened) scheduleRedraw()
  }

  function close(closeOpts?: { readonly restoreFocus?: boolean }): void {
    if (!opened) return
    opened = false
    modalEl.hidden = true
    syncTriggerAria(false)
    const shouldRestore = closeOpts?.restoreFocus !== false
    if (shouldRestore) {
      const target = previousFocus ?? triggerEl ?? null
      if (target && typeof target.focus === "function") target.focus()
    }
    previousFocus = null
    options.onOpenChange?.(false, host.getState())
  }

  async function refresh(forceRefresh = true): Promise<void> {
    if (refreshEl) {
      refreshEl.disabled = true
      refreshEl.dataset["pending"] = "true"
    }
    try {
      await host.refresh(forceRefresh)
      if (opened) scheduleRedraw()
    } finally {
      if (refreshEl) {
        refreshEl.disabled = false
        delete refreshEl.dataset["pending"]
      }
    }
  }

  const onTriggerClick = (): void => {
    if (opened) close()
    else void open()
  }
  const onScrimClick = (): void => close()
  const onCloseClick = (): void => close()
  const onRefreshClick = (): void => {
    void refresh(true)
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!opened || event.defaultPrevented || event.key !== "Escape") return
    const active = doc.activeElement
    const state = host.getState()
    const hasInnerSelection = Boolean(
      state &&
        (state.component !== null ||
          state.machine !== null ||
          state.lens !== null ||
          state.issuesOnly ||
          state.types.length > 0),
    )
    const insideMap = Boolean(active && dialogEl.querySelector(".lc-map")?.contains(active))
    // First Escape clears the active map filter when focus is inside the map; second Escape closes the modal.
    if (hasInnerSelection && insideMap) return
    event.preventDefault()
    close()
  }

  triggerEl?.addEventListener("click", onTriggerClick)
  scrimEl?.addEventListener("click", onScrimClick)
  closeEl?.addEventListener("click", onCloseClick)
  refreshEl?.addEventListener("click", onRefreshClick)
  doc.addEventListener("keydown", onKeyDown)
  syncTriggerAria(opened)

  return {
    open,
    close,
    toggle: onTriggerClick,
    isOpen: () => opened,
    refresh,
    destroy(): void {
      triggerEl?.removeEventListener("click", onTriggerClick)
      scrimEl?.removeEventListener("click", onScrimClick)
      closeEl?.removeEventListener("click", onCloseClick)
      refreshEl?.removeEventListener("click", onRefreshClick)
      doc.removeEventListener("keydown", onKeyDown)
    },
  }
}
