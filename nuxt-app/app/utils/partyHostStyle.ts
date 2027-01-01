export const HOST_STYLES = [
  { id: "classic", label: "Classic", hint: "Every panel on screen, with playback among them." },
  { id: "focused", label: "Focused", hint: "Playback in one bar along the bottom. The scoreboard and effects open when you need them." },
] as const;

export type HostStyle = (typeof HOST_STYLES)[number]["id"];
export const HOST_STYLE_KEY = "gaqSrs:partyHostStyle";

export function parseHostStyle(raw: string | null): HostStyle {
  return HOST_STYLES.find((style) => style.id === raw)?.id ?? "classic";
}
