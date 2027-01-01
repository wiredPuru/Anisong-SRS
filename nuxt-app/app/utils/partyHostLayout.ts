export const HOST_PANELS = {
  endless: "Endless filters",
  addSongs: "Add songs",
  gameModes: "Game modes",
  queue: "Queue",
  songInfo: "Song info",
  pinned: "Quick controls",
  transport: "Now playing",
  scoreboard: "Scoreboard",
  effects: "Effects",
  phone: "Phone view",
} as const;
export type HostPanelId = keyof typeof HOST_PANELS;
/** The panels in each of the three columns, top to bottom. */
export type HostLayout = HostPanelId[][];

export const HOST_LAYOUT_STORAGE_KEY = "gaqSrs:partyHostLayout";
export const DEFAULT_HOST_LAYOUT: readonly (readonly HostPanelId[])[] = [
  ["endless", "addSongs", "gameModes", "queue"],
  ["songInfo", "pinned", "transport"],
  ["scoreboard", "effects", "phone"],
];

export function defaultHostLayout(): HostLayout {
  return DEFAULT_HOST_LAYOUT.map((column) => [...column]);
}

/** A stored layout with each panel exactly once: unknown and repeated ones go, missing ones return to their usual column. */
export function parseHostLayout(raw: string | null): HostLayout {
  let stored: unknown = null;
  try {
    stored = raw ? JSON.parse(raw) : null;
  } catch {
    // Unreadable, so the default stands.
  }
  if (!Array.isArray(stored) || stored.length !== 3 || !stored.every(Array.isArray)) return defaultHostLayout();
  const seen = new Set<unknown>();
  const layout = (stored as unknown[][]).map((column) =>
    column.filter((id): id is HostPanelId => {
      if (typeof id !== "string" || !Object.hasOwn(HOST_PANELS, id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    }),
  );
  // Older layouts kept both modes inside Add songs. Keep them beside it even if it moved.
  if (!seen.has("gameModes")) {
    const column = layout.find((ids) => ids.includes("addSongs"));
    if (column) {
      column.splice(column.indexOf("addSongs") + 1, 0, "gameModes");
      seen.add("gameModes");
    }
  }
  DEFAULT_HOST_LAYOUT.forEach((column, index) => layout[index]!.push(...column.filter((id) => !seen.has(id))));
  return layout;
}

/** Puts a panel into a column just above `before`, or at the bottom when that is null. */
export function movePanel(layout: HostLayout, id: HostPanelId, column: number, before: HostPanelId | null): HostLayout {
  if (id === before || !layout[column]) return layout;
  const next = layout.map((ids) => ids.filter((other) => other !== id));
  const at = before === null ? -1 : next[column]!.indexOf(before);
  next[column]!.splice(at === -1 ? next[column]!.length : at, 0, id);
  return next;
}

export type PanelStep = "up" | "down" | "left" | "right";

/** One keyboard step, counting only the panels on screen. */
export function stepPanel(layout: HostLayout, id: HostPanelId, step: PanelStep, visible: (id: HostPanelId) => boolean): HostLayout {
  const column = layout.findIndex((ids) => ids.includes(id));
  if (step === "left" || step === "right") return movePanel(layout, id, column + (step === "left" ? -1 : 1), null);
  const shown = layout[column]!.filter((other) => other === id || visible(other));
  const at = shown.indexOf(id);
  if (step === "up") return at > 0 ? movePanel(layout, id, column, shown[at - 1]!) : layout;
  return at < shown.length - 1 ? movePanel(layout, id, column, shown[at + 2] ?? null) : layout;
}

export function isDefaultLayout(layout: HostLayout): boolean {
  return JSON.stringify(layout) === JSON.stringify(DEFAULT_HOST_LAYOUT);
}

/** Phone view already has a separate switch in the header. */
export const LAYOUT_PANELS = DEFAULT_HOST_LAYOUT.flat().filter((id) => id !== "phone");
export const HIDDEN_PANELS_KEY = "gaqSrs:partyHostHiddenPanels";
export const FOCUSED_HIDDEN_KEY = "gaqSrs:partyHostPanelsOff";
/** One key or button away in the focused style: Shift+S, Shift+C, and the quick controls. */
export const FOCUSED_HIDDEN_PANELS: readonly HostPanelId[] = ["gameModes", "scoreboard", "effects"];

/** The panels a host can show or hide; the focused style has playback in its bar. */
export const layoutPanels = (focused: boolean) => LAYOUT_PANELS.filter((id) => !focused || id !== "transport");

export function parseHiddenPanels(raw: string | null): HostPanelId[] {
  try {
    const ids: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(ids) ? LAYOUT_PANELS.filter((id) => ids.includes(id)) : [];
  } catch {
    return [];
  }
}

/** The focused style's choice; before there is one, its usual panels plus any hidden in the classic style. */
export function focusedHiddenPanels(raw: string | null, classic: string | null): HostPanelId[] {
  const ids = raw === null ? [...FOCUSED_HIDDEN_PANELS, ...parseHiddenPanels(classic)] : parseHiddenPanels(raw);
  return layoutPanels(true).filter((id) => ids.includes(id));
}

export function samePanels(a: readonly HostPanelId[], b: readonly HostPanelId[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** The idle Song info slot contains the New game form, which must stay reachable. */
export function panelHidden(id: HostPanelId, hidden: readonly HostPanelId[], hasGame: boolean): boolean {
  return hidden.includes(id) && (id !== "songInfo" || hasGame);
}
