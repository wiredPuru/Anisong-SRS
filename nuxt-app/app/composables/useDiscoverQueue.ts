import { computed, onScopeDispose, ref, watch, type ComputedRef, type Ref, type ShallowRef } from "vue";
import { extractErrorMessage } from "./useApiError";
import type { ClipSource } from "../utils/clipSource";
import { DISCOVER_AHEAD, DISCOVER_MAX_UPCOMING, discoverSongOf, type DiscoverSong } from "../utils/discover";
import type { PartyDifficulties } from "../utils/endlessDifficulties";
import { appendDeckTracks, currentListenEntry, dropUpcomingDeck, upcomingDeckEntries, type ListenRequestQueue } from "../utils/listenRequestQueue";
import { catalogListenTrack, listenTrackUnavailableReason } from "../utils/listenRequests";

/** Keeps new songs waiting behind the one playing, for as long as Listen is on Discover. */
export function useDiscoverQueue(options: {
  active: ComputedRef<boolean>;
  queue: ShallowRef<ListenRequestQueue>;
  difficulties: Ref<PartyDifficulties>;
  clipSource: ComputedRef<ClipSource>;
  canUseRemote: Ref<boolean>;
  /** A song arrived while nothing was playing. */
  onStarted: () => void;
}) {
  const { active, queue, difficulties, clipSource } = options;
  const error = ref<string | null>(null);
  const exhausted = ref(false);
  // Entries already reported; an entry id is never reused within a queue.
  const heard = new Set<number>();
  let token = 0;
  let fetching = false;

  /** Discover's clips are all AnisongDB's. */
  const blocked = computed<"offline" | "clipSource" | null>(() => {
    if (!active.value) return null;
    if (!options.canUseRemote.value) return "offline";
    return clipSource.value === "animethemes" ? "clipSource" : null;
  });

  // Unheard songs, skipped ones included, so none of them comes straight back.
  const unheard = () => queue.value.entries
    .filter((entry) => !heard.has(entry.entryId))
    .map(discoverSongOf)
    .filter((song) => song !== null)
    .slice(-DISCOVER_MAX_UPCOMING);

  async function topUp() {
    if (import.meta.server || !active.value || blocked.value || fetching) return;
    if (upcomingDeckEntries(queue.value).length >= DISCOVER_AHEAD) return;
    const mine = ++token;
    fetching = true;
    error.value = null;
    exhausted.value = false;
    try {
      const { songs } = await $fetch<{ songs: DiscoverSong[] }>("/api/listen/discover/next", {
        method: "POST",
        body: { difficulties: difficulties.value, upcoming: unheard() },
      });
      if (mine !== token) return;
      fetching = false;
      const tracks = songs.map(catalogListenTrack).filter((track) => !listenTrackUnavailableReason(track, clipSource.value));
      const wasIdle = currentListenEntry(queue.value) === null;
      const next = appendDeckTracks(queue.value, tracks);
      exhausted.value = next === queue.value;
      queue.value = next;
      if (wasIdle && !exhausted.value) options.onStarted();
    } catch (err) {
      if (mine !== token) return;
      fetching = false;
      error.value = extractErrorMessage(err, "Couldn't find new songs.");
    }
  }

  function forget() {
    token += 1;
    fetching = false;
    error.value = null;
    exhausted.value = false;
  }

  /** Starts over on the emptied queue. */
  function restart() {
    forget();
    heard.clear();
    void topUp();
  }

  /** Saves the current song as heard, once it really plays. */
  function markPlaying() {
    const entry = currentListenEntry(queue.value);
    const song = discoverSongOf(entry);
    if (!entry || !song || heard.has(entry.entryId)) return;
    heard.add(entry.entryId);
    // Unsaved, it can only come round again sooner.
    $fetch("/api/listen/discover/played", { method: "POST", body: { song } }).catch(() => {});
  }

  watch(queue, () => void topUp());
  watch(blocked, (now) => { if (now) forget(); else void topUp(); });
  watch(difficulties, () => {
    if (!active.value) return;
    forget();
    queue.value = dropUpcomingDeck(queue.value);
    void topUp();
  }, { deep: true });
  watch(active, (on) => { if (!on) forget(); }, { flush: "sync" });
  onScopeDispose(() => { token += 1; });

  return { active, blocked, error, exhausted, restart, retry: topUp, markPlaying };
}
