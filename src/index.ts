export type {
  CheckedConnection,
  CmoniqToolId,
  ConnectionData,
  ConnectionFile,
  ConnectionLayerEntry,
  ConnectionMap,
  ConnectionPlace,
  ConnectionResult,
  ConnectionValue,
  GridFrame,
  GridPoint,
  LayerDetail,
  LayerEntry,
  LayerLens,
  LayerLensEdge,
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
  MapOverlayPart,
  MapPart,
  MapScope,
  MapSelectionState,
  MapSetting,
  MapSettingPlace,
  MapSettingValue,
  MapView,
  MapWarning,
  MapZone,
  NeutralPartId,
  PartLinkSpec,
  PlacedConnection,
  PublicInterface,
  PublicInterfaceType,
  PublicInterfaceViewId,
  PublicPartId,
  PublicViewId,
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
  PUBLIC_INTERFACE_VIEW_IDS,
  PUBLIC_INTERFACES,
  PUBLIC_LIBRARIES,
  PUBLIC_MAP_SIZE,
  PUBLIC_PART_IDS,
  PUBLIC_PARTS,
  PUBLIC_TYPE_LABELS,
  PUBLIC_VIEW_IDS,
  PUBLIC_VIEWS,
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

export {
  checkConnections,
  isDeclarationProvenConnection,
  resolveConnectionMap,
  resolveInstalledParts,
  withoutProSuffix,
} from "./check-connections.js"

export {
  formatAddress,
  isSameValue,
  parseAddress,
  type ConnectionAddress,
} from "./connection-addresses.js"

export {
  DOCTOR_TOOL_IDS,
  formatDoctorConnectionLines,
  inspectDoctorConnections,
  selectDoctorConnections,
  type DoctorConnectionsReport,
} from "./doctor-connections.js"

export { DEFAULT_LINE_ICON, getLineIconPath, LINE_ICONS } from "./icons.js"

export {
  applyLayerSnapshot,
  beginLayerLoad,
  collectConnectionLayerEntries,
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
  buildUnavailableLayerSnapshot,
  readLayerUpstreamReason,
  sanitizeProxiedLayerSnapshot,
  type SanitizeProxiedLayerOptions,
} from "./layer-sanitize.js"

export {
  cloneLayerLens,
  collectActiveLayerLenses,
  collectLensEdgeStep,
  collectLensPartIds,
  isEdgeInLens,
  layerOwnsLens,
  matchesLensEdge,
  orderEdgesForLens,
  type ActiveLayerLens,
} from "./lens.js"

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

export {
  createHostMapController,
  normalizeLayerSnapshotSameOriginLinks,
  normalizeSameOriginMapLink,
  type HostMapController,
  type HostMapFocusRequest,
  type HostMapLayerDescriptor,
  type HostMapOptions,
  type HostMapPayload,
  type HostMapStorage,
} from "./host-map.js"

export {
  createMapDialogController,
  type MapDialogController,
  type MapDialogOptions,
} from "./host-dialog.js"
