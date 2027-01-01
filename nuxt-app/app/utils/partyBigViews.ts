import type { HostPanelId } from "./partyHostLayout";

interface BigView {
  key: string;
  title: string;
  panels: readonly HostPanelId[];
  needsGame: boolean;
}

/** The host panels that open in a large pop-up, by Shift and a letter or a double-click. */
export const BIG_VIEWS = {
  queue: { key: "q", title: "Queue", panels: ["queue"], needsGame: true },
  songInfo: { key: "i", title: "Song info", panels: ["songInfo"], needsGame: true },
  scoreboard: { key: "s", title: "Scoreboard", panels: ["scoreboard"], needsGame: false },
  controls: { key: "c", title: "Controls and effects", panels: ["pinned", "transport", "effects"], needsGame: false },
  phones: { key: "f", title: "Phone view", panels: ["phone"], needsGame: false },
} as const satisfies Record<string, BigView>;
export type BigViewId = keyof typeof BIG_VIEWS;

const entries = Object.entries(BIG_VIEWS) as [BigViewId, BigView][];

export function bigViewForKey(key: string): BigViewId | null {
  return entries.find(([, view]) => view.key === key.toLowerCase())?.[0] ?? null;
}

export function bigViewForPanel(panel: HostPanelId): BigViewId | null {
  return entries.find(([, view]) => view.panels.includes(panel))?.[0] ?? null;
}

const CONTROLS = "button, a, input, select, textarea, label, summary, li, dl, video, canvas, img, [role=button], [role=tab], [tabindex], [draggable=true]";

/** Only a panel's title or bare background counts, so quick clicks on a control or a near miss in a row never open it. */
export function opensBigView(target: Pick<Element, "closest" | "childNodes">): boolean {
  if (target.closest("h2")) return true;
  if (target.closest(CONTROLS)) return false;
  return ![...target.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());
}
