import { HOST_PANELS, type HostPanelId } from "./partyHostLayout";

/** Heights the host dragged, in pixels; a panel not listed sizes itself. */
export type PanelHeights = Partial<Record<HostPanelId, number>>;

export const PANEL_HEIGHTS_STORAGE_KEY = "gaqSrs:partyHostHeights";
export const MIN_PANEL_PX = 96;
export const MAX_PANEL_PX = 2000;
export const PANEL_KEY_STEP_PX = 24;

export function clampPanelHeight(height: number): number {
  return Math.round(Math.min(MAX_PANEL_PX, Math.max(MIN_PANEL_PX, height)));
}

export function parsePanelHeights(raw: string | null): PanelHeights {
  let stored: unknown = null;
  try {
    stored = raw ? JSON.parse(raw) : null;
  } catch {
    // Unreadable, so every panel sizes itself.
  }
  if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return {};
  const heights: PanelHeights = {};
  for (const [id, height] of Object.entries(stored)) {
    if (Object.hasOwn(HOST_PANELS, id) && typeof height === "number" && Number.isFinite(height)) {
      heights[id as HostPanelId] = clampPanelHeight(height);
    }
  }
  return heights;
}

/** Sets one panel's height, or lets it size itself again when that is null. */
export function withPanelHeight(heights: PanelHeights, id: HostPanelId, height: number | null): PanelHeights {
  const { [id]: _old, ...rest } = heights;
  return height === null ? rest : { ...rest, [id]: clampPanelHeight(height) };
}
