export type {
  CmoniqToolId,
  GridFrame,
  GridPoint,
  LayerDetail,
  LayerEntry,
  LayerSnapshot,
  LayerState,
  LayerStatus,
  MapConnection,
  MapController,
  MapDocument,
  MapGroup,
  MapLevelId,
  MapLibraryInfo,
  MapOverlay,
  MapPart,
  MapScope,
  MapSelectionState,
  MapView,
  MapWarning,
  MapZone,
  NeutralPartId,
  PublicInterface,
  PublicInterfaceType,
  PublicPartId,
  RenderMapOptions,
  ToolsLevel,
  TopologyLevel,
  TopologyLink,
  TopologyLinkType,
  TopologyNode,
  TopologyZone,
} from "./types.js"

export {
  CMONIQ_TOOL_IDS,
  createPublicMap,
  NEUTRAL_PART_IDS,
  PUBLIC_GROUPS,
  PUBLIC_INTERFACE_TYPES,
  PUBLIC_INTERFACES,
  PUBLIC_MAP_SIZE,
  PUBLIC_PART_IDS,
  PUBLIC_PARTS,
  PUBLIC_TYPE_LABELS,
  PUBLIC_ZONES,
  TOPOLOGY_TYPE_LABELS,
} from "./public-catalog.js"

export {
  ALLOWED_PUBLIC_INTERFACE_FIELDS,
  assertValidPublicInterfaces,
  validatePublicInterface,
  validatePublicInterfaces,
  type PublicValidationError,
  type PublicValidationOptions,
  type PublicValidationResult,
} from "./validate-public.js"

export { DEFAULT_LINE_ICON, getLineIconPath, LINE_ICONS } from "./icons.js"

export {
  applyLayerSnapshot,
  beginLayerLoad,
  collectPartLayerEntries,
  createLayerStore,
  DEFAULT_LAYER_POLL_SECONDS,
  DEFAULT_LAYER_TIMEOUT_MS,
  expireTimedOutLayers,
  findWorstLayerState,
  LAYER_STATE_META,
  LAYER_STATE_ORDER,
  LAYER_UNAVAILABLE_SIGN,
  listLoadingLayers,
  listUnavailableLayers,
  markLayerUnavailable,
  type PartLayerRecord,
} from "./layers.js"

export {
  MIN_COLUMN_GAP,
  placeUnpositionedParts,
  PRIVATE_ZONE_ID,
  PRIVATE_ZONE_NAME,
  ROW_STEP,
  ZONE_GAP_COLUMNS,
} from "./layout-parts.js"

export {
  filterVisibleMap,
  mergeMaps,
  prepareMapForRender,
  type PreparedMap,
  type PrepareMapOptions,
} from "./merge-maps.js"

export {
  buildDetours,
  CLEARANCE_PX,
  computeNumberPositions,
  computeToolRoutes,
  findArc,
  findDetour,
  moveTowards,
  NODE_RADIUS_PX,
  pointAlong,
  roundCorners,
  type ArcSolution,
  type PixelPoint,
  type ToolRoute,
} from "./route-lines.js"

export {
  computeMachineRoutes,
  MIN_BEND_PX,
  type BoxRect,
  type MachineRoute,
} from "./route-machines.js"

export { mountMap } from "./render-map.js"
