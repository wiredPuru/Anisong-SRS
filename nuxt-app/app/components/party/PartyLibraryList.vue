<script setup lang="ts">
import type { LibraryGroupRow, LibrarySongRow, LibraryView } from "~/composables/usePartyLibraryList";
import type { QueuePosition } from "~/composables/usePartyQueueAdd";
import { animeCardsSearchPath, artistLinkPath } from "~/utils/deckLinks";

const props = defineProps<{
  view: LibraryView;
  groups: LibraryGroupRow[];
  songs: LibrarySongRow[];
  loading: boolean;
  failed: boolean;
  searched: boolean;
  busy: boolean;
  currentId: number | null;
  upcomingIds: Set<number>;
  downloads: Record<number, string>;
  isTicked: (type: LibraryView, id: number) => boolean;
}>();
const emit = defineEmits<{
  open: [row: LibraryGroupRow];
  addGroup: [row: LibraryGroupRow, position: QueuePosition];
  addSong: [row: LibrarySongRow, position: QueuePosition];
  tick: [type: LibraryView, id: number, label: string];
  download: [cardId: number];
  more: [];
  retry: [];
}>();

const LOAD_AHEAD_PX = 400;
const EMPTY: Record<LibraryView, string> = {
  artist: "No artists in your library yet.",
  anime: "No anime in your library yet.",
  created: "No decks with songs in them yet.",
  songs: "No songs here yet.",
};

const isEmpty = computed(() => !props.groups.length && !props.songs.length);

function onScroll(event: Event) {
  const list = event.target as HTMLElement;
  if (list.scrollHeight - list.scrollTop - list.clientHeight < LOAD_AHEAD_PX) emit("more");
}
</script>

<template>
  <div class="list" @scroll.passive="onScroll">
    <ul v-if="!isEmpty" class="rows">
      <li v-for="row in groups" :key="row.id" class="row" :class="{ ticked: isTicked(view, row.id) }">
        <input type="checkbox" class="tick" :checked="isTicked(view, row.id)" :aria-label="`Tick ${row.label}`" @change="emit('tick', view, row.id, row.label)" />
        <button type="button" class="open" @click="emit('open', row)">
          <CoverArt class="cover" :src="row.coverUrl" :label="row.label" :seed="row.id" />
          <span class="text">
            <span class="name">{{ row.label }}</span>
            <span class="detail"><template v-if="row.sublabel">{{ row.sublabel }} &middot; </template>{{ row.cardCount }} song{{ row.cardCount === 1 ? "" : "s" }}</span>
          </span>
        </button>
        <span class="actions">
          <button type="button" class="add" :disabled="busy" :aria-label="`Cue ${row.label} next`" @click="emit('addGroup', row, 'next')">Cue next</button>
          <button type="button" class="add" :disabled="busy" :aria-label="`Add all of ${row.label}`" @click="emit('addGroup', row, 'end')">Add all</button>
        </span>
      </li>
      <li v-for="row in songs" :key="row.cardId" class="row" :class="{ ticked: isTicked('songs', row.cardId) }">
        <input type="checkbox" class="tick" :checked="isTicked('songs', row.cardId)" :aria-label="`Tick ${row.songTitle}`" @change="emit('tick', 'songs', row.cardId, row.songTitle)" />
        <CoverArt class="cover" :src="row.coverUrl" :label="row.animeTitle" :seed="row.cardId" />
        <span class="text">
          <span class="name">{{ row.songTitle }}</span>
          <span class="detail">
            <PartyMainAppLink :path="animeCardsSearchPath(row.animeTitle)" :label="row.animeTitle">{{ row.animeTitle }}</PartyMainAppLink>
            &middot;
            <PartyMainAppLink :path="artistLinkPath(null, row.artistName)" :label="row.artistName">{{ row.artistName }}</PartyMainAppLink>
            &middot; {{ formatThemeSlotLabel(row.themeSlot) }}
          </span>
          <PartyLibraryChips :downloaded="row.downloaded" :status="downloads[row.cardId]" @download="emit('download', row.cardId)" />
        </span>
        <span v-if="currentId === row.cardId" class="queued">Playing now</span>
        <span v-else class="actions">
          <span v-if="upcomingIds.has(row.cardId)" class="queued">In queue</span>
          <button type="button" class="add" :disabled="busy" :aria-label="`Cue ${row.songTitle} next`" @click="emit('addSong', row, 'next')">Cue next</button>
          <button type="button" class="add" :disabled="busy" :aria-label="`Add ${row.songTitle}`" @click="emit('addSong', row, 'end')">Add</button>
        </span>
      </li>
    </ul>
    <p v-if="failed" class="message" role="alert">
      Couldn't load your library.
      <button type="button" class="add" @click="emit('retry')">Try again</button>
    </p>
    <p v-else-if="loading" class="message">Loading...</p>
    <p v-else-if="isEmpty" class="message">{{ searched ? "Nothing matches that." : EMPTY[view] }}</p>
  </div>
</template>

<style scoped>
.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
}

.row.ticked {
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}

.tick {
  flex: none;
  width: 18px;
  height: 18px;
  margin: 0;
  cursor: pointer;
}

.open {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.open:hover .name {
  color: var(--accent);
}

.cover {
  flex: none;
  width: 40px;
  height: 54px;
  border-radius: var(--radius-xs);
}

.text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.name,
.detail {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name {
  font-weight: 700;
}

.detail {
  color: var(--muted);
  font-size: 13px;
}

.actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
}

.add {
  padding: 5px 12px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.add:hover {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
}

.add:disabled {
  opacity: 0.4;
  cursor: default;
}

.queued {
  flex: none;
  color: var(--faint);
  font-size: 13px;
}

.message {
  margin: 0;
  padding: 16px;
  color: var(--muted);
  font-size: 14px;
  text-align: center;
}

@media (max-width: 640px) {
  .row {
    flex-wrap: wrap;
    gap: 6px 10px;
  }

  .open,
  .text {
    flex-basis: calc(100% - 78px);
  }

  .open .text {
    flex-basis: 0;
  }

  .actions,
  .queued {
    margin-left: 78px;
  }

  .actions .queued {
    margin-left: 0;
  }
}
</style>
