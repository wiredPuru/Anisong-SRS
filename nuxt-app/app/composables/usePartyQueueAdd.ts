import type { PartyHostState } from "~/composables/usePartyHost";
import type { DeckScopeType } from "~/utils/scopePick";

export type QueuePosition = "next" | "end";
type Placed = { loaded?: number; moved?: number };

function placedNote(label: string, loaded: number, moved: number, position: QueuePosition): string {
  const total = loaded + moved;
  if (!total) return "Nothing to add: that's the song playing now, or it has no playable clip.";
  const what = total === 1 ? `"${label}"` : `${total} songs from "${label}"`;
  if (position === "next") return `${what} cued next.`;
  if (!loaded) return `${what} moved to the end.`;
  if (!moved) return `${what} added to the end.`;
  return `${what} at the end (${moved} moved, ${loaded} added).`;
}

/** Adding library songs to the running queue, and saving their clips, for any host panel list. */
export function usePartyQueueAdd(state: () => PartyHostState) {
  const busy = ref(false);
  const note = ref<string | null>(null);

  // Songs still to come can be moved; the one on screen stays where it is.
  const upcomingIds = computed(() => new Set(state().queue.slice(state().index + 1).map((item) => item.cardId)));
  const currentId = computed(() => state().queue[state().index]?.cardId ?? null);

  async function place(label: string, position: QueuePosition, send: () => Promise<Placed>) {
    if (busy.value) return;
    busy.value = true;
    note.value = null;
    try {
      const res = await send();
      note.value = placedNote(label, res.loaded ?? 0, res.moved ?? 0, position);
    } catch {
      note.value = "That didn't go through.";
    } finally {
      busy.value = false;
    }
  }

  // The server places the songs in one step, moving any already waiting.
  async function addCards(cardIds: number[], position: QueuePosition, label: string) {
    if (!cardIds.length) return;
    await place(label, position, () =>
      $fetch<Placed>("/api/party/host/command", { method: "POST", body: { type: "load", cardIds, append: true, position } }),
    );
  }

  async function addGroup(type: DeckScopeType, row: { id: number; label: string }, position: QueuePosition) {
    try {
      const preview = await $fetch<{ cardIds: number[] }>("/api/party/host/queue-preview", {
        method: "POST",
        body: { scope: { type, id: row.id }, shuffle: false },
      });
      await addCards(preview.cardIds, position, row.label);
    } catch {
      note.value = "Couldn't load that list.";
    }
  }

  // Per card: "running" while saving, else the last error.
  const downloads = ref<Record<number, string>>({});
  async function downloadCard(cardId: number, onSaved: (cardId: number) => void) {
    if (downloads.value[cardId] === "running") return;
    downloads.value = { ...downloads.value, [cardId]: "running" };
    try {
      await $fetch("/api/party/host/download", { method: "POST", body: { cardId } });
      onSaved(cardId);
      const { [cardId]: _done, ...rest } = downloads.value;
      downloads.value = rest;
    } catch (error) {
      const message = (error as { data?: { statusMessage?: string } }).data?.statusMessage;
      downloads.value = { ...downloads.value, [cardId]: message ?? "Couldn't download that." };
    }
  }

  return { busy, note, upcomingIds, currentId, place, addCards, addGroup, downloads, downloadCard };
}
