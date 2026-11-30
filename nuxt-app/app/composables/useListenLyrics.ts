import type { Ref } from "vue";
import {
  activeLyricIndex,
  lyricsFetchLength,
  parseLyricsLanguages,
  parseLyricsPlacement,
  shouldKeepLyrics,
  toggleLyricsLanguage,
  type LyricsBandState,
  type LyricsLanguages,
  type LyricsPlacement,
  type LyricsReply,
} from "~/utils/listenLyrics";

export type ListenMediaTime = { currentTime: number; duration: number | null };

const ENABLED_KEY = "gaqSrs:listenLyrics";
const LANGUAGES_KEY = "gaqSrs:listenLyricsLang";
const PLACEMENT_KEY = "gaqSrs:listenLyricsPlace";
const LENGTH_POLL_MS = 250;

interface ListenLyricsOptions {
  cardId: Ref<number | null>;
  songId: Ref<number | null>;
  presentationKey: Ref<number>;
  clock: (cardId: number) => ListenMediaTime | null;
  // A flip card covering the band; the clock stops while it is up.
  covered: Ref<boolean>;
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered without storage; the choice still holds for this visit.
  }
}

export function useListenLyrics(options: ListenLyricsOptions) {
  const enabled = ref(false);
  const languages = ref<LyricsLanguages>(parseLyricsLanguages(null));
  const placement = ref<LyricsPlacement>("band");
  const state = shallowRef<LyricsBandState>({ kind: "loading" });
  // One answer per song per visit, so going back to a song does not ask again.
  const kept = new Map<number, LyricsReply>();
  let token = 0;
  let lengthTimer: ReturnType<typeof setInterval> | null = null;

  onMounted(() => {
    try {
      enabled.value = localStorage.getItem(ENABLED_KEY) === "1";
      languages.value = parseLyricsLanguages(localStorage.getItem(LANGUAGES_KEY));
      placement.value = parseLyricsPlacement(localStorage.getItem(PLACEMENT_KEY));
    } catch {
      // Defaults for this visit.
    }
  });

  function stopWaiting() {
    if (lengthTimer !== null) clearInterval(lengthTimer);
    lengthTimer = null;
  }

  async function request(songId: number, mine: number, duration: number | null) {
    try {
      const query: Record<string, string> = { songId: String(songId) };
      if (duration !== null) query.duration = duration.toFixed(2);
      const reply = await $fetch<LyricsReply>("/api/lyrics", { query });
      if (mine !== token) return;
      if (shouldKeepLyrics(reply)) kept.set(songId, reply);
      state.value = { kind: "reply", reply };
    } catch {
      if (mine === token) state.value = { kind: "failed" };
    }
  }

  function load(force = false) {
    stopWaiting();
    const mine = ++token;
    const cardId = options.cardId.value;
    const songId = options.songId.value;
    if (!enabled.value || cardId === null) return;
    if (songId === null) {
      state.value = { kind: "catalog" };
      return;
    }
    if (force) kept.delete(songId);
    const known = kept.get(songId);
    if (known) {
      state.value = { kind: "reply", reply: known };
      return;
    }
    state.value = { kind: "loading" };
    const started = Date.now();
    const attempt = () => {
      const length = lyricsFetchLength(options.clock(cardId)?.duration ?? null, Date.now() - started);
      if (length === "wait") return;
      stopWaiting();
      void request(songId, mine, length);
    };
    lengthTimer = setInterval(attempt, LENGTH_POLL_MS);
    attempt();
  }

  watch([enabled, options.presentationKey, options.songId, options.cardId], () => load());
  onUnmounted(() => {
    stopWaiting();
    token++;
  });

  function toggle() {
    enabled.value = !enabled.value;
    store(ENABLED_KEY, enabled.value ? "1" : "0");
  }

  function toggleLanguage(key: keyof LyricsLanguages) {
    languages.value = toggleLyricsLanguage(languages.value, key);
    store(LANGUAGES_KEY, JSON.stringify(languages.value));
  }

  function setPlacement(next: LyricsPlacement) {
    placement.value = next;
    store(PLACEMENT_KEY, next);
  }

  const reply = computed(() => (state.value.kind === "reply" ? state.value.reply : null));

  const activeIndex = ref(-1);
  const pageHidden = ref(false);
  let frame: number | null = null;
  const ticking = computed(() => enabled.value && !options.covered.value && !pageHidden.value && reply.value?.status === "synced");

  function tick() {
    frame = null;
    if (!ticking.value) return;
    // Keep looping through a moment with no song (the playlist ending, then
    // Play again), since nothing the watcher sees changes when it comes back.
    const current = reply.value;
    const cardId = options.cardId.value;
    const time = current && cardId !== null ? options.clock(cardId) : null;
    if (current && time) {
      const index = activeLyricIndex(current.lines, time.currentTime * 1000, current.offsetMs);
      // Only a change re-renders; the loop itself runs every frame.
      if (index !== activeIndex.value) activeIndex.value = index;
    }
    frame = requestAnimationFrame(tick);
  }

  function stopTicking() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }

  watch(ticking, (on) => {
    stopTicking();
    if (on) frame = requestAnimationFrame(tick);
  });
  watch([reply, options.presentationKey], () => {
    activeIndex.value = -1;
  });

  function onVisibility() {
    pageHidden.value = document.hidden;
  }
  onMounted(() => document.addEventListener("visibilitychange", onVisibility));
  onUnmounted(() => {
    stopTicking();
    document.removeEventListener("visibilitychange", onVisibility);
  });

  // 129c swaps in another version or offset through here.
  function setReply(next: LyricsReply) {
    if (shouldKeepLyrics(next)) kept.set(next.songId, next);
    if (next.songId === options.songId.value) state.value = { kind: "reply", reply: next };
  }

  return {
    enabled,
    languages,
    placement,
    state,
    reply,
    activeIndex,
    toggle,
    toggleLanguage,
    setPlacement,
    setReply,
    retry: () => load(true),
  };
}
