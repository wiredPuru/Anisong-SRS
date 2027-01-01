import { terrainLook, type LootTerrain } from "../../shared/lootTerrain.ts";
import { NO_EFFECTS, type PartyEffects, type PartyLootPhase, type PartyLootStatus, type PartyQueueItem } from "./partyGame.ts";
import type { LootSetup } from "./partyLootSetup.ts";
import { findLootSongs } from "./partyLootSongs.ts";
import {
  bagOf, cardsAround, cardsLeft, createLootWorld, dropCard, keepWalkers, listWalkers, LOOT_SPEED, scatterCards, takeCard, walkTo,
  type LootCardView, type LootPoint, type LootTake, type LootWalkerView, type LootWorld,
} from "./partyLootWorld.ts";
import { loadLootSetup, storeLootSetup } from "./partySettingsStore.ts";
import { getPartyState, playLootedSongs, setPartyLoot } from "./partyStore.ts";

/** What a phone in the box gets back for each step it takes. Nothing here may tell what other players hold. */
export interface LootPhoneView {
  phase: PartyLootPhase;
  size: number;
  /** Rivers, bridges and the rest; null when the phone already has this map. */
  terrain: LootTerrain | null;
  /** World units a second, so the phone walks as fast as the server allows. */
  speed: number;
  me: LootPoint;
  players: NamedWalker[];
  cards: LootCardView[];
  bag: { id: number; title: string }[];
  carry: number;
  /** Until the time is up; a phone's own clock can be off. */
  msLeft: number | null;
  /** How this request's grab went; null when it asked for none. */
  took: LootTake | null;
}

export interface LootStep {
  target: LootPoint | null;
  take: number | null;
  drop: number | null;
  /** The id of the map the phone has. */
  map: number | null;
}

type NamedWalker = LootWalkerView & { name: string };

/** The map for the big screen, which everyone in the room can see: no players, no titles, and nothing about bags. */
export interface LootStage {
  phase: PartyLootPhase;
  size: number;
  msLeft: number | null;
  terrain: LootTerrain;
  cards: (LootPoint & { id: number; tower: number | null })[];
}

/** Who holds what, for the host only. */
export interface LootBags {
  players: { id: number; name: string; away: boolean; bag: string[] }[];
  /** Cards still lying in the box. */
  left: number;
  msLeft: number | null;
}

interface OpenBox {
  world: LootWorld;
  setup: LootSetup;
  /** By card id. */
  songs: PartyQueueItem[];
  endsAt: number | null;
}

let lastLook: ReturnType<typeof terrainLook> | null = null;

/** A new map each time, with neither the layout nor the colours of the one before. */
function newMapSeed(): number {
  let seed = 0;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    seed = Math.floor(Math.random() * 2 ** 32);
    const look = terrainLook(seed);
    if (look.theme !== lastLook?.theme && look.layout !== lastLook?.layout) break;
  }
  lastLook = terrainLook(seed);
  return seed;
}

const MUSIC_ONLY: PartyEffects = { ...NO_EFFECTS, picture: "music" };

let box: OpenBox | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function stopTimer(): void {
  if (timer) clearTimeout(timer);
  timer = null;
}

/** The open box, unless the game was ended under it. Players removed since are taken out. */
function openBox(): { box: OpenBox; status: PartyLootStatus } | null {
  const { loot, scoreboard } = getPartyState();
  if (!box || !loot) return null;
  keepWalkers(box.world, new Set(scoreboard.players.map(({ id }) => id)));
  return { box, status: loot };
}

function setStatus(change: Partial<PartyLootStatus>): void {
  const { loot } = getPartyState();
  if (loot) setPartyLoot({ ...loot, ...change });
}

/** Drops everyone into a new box and starts looking for its songs. */
export function openLoot(given?: LootSetup): void {
  if (given) storeLootSetup(given);
  const setup = given ?? loadLootSetup();
  stopTimer();
  const opened: OpenBox = { world: createLootWorld(setup.titles, newMapSeed()), setup, songs: [], endsAt: null };
  box = opened;
  setPartyLoot({ phase: "preparing", wanted: setup.titles, found: 0, carry: setup.carry, seconds: setup.seconds, endsAt: null, error: null });
  void fillBox(opened);
}

async function fillBox(opened: OpenBox): Promise<void> {
  const wanted = () => box === opened && getPartyState().loot !== null;
  let error: string | null = null;
  let titles: string[] = [];
  try {
    const found = await findLootSongs(opened.setup, (found) => {
      if (wanted()) setStatus({ found });
      return wanted();
    });
    ({ songs: opened.songs, titles } = found);
    if (!opened.songs.length) error = "No songs match these choices.";
  } catch (cause) {
    console.warn("Looting songs:", cause);
    error = cause instanceof Error && cause.message ? cause.message : "The songs could not be found.";
  }
  if (!wanted()) return;
  scatterCards(opened.world, titles, opened.setup.towers);
  setStatus({ phase: "ready", found: opened.songs.length, error });
}

/** Shows the cards and starts the clock; false when there is nothing to collect yet. */
export function startLoot(now = Date.now()): boolean {
  const open = openBox();
  if (open?.status.phase !== "ready" || !open.box.songs.length) return false;
  const lasts = open.box.setup.seconds * 1000;
  open.box.endsAt = now + lasts;
  stopTimer();
  timer = setTimeout(finishLoot, lasts);
  setStatus({ phase: "looting", endsAt: open.box.endsAt });
  return true;
}

/** Time is up: everyone stops where they are, with what they hold. */
export function finishLoot(): void {
  stopTimer();
  if (openBox()?.status.phase === "looting") setStatus({ phase: "over", endsAt: null });
}

export function closeLoot(): void {
  stopTimer();
  box = null;
  if (getPartyState().loot) setPartyLoot(null);
}

/** Whether the quiz will start its songs with the music player; can change until it begins. */
export function setLootMusicOnly(musicOnly: boolean): void {
  const open = openBox();
  if (!open) return;
  open.box.setup = { ...open.box.setup, musicOnly };
  storeLootSetup(open.box.setup);
}

/** Turns what everyone collected into the queue and plays it; false while there is nothing to play. */
export function startLootQuiz(): boolean {
  const open = openBox();
  if (open?.status.phase !== "over") return false;
  const { world, songs, setup } = open.box;
  // Marked as automatic, so anything the host sets for one of the songs still beats it.
  const look = setup.musicOnly ? ({ effects: MUSIC_ONLY, effectsFrom: "auto" } as const) : {};
  const collected = [...world.cards.values()].flatMap(({ id, holder }) =>
    holder === null ? [] : [{ ...songs[id]!, ...look, loot: { playerId: holder, bonus: setup.bonus, ...(setup.musicOnly ? { musicOnly: true } : {}) } }],
  );
  if (!collected.length) return false;
  box = null;
  playLootedSongs(collected);
  return true;
}

type Opened = NonNullable<ReturnType<typeof openBox>>;

function msLeft({ box: { endsAt }, status: { phase } }: Opened, now: number): number | null {
  return phase === "looting" && endsAt !== null ? Math.max(0, endsAt - now) : null;
}

function namedWalkers({ box: { world } }: Opened, now: number): NamedWalker[] {
  const names = new Map(getPartyState().scoreboard.players.map(({ id, name }) => [id, name]));
  return listWalkers(world, now).map((walker) => ({ ...walker, name: names.get(walker.id) ?? "" }));
}

function phoneView(open: Opened, playerId: number, me: LootPoint, took: LootTake | null, now: number, map: number | null): LootPhoneView {
  const { box: { world, setup }, status: { phase } } = open;
  return {
    phase,
    size: world.size,
    terrain: world.ground.terrain.id === map ? null : world.ground.terrain,
    speed: LOOT_SPEED,
    me,
    players: namedWalkers(open, now).filter(({ id }) => id !== playerId),
    cards: phase === "looting" ? cardsAround(world, me) : [],
    bag: bagOf(world, playerId).map(({ id, title }) => ({ id, title })),
    carry: setup.carry,
    msLeft: msLeft(open, now),
    took,
  };
}

/** Moves a player, picks up or drops what they asked to, and tells them what is around; null while there is no box. */
export function walkLoot(playerId: number, { target, take, drop, map }: LootStep, now = Date.now()): LootPhoneView | null {
  const open = openBox();
  if (!open) return null;
  const { world, setup } = open.box;
  const { phase } = open.status;
  const me = walkTo(world, playerId, phase === "over" ? null : target, now);
  let took: LootTake | null = null;
  if (phase === "looting") {
    if (take !== null) took = takeCard(world, playerId, take, setup.carry, drop);
    else if (drop !== null) dropCard(world, playerId, drop);
  }
  return phoneView(open, playerId, me, took, now, map);
}

/** What a player's phone shows, for the host to look at; the middle of the box for someone not in it. */
export function lookLoot(playerId: number, map: number | null = null, now = Date.now()): LootPhoneView | null {
  const open = openBox();
  if (!open) return null;
  const { size, walkers } = open.box.world;
  const { x, y } = walkers.get(playerId) ?? { x: size / 2, y: size / 2 };
  return phoneView(open, playerId, { x, y }, null, now, map);
}

export function lootStage(now = Date.now()): LootStage | null {
  const open = openBox();
  if (!open) return null;
  const { box: { world }, status: { phase } } = open;
  return {
    phase,
    size: world.size,
    msLeft: msLeft(open, now),
    terrain: world.ground.terrain,
    cards: phase === "looting" ? cardsLeft(world).map(({ id, x, y, tower }) => ({ id, x: Math.round(x), y: Math.round(y), tower })) : [],
  };
}

export function lootBags(now = Date.now()): LootBags | null {
  const open = openBox();
  if (!open) return null;
  const { world } = open.box;
  return {
    players: namedWalkers(open, now).map(({ id, name, away }) => ({ id, name, away, bag: bagOf(world, id).map(({ title }) => title) })),
    left: cardsLeft(world).length,
    msLeft: msLeft(open, now),
  };
}
