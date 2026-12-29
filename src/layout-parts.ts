import type { GridFrame, GridPoint, MapPart, MapZone, ToolsLevel } from "./types.js"

/** Minimum horizontal distance in grid columns between two parts on the same row. */
export const MIN_COLUMN_GAP = 1.5

/** Vertical distance in grid rows between automatically placed rows. */
export const ROW_STEP = 1.0

/** Horizontal gap in grid columns between automatically placed zones and existing frames. */
export const ZONE_GAP_COLUMNS = 0.8

/** Default zone ID assigned to private parts that declare neither `pos` nor `zone`. */
export const PRIVATE_ZONE_ID = "private"

/** Default zone title for automatically created private zones. */
export const PRIVATE_ZONE_NAME = "Local systems"

const ZONE_PADDING_X = 0.75
const ZONE_PADDING_TOP = 1.0
const ZONE_PADDING_BOTTOM = 0.75
const AUTO_ZONE_COLUMNS = 2
const CANVAS_MARGIN_X = 0.6
const CANVAS_MARGIN_Y = 0.6

function isSlotFree(x: number, y: number, occupied: readonly GridPoint[]): boolean {
  return occupied.every(([ox, oy]) => Math.abs(oy - y) >= ROW_STEP * 0.75 || Math.abs(ox - x) >= MIN_COLUMN_GAP)
}

/**
 * Assign deterministic, non-overlapping grid coordinates to any part missing `pos`,
 * placing unzoned or newly zoned private parts cleanly beside existing public frames.
 */
export function placeUnpositionedParts(tools: ToolsLevel): ToolsLevel {
  const zones: MapZone[] = tools.zones.map((zone) => ({
    ...zone,
    ...(zone.frame ? { frame: [...zone.frame] as GridFrame } : {}),
  }))
  const zoneIndexById = new Map<string, number>()
  zones.forEach((zone, index) => zoneIndexById.set(zone.id, index))

  const parts: MapPart[] = tools.components.map((part) => ({
    ...part,
    ...(part.pos ? { pos: [...part.pos] as GridPoint } : {}),
  }))

  const occupied: GridPoint[] = parts.filter((part) => part.pos !== undefined).map((part) => part.pos as GridPoint)

  let maxFrameRight = 0
  for (const zone of zones) {
    if (zone.frame) maxFrameRight = Math.max(maxFrameRight, zone.frame[0] + zone.frame[2])
  }
  for (const [px] of occupied) maxFrameRight = Math.max(maxFrameRight, px + CANVAS_MARGIN_X)

  const unpositionedByZone = new Map<string, number[]>()
  parts.forEach((part, index) => {
    if (part.pos !== undefined) return
    const zoneId = part.zone ?? PRIVATE_ZONE_ID
    parts[index] = { ...part, zone: zoneId }
    const bucket = unpositionedByZone.get(zoneId) ?? []
    bucket.push(index)
    unpositionedByZone.set(zoneId, bucket)
  })

  for (const [zoneId, indices] of unpositionedByZone) {
    const existingZoneIdx = zoneIndexById.get(zoneId)
    const existingZone = existingZoneIdx !== undefined ? zones[existingZoneIdx] : undefined

    if (existingZone && existingZone.frame) {
      const [fx, fy, fw, fh] = existingZone.frame
      const colsInFrame = Math.max(1, Math.floor((fw - ZONE_PADDING_X * 2) / MIN_COLUMN_GAP) + 1)
      let currentBottom = fy + fh
      for (const partIdx of indices) {
        let placed: GridPoint | null = null
        let row = 0
        while (placed === null) {
          const y = Number((fy + ZONE_PADDING_TOP + row * ROW_STEP).toFixed(2))
          for (let col = 0; col < colsInFrame; col += 1) {
            const x = Number((fx + ZONE_PADDING_X + col * MIN_COLUMN_GAP).toFixed(2))
            if (isSlotFree(x, y, occupied)) {
              placed = [x, y]
              break
            }
          }
          row += 1
        }
        parts[partIdx] = { ...parts[partIdx], pos: placed }
        occupied.push(placed)
        currentBottom = Math.max(currentBottom, placed[1] + ZONE_PADDING_BOTTOM)
      }
      zones[existingZoneIdx!] = {
        ...existingZone,
        frame: [fx, fy, fw, Number((currentBottom - fy).toFixed(2))],
      }
      continue
    }

    const startX = Number((maxFrameRight > 0 ? maxFrameRight + ZONE_GAP_COLUMNS : 0).toFixed(2))
    const cols = Math.min(AUTO_ZONE_COLUMNS, Math.max(1, indices.length))
    const rows = Math.ceil(indices.length / cols)
    const frameWidth = Number((ZONE_PADDING_X * 2 + (cols - 1) * MIN_COLUMN_GAP).toFixed(2))
    const frameHeight = Number((ZONE_PADDING_TOP + (rows - 1) * ROW_STEP + ZONE_PADDING_BOTTOM).toFixed(2))
    const frame: GridFrame = [startX, 0, Math.max(frameWidth, 2.4), Math.max(frameHeight, 2.2)]

    if (existingZoneIdx !== undefined) {
      zones[existingZoneIdx] = { ...zones[existingZoneIdx], frame }
    } else {
      zones.push({
        id: zoneId,
        name: zoneId === PRIVATE_ZONE_ID ? PRIVATE_ZONE_NAME : zoneId,
        icon: "server",
        frame,
      })
      zoneIndexById.set(zoneId, zones.length - 1)
    }

    indices.forEach((partIdx, slot) => {
      const col = slot % cols
      const row = Math.floor(slot / cols)
      const x = Number((startX + ZONE_PADDING_X + col * MIN_COLUMN_GAP).toFixed(2))
      const y = Number((ZONE_PADDING_TOP + row * ROW_STEP).toFixed(2))
      const pos: GridPoint = [x, y]
      parts[partIdx] = { ...parts[partIdx], pos }
      occupied.push(pos)
    })

    maxFrameRight = frame[0] + frame[2]
  }

  let width = tools.size ? tools.size[0] : 0
  let height = tools.size ? tools.size[1] : 0
  for (const zone of zones) {
    if (zone.frame) {
      width = Math.max(width, zone.frame[0] + zone.frame[2])
      height = Math.max(height, zone.frame[1] + zone.frame[3])
    }
  }
  for (const part of parts) {
    if (part.pos) {
      width = Math.max(width, part.pos[0] + CANVAS_MARGIN_X)
      height = Math.max(height, part.pos[1] + CANVAS_MARGIN_Y)
    }
  }

  return {
    ...tools,
    size: [Number(width.toFixed(2)), Number(height.toFixed(2))],
    zones,
    components: parts,
  }
}
