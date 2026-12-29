/**
 * Generic 24x24 stroke-only SVG line icon paths.
 *
 * The public package holds no picture files and no private system icons.
 * Tools with brand marks receive their mark URL from the host via `resolveMark`,
 * and fall back to these neutral geometric stroke icons when no mark is supplied
 * or when an image fails to load.
 */

export const DEFAULT_LINE_ICON = "chip"

export const LINE_ICONS: Readonly<Record<string, string>> = Object.freeze({
  terminal: "M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 10l2.5 2L8 14m4.5 0H16",
  person: "M12 4.6a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8ZM5.5 20a6.5 6.5 0 0 1 13 0",
  people: "M9 5.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM3 19a6 6 0 0 1 12 0M15.5 5.8a3 3 0 0 1 0 5.4M17.5 13.8A6 6 0 0 1 21 19",
  branch: "M7 3.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM7 15.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM17 6.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4ZM7 8.2v7.6M17 11.2c0 3-3 4.8-10 4.8",
  desktop: "M4 4.5h16v11H4ZM9 19.5h6M12 15.5v4",
  server: "M4 4.5h16v6H4ZM4 13.5h16v6H4ZM7.5 7.5h.01M7.5 16.5h.01M11 7.5h5M11 16.5h5",
  home: "M3.5 11.5 12 4.5l8.5 7M6 10v9.5h12V10M10 19.5v-5h4v5",
  cloud: "M7.5 18.5a4 4 0 0 1-.4-8 5.2 5.2 0 0 1 10-.6 4.3 4.3 0 0 1-.6 8.6Z",
  globe: "M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17",
  phone: "M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3ZM10.5 18h3",
  bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15ZM10 20.5h4",
  pulse: "M3 12.5h4l2.5-6 4.5 11 2.5-5H21",
  signpost: "M12 3v18M5 5h11l3 2.5L16 10H5ZM19 12H8l-3 2.5L8 17h11Z",
  router: "M4 13h16v6.5H4ZM7.5 16.2h.01M11 16.2h.01M12 13v-3M8.5 8a5 5 0 0 1 7 0M6 5.3a8.6 8.6 0 0 1 12 0",
  container: "M3.5 7h17v10.5h-17ZM7.5 10v4.5M10.5 10v4.5M13.5 10v4.5M16.5 10v4.5",
  package: "M12 3.5 20 8v8.5l-8 4-8-4V8ZM4 8l8 4 8-4M12 12v8.5",
  download: "M12 4v10.5M7.5 10.5 12 15l4.5-4.5M4.5 16v3.5h15V16",
  chip: "M7 7h10v10H7ZM10 10h4v4h-4ZM9.5 3.5V7M14.5 3.5V7M9.5 17v3.5M14.5 17v3.5M3.5 9.5H7M3.5 14.5H7M17 9.5h3.5M17 14.5h3.5",
  mail: "M3.5 6h17v12.5h-17ZM3.5 7l8.5 6.5L20.5 7",
  chat: "M4 5h16v11h-8.5L7 20v-4H4ZM8 9h8M8 12h5",
  list: "M5 4h14v16H5ZM8.5 8.5h.01M11.5 8.5H16M8.5 12h.01M11.5 12H16M8.5 15.5h.01M11.5 15.5H16",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1",
  play: "M4 4.500h16v15H4ZM10 8.500v7l5.500-3.500Z",
  shield: "M12 3.500 19 6v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6ZM9 12l2.200 2.300L15.200 10",
  pen: "M4.500 19.500l1-4.500L16 4.500l3.500 3.500L9 18.500ZM13.500 7l3.500 3.500",
  antenna: "M12 11v9.500M8.500 20.500h7M8.500 11.500a5 5 0 0 1 0-6M15.500 5.500a5 5 0 0 1 0 6M5.800 14a9 9 0 0 1 0-11M18.200 3a9 9 0 0 1 0 11M12 8.500h.01",
  split: "M3.500 12H9l5-6h6M9 12l5 6h6M17.500 3.500 20 6l-2.500 2.500M17.500 15.500 20 18l-2.500 2.500",
  plug: "M9 3.500V8M15 3.500V8M6.500 8h11v3.500a5.500 5.500 0 0 1-11 0ZM12 17v4",
  upload: "M12 15.5V5M7.5 9.5 12 5l4.5 4.5M4.5 16v3.5h15V16",
  clock: "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16ZM12 7.5V12l3 2",
  archive: "M4 5h16v4H4ZM5.5 9v10.5h13V9M10 12.5h4",
  eye: "M2.5 12C6 6.500 18 6.500 21.500 12 18 17.500 6 17.500 2.500 12ZM12 9.200a2.800 2.800 0 1 1 0 5.600 2.800 2.800 0 0 1 0-5.600Z",
  rooms: "M4 4.500h11v8H9.500L6.500 15.500v-3H4ZM17.500 8.500H20v8h-2v3l-3-3h-4.500V15",
  reply: "M10 6 4.5 11 10 16v-3.5c5 0 7.500 1.500 9.500 5 0-6-3-9.500-9.500-9.500Z",
})

/** Resolve a generic stroke SVG path for `name`, falling back to `DEFAULT_LINE_ICON`. */
export function getLineIconPath(name: string | undefined): string {
  if (name !== undefined && Object.prototype.hasOwnProperty.call(LINE_ICONS, name)) {
    return LINE_ICONS[name]
  }
  return LINE_ICONS[DEFAULT_LINE_ICON]
}
