import type { PartySummary } from "~/composables/usePartyDisplay";

type Standing = PartySummary["standings"][number];

const PODIUM_PLACES = 3;

/** The top three, and everyone else. Nobody stands on the podium without a point. */
export function splitPodium(standings: readonly Standing[]): { podium: Standing[]; rest: Standing[] } {
  const podium = standings.slice(0, PODIUM_PLACES).filter((player) => player.score > 0);
  return { podium, rest: standings.slice(podium.length) };
}
