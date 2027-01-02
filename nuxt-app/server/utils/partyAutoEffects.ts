import { rankIndex, type RankedAnime } from "./partyCatalogGrid.ts";
import { BLUR_MAX, NO_EFFECTS, PIXELATE_MAX, type PartyEffects, type PartyGameState, type PartyQueueItem } from "./partyGame.ts";
import type { AutoEffect, AutoLevel, PartyOptions } from "./partyOptions.ts";

type AutoEffects = PartyOptions["autoEffects"];
/** Null while a show's level is not known yet, which leaves the song unmarked for now. */
export type LevelOf = (item: PartyQueueItem) => AutoLevel | null;

const TOP = 100;

export function levelOfRank(rank: number | undefined): AutoLevel {
  if (rank === undefined || rank > 1000) return "hard";
  if (rank <= TOP) return "veryEasy";
  return rank <= 500 ? "easy" : "medium";
}

/** Levels by AniList's ranking of the most popular shows. */
export function rankedLevels(ranking: RankedAnime[]): LevelOf {
  const ranks = rankIndex(ranking);
  return ({ aniListId }) => levelOfRank(aniListId === undefined ? undefined : ranks.get(aniListId));
}

const EFFECTS_OF: Record<AutoEffect, PartyEffects | null> = {
  none: null,
  // Rolled as the song starts, like the host's own Random.
  random: { ...NO_EFFECTS, random: true },
  randomMute: { ...NO_EFFECTS, random: true, muted: true },
  blur: { ...NO_EFFECTS, blur: BLUR_MAX },
  pixelate: { ...NO_EFFECTS, pixelate: PIXELATE_MAX },
  bubbles: { ...NO_EFFECTS, picture: "bubbles" },
  mute: { ...NO_EFFECTS, muted: true },
};

const WITH_SOUND: Partial<Record<AutoEffect, AutoEffect>> = { mute: "none", randomMute: "random" };

/** The song with the effect its show's level asks for; a video or a song the host has set is left alone. */
export function markItem(item: PartyQueueItem, auto: AutoEffects, levelOf: LevelOf): PartyQueueItem {
  if (item.video || item.effectsFrom === "host") return item;
  const level = auto.enabled ? levelOf(item) : null;
  const chosen = level && auto.levels[level];
  // A song with no picture is nothing but its sound.
  const wanted = chosen && item.clip.kind === "audio" ? WITH_SOUND[chosen] ?? chosen : chosen;
  const effects = wanted ? EFFECTS_OF[wanted] : null;
  if ((item.effects ?? null) === effects) return item;
  const { effects: _old, effectsFrom: _from, ...plain } = item;
  return effects ? { ...plain, effects, effectsFrom: "auto" } : plain;
}

/** Marks every song still to come; the same state when nothing changes. Effects kept for every song win on a looted one. */
export function withAutoEffects(state: PartyGameState, levelOf: LevelOf): PartyGameState {
  const auto = state.options.autoEffects;
  const forLooted = state.keptEffects ? { ...auto, enabled: false } : auto;
  const queue = state.queue.map((item, i) => (i > state.index ? markItem(item, item.loot ? forLooted : auto, levelOf) : item));
  return queue.every((item, i) => item === state.queue[i]) ? state : { ...state, queue, version: state.version + 1 };
}
