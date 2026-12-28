import type { PartyLootPhase } from "./usePartyPlayer";
import { corrected, isWalkKey, keyDirection, stickDirection, walk, type LootPoint } from "~/utils/partyLootWalk";

// Hand-kept copy of the server's LootPhoneView (server/utils/partyLoot.ts).
export interface LootWalker extends LootPoint {
  id: number;
  away: boolean;
  name: string;
}
export interface LootBox {
  phase: PartyLootPhase;
  size: number;
  speed: number;
  me: LootPoint;
  players: LootWalker[];
}

/** Tells the server where this player has walked to; null while there is no box. */
export type LootSync = (target: LootPoint | null) => Promise<LootBox | null>;

const SYNC_MS = 125;
const RETRY_MS = 700;
/** Longer than any frame; a tab coming back must not leap across the box. */
const MAX_STEP_SECONDS = 0.1;
export const STICK_RADIUS = 56;

/** Walks this player around the box: moves at once here, and lets the server correct it. */
export function usePartyLootWalk(sync: LootSync, onMove: (at: LootPoint) => void) {
  const box = shallowRef<LootBox | null>(null);
  const stick = ref<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const failing = ref(false);
  const held = new Set<string>();
  let at: LootPoint | null = null;
  let pointer: number | null = null;
  let alive = false;
  let frame = 0;
  let lastFrame = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function step(time: number) {
    const seconds = Math.min(MAX_STEP_SECONDS, (time - lastFrame) / 1000);
    lastFrame = time;
    if (at && box.value && box.value.phase !== "over") {
      const { speed, size } = box.value;
      at = walk(at, stick.value ? stickDirection(stick.value.dx, stick.value.dy, STICK_RADIUS) : keyDirection(held), speed, seconds, size);
    }
    if (at) onMove(at);
    frame = requestAnimationFrame(step);
  }

  async function exchange() {
    const started = performance.now();
    const sent = at;
    let wait = SYNC_MS;
    try {
      const reply = await sync(sent);
      if (!alive) return;
      failing.value = false;
      box.value = reply;
      at = reply && (sent && at ? corrected(at, sent, reply.me) : reply.me);
    } catch {
      if (!alive) return;
      failing.value = true;
      wait = RETRY_MS;
    }
    timer = setTimeout(() => void exchange(), Math.max(0, wait - (performance.now() - started)));
  }

  function press(event: PointerEvent) {
    if (pointer !== null) return;
    pointer = event.pointerId;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    stick.value = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
  }
  function drag(event: PointerEvent) {
    if (event.pointerId !== pointer || !stick.value) return;
    stick.value = { ...stick.value, dx: event.clientX - stick.value.x, dy: event.clientY - stick.value.y };
  }
  function release(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    stick.value = null;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!isWalkKey(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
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
  });

  return { box, stick, failing, press, drag, release };
}
