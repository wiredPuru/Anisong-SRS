import type { PartyLootPhase } from "./usePartyPlayer";
import { canStand, type LootTerrain } from "#shared/lootTerrain";
import { cardInReach, closeGap, corrected, lootPreview, isWalkKey, keyDirection, stickDirection, walk, type LootPoint } from "~/utils/partyLootWalk";

// Hand-kept copy of the server's LootPhoneView (server/utils/partyLoot.ts).
export interface LootWalker extends LootPoint {
  id: number;
  away: boolean;
  name: string;
}
export interface LootCard extends LootPoint {
  id: number;
  title: string;
  showTitle: boolean;
  /** The tower offering it; null for a card lying on its own. */
  tower: number | null;
}
/** One song of the tower a player stands at. */
export interface LootChoice {
  id: number;
  title: string;
  state: "free" | "mine" | "taken";
}
export interface LootBox {
  phase: PartyLootPhase;
  size: number;
  /** Null when this phone already has the map. */
  terrain: LootTerrain | null;
  speed: number;
  me: LootPoint;
  players: LootWalker[];
  cards: LootCard[];
  bag: { id: number; title: string }[];
  carry: number;
  msLeft: number | null;
  took: "taken" | "gone" | "far" | "full" | null;
}

/** What this player wants to pick up or give up, by card id. */
export interface LootWish {
  take: number | null;
  drop: number | null;
}

/** Tells the server where this player has walked to, what they pick up and which map they have; null while there is no box. */
export type LootSync = (target: LootPoint | null, wish: LootWish | null, map: number | null) => Promise<LootBox | null>;

const SYNC_MS = 125;
const RETRY_MS = 700;
const NOTICE_MS = 1800;
/** A thumb that moves less than this tapped rather than dragged. */
const TAP_PIXELS = 10;
/** Longer than any frame; a tab coming back must not leap across the box. */
const MAX_STEP_SECONDS = 0.1;
/** How long the picture takes to catch up when the server moves a player, rather than jumping. */
const CATCH_UP_SECONDS = 0.15;
/** Longest wait between two reports that a watched player is still glided across. */
const MAX_GLIDE_SECONDS = 1.5;
export const STICK_RADIUS = 56;

/** Walks this player around the box: moves at once here, and lets the server correct it. `watching` only follows someone else. */
export function usePartyLootWalk(sync: LootSync, onMove: (at: LootPoint) => void, watching = false) {
  const box = shallowRef<LootBox | null>(null);
  const terrain = shallowRef<LootTerrain | null>(null);
  const stick = ref<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const failing = ref(false);
  /** The card in reach, by id. */
  const near = ref<number | null>(null);
  /** The card waiting for a place in a full bag. */
  const swapFor = ref<number | null>(null);
  const notice = ref<string | null>(null);
  const nearCard = computed(() => box.value?.cards.find(({ id }) => id === near.value) ?? null);
  const nearTower = computed(() => nearCard.value?.tower ?? null);
  /** Songs seen since walking up to this tower. A taken one keeps its row, so the others do not move under a thumb. */
  const seen = shallowRef<{ id: number; title: string }[]>([]);
  watch([nearTower, box], ([tower, view], [before]) => {
    const known = tower === before ? seen.value : [];
    const offered = tower === null ? [] : (view?.cards ?? []).filter((card) => card.tower === tower);
    const titles = new Map(known.map(({ id, title }) => [id, title]));
    for (const { id, title } of offered) titles.set(id, title);
    seen.value = tower === null ? [] : [...titles].map(([id, title]) => ({ id, title }));
  });
  const choices = computed<LootChoice[]>(() => {
    const free = new Set(box.value?.cards.map(({ id }) => id));
    const mine = new Set(box.value?.bag.map(({ id }) => id));
    return seen.value.map((song) => ({ ...song, state: free.has(song.id) ? "free" : mine.has(song.id) ? "mine" : "taken" }));
  });
  let wish: LootWish | null = null;
  let syncing = false;
  let tapped: number | null = null;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  const held = new Set<string>();
  let at: LootPoint | null = null;
  /** How far from `at` the player is drawn, and the seconds left to get there. */
  let gap: LootPoint = { x: 0, y: 0 };
  let gapLeft = 0;
  let heardAt = 0;
  let pointer: number | null = null;
  let alive = false;
  let frame = 0;
  let lastFrame = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function step(time: number) {
    const seconds = Math.min(MAX_STEP_SECONDS, (time - lastFrame) / 1000);
    lastFrame = time;
    if (!watching && at && box.value && terrain.value && box.value.phase !== "over") {
      at = walk(at, stick.value ? stickDirection(stick.value.dx, stick.value.dy, STICK_RADIUS) : keyDirection(held), box.value.speed, seconds, terrain.value);
    }
    if (at) {
      gap = closeGap(gap, gapLeft, seconds);
      gapLeft = Math.max(0, gapLeft - seconds);
      onMove({ x: at.x + gap.x, y: at.y + gap.y });
      near.value = cardInReach(box.value?.cards ?? [], at)?.id ?? null;
    }
    frame = requestAnimationFrame(step);
  }

  function say(text: string) {
    notice.value = text;
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice.value = null), NOTICE_MS);
  }

  function hear(reply: LootBox | null, asked: LootWish | null) {
    if (reply?.took === "gone") say("Someone got there first");
    else if (reply?.took === "far") say("Get a little closer");
    else if (reply?.took === "full") swapFor.value = asked?.take ?? null;
    if (reply?.phase !== "looting") swapFor.value = null;
  }

  /** Asked again with every step until an answer comes back, which is harmless when the first one got through. */
  function ask(next: LootWish) {
    wish = next;
    if (syncing) return;
    if (timer) clearTimeout(timer);
    void exchange();
  }

  /** `chosen` says the player picked this very song, which a tower needs. */
  function pickUp(cardId: number | null, chosen = false) {
    const view = box.value;
    const card = view?.cards.find(({ id }) => id === cardId);
    if (view?.phase !== "looting" || !card || !at) return;
    if (!cardInReach([card], at)) return say(lootPreview(view.cards, card.id) + ". Walk closer to collect.");
    if (card.tower !== null && !chosen) return say("Choose one of its songs");
    if (view.bag.length >= view.carry) swapFor.value = card.id;
    else ask({ take: card.id, drop: null });
  }

  /** Gives a card up, for the one waiting for its place if there is one. */
  function letDrop(cardId: number) {
    ask({ take: swapFor.value, drop: cardId });
    swapFor.value = null;
  }

  async function exchange() {
    syncing = true;
    const started = performance.now();
    const sent = at;
    const asked = wish;
    let wait = SYNC_MS;
    try {
      const reply = await sync(sent, asked, terrain.value?.id ?? null);
      if (!alive) return;
      failing.value = false;
      if (wish === asked) wish = null;
      box.value = reply;
      hear(reply, asked);
      const before = at;
      at = reply && settled(sent, reply);
      if (before && at && !reply?.terrain && (before.x !== at.x || before.y !== at.y)) {
        gap = { x: before.x + gap.x - at.x, y: before.y + gap.y - at.y };
        gapLeft = watching ? Math.min(MAX_GLIDE_SECONDS, (performance.now() - heardAt) / 1000) : CATCH_UP_SECONDS;
      } else if (reply?.terrain) gapLeft = 0;
      heardAt = performance.now();
    } catch {
      if (!alive) return;
      failing.value = true;
      wait = RETRY_MS;
    } finally {
      syncing = false;
    }
    if (wish && !failing.value) wait = 0;
    timer = setTimeout(() => void exchange(), Math.max(0, wait - (performance.now() - started)));
  }

  /** Where to go on from: the steps taken since `sent` are kept, unless the map changed or they now lead into water. */
  function settled(sent: LootPoint | null, reply: LootBox): LootPoint {
    if (reply.terrain) terrain.value = reply.terrain;
    if (reply.terrain || !sent || !at) return reply.me;
    const next = corrected(at, sent, reply.me);
    return terrain.value && !canStand(terrain.value, next) ? reply.me : next;
  }

  function press(event: PointerEvent) {
    if (pointer !== null) return;
    pointer = event.pointerId;
    const card = (event.target as HTMLElement).closest<HTMLElement>("[data-card]");
    tapped = card ? Number(card.dataset.card) : null;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    stick.value = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
  }
  function drag(event: PointerEvent) {
    if (event.pointerId !== pointer || !stick.value) return;
    stick.value = { ...stick.value, dx: event.clientX - stick.value.x, dy: event.clientY - stick.value.y };
  }
  function release(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    if (event.type === "pointerup" && stick.value && Math.hypot(stick.value.dx, stick.value.dy) < TAP_PIXELS) pickUp(tapped);
    pointer = null;
    stick.value = null;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // A focused button keeps its own Space and Enter.
    if ((event.code === "Space" || event.code === "Enter") && !(event.target as HTMLElement).closest("button")) {
      event.preventDefault();
      if (!event.repeat) pickUp(near.value);
      return;
    }
    const number = Number(/^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1]);
    const choice = choices.value[number - 1];
    if (choice?.state === "free" && swapFor.value === null && !event.repeat) return pickUp(choice.id, true);
    if (!isWalkKey(event.code)) return;
    event.preventDefault();
    held.add(event.code);
  }
  const onKeyUp = (event: KeyboardEvent) => held.delete(event.code);
  // A key let go while another window has focus is never heard about.
  const letGo = () => held.clear();

  onMounted(() => {
    alive = true;
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", letGo);
    lastFrame = performance.now();
    frame = requestAnimationFrame(step);
    void exchange();
  });
  onBeforeUnmount(() => {
    alive = false;
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", letGo);
    cancelAnimationFrame(frame);
    if (timer) clearTimeout(timer);
    if (noticeTimer) clearTimeout(noticeTimer);
  });

  return { box, terrain, stick, failing, near, nearCard, nearTower, choices, swapFor, notice, pickUp, letDrop, press, drag, release };
}
