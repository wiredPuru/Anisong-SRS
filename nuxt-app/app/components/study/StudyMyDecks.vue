<script setup lang="ts">
import type { MyDeck } from "~/composables/useMyDecks";
import { coverInitial, coverTint } from "~/utils/coverFallback";
import type { ScopePick } from "~/utils/scopePick";
import { describeSharedToday, otherDeckNames } from "~/utils/sharedToday";
import { countActiveFilters, readStoredFilters, STUDY_FILTERS_STORAGE_KEY } from "~/utils/studyFilters";

const { data, error, refresh } = await useMyDecks();
const decks = computed(() => data.value?.decks ?? []);
const all = computed(() => data.value?.all ?? { new: 0, learning: 0, review: 0 });
const allDue = computed(() => all.value.new + all.value.learning + all.value.review);
const allDone = computed(() => Boolean(data.value?.allDay && describeStudyDay(data.value.allDay).done));
const deckKey = ({ type, id }: Pick<MyDeck, "type" | "id">) => `${type}:${id}`;
const keyOf = (deck: MyDeck) => `${deckKey(deck)}:${deck.criterion}`;
const added = computed(() => decks.value.map(deckKey));
const gradingsOf = (deck: MyDeck) => decks.value.filter((entry) => deckKey(entry) === deckKey(deck)).map((entry) => entry.criterion);
const hasOwnGrading = computed(() => decks.value.some((deck) => !criterionCategories(deck.criterion).includes("title")));

const hasOwnSchedule = computed(() => decks.value.some((deck) => deck.ownSchedule));

const COUNT_COLUMNS = [
  { key: "new", label: "New" },
  { key: "learning", label: "Learning" },
  { key: "review", label: "Review" },
] as const;

const TYPE_LABELS = { artist: "Artist", anime: "Anime", created: "Created deck" } as const;

function describeDeck(deck: MyDeck): string {
  const cards = `${deck.cardCount} ${deck.cardCount === 1 ? "card" : "cards"}`;
  return `${TYPE_LABELS[deck.type]} · ${cards}`;
}

const { setting: browserAutoReveal } = useBrowserAutoReveal();
const autoRevealOf = (deck: MyDeck) => deck.autoReveal ?? browserAutoReveal.value;

function describeSettings(deck: MyDeck): string {
  const picture = deck.pictureStyle && `picture ${pictureStyleName(deck.pictureStyle)}`;
  const { mode, seconds } = autoRevealOf(deck);
  const reveal = mode !== "off" && `reveals after ${seconds}s`;
  return [`${deck.newCardsPerDay} new a day`, picture, deck.randomStart && "random start", reveal].filter(Boolean).join(" · ");
}

const openShared = ref<string | null>(null);
const toggleShared = (key: string) => (openShared.value = openShared.value === key ? null : key);

const brokenCovers = ref(new Set<string>());
const listRef = ref<HTMLElement | null>(null);
// A picture that failed before the page took over never reports its error.
onMounted(() => {
  for (const img of listRef.value?.querySelectorAll("img") ?? []) {
    if (img.complete && img.naturalWidth === 0) brokenCovers.value.add(img.getAttribute("src") ?? "");
  }
});
const actionError = ref<string | null>(null);
const removing = ref<string | null>(null);

async function add(pick: ScopePick) {
  if (pick.type === "all") return;
  actionError.value = null;
  try {
    await addToMyDecks(pick);
    await refresh();
  } catch (err) {
    actionError.value = extractErrorMessage(err, "Failed to add that deck.");
  }
}

async function remove(deck: MyDeck) {
  actionError.value = null;
  removing.value = keyOf(deck);
  try {
    await removeFromMyDecks(deck);
    await refresh();
  } catch (err) {
    actionError.value = extractErrorMessage(err, "Failed to remove that deck.");
  } finally {
    removing.value = null;
  }
}

// These counts ignore Study's saved filters, so say when a session will be shorter.
const activeFilters = ref(0);
onMounted(() => {
  try {
    activeFilters.value = countActiveFilters(readStoredFilters(localStorage.getItem(STUDY_FILTERS_STORAGE_KEY)));
  } catch {
    // Without storage nothing is saved, so no filter is on.
  }
});
</script>

<template>
  <main class="my-decks">
    <header class="my-decks-header">
      <h1>My decks</h1>
      <StudyScopePicker label="+ Add a deck" :scope="null" adding :added="added" @select="add" />
      <NuxtLink v-if="decks.length" to="/study?type=all" :class="['study-all', { done: allDone }]">{{ allDone ? "✓ Study all: done for today" : `Study all (${allDue})` }}</NuxtLink>
    </header>

    <div class="my-decks-body">
      <p v-if="actionError" class="action-error" role="alert">{{ actionError }}</p>
      <div v-if="error" class="state state-error">
        <MascotState pose="slump">Couldn't load your decks. Try refreshing.</MascotState>
      </div>
      <div v-else-if="!decks.length" class="state">
        <MascotState pose="point">
          <strong>Nothing to study yet</strong>
          <p>
            Add an artist, an anime or a deck of your own and its cards start coming up here, a few new ones a day.
            Everything else stays in your library.
          </p>
        </MascotState>
      </div>
      <template v-else>
        <div class="deck-row deck-head" aria-hidden="true">
          <div class="deck-main">
            <span class="deck-head-name">Deck</span>
            <span v-for="column in COUNT_COLUMNS" :key="column.key" class="deck-count">{{ column.label }}</span>
          </div>
          <div class="deck-side"><span>Graded on</span></div>
        </div>
        <ul ref="listRef" class="deck-list">
          <li v-for="deck in decks" :key="keyOf(deck)" class="deck-row">
            <NuxtLink :to="studyLink(deck)" class="deck-main">
              <NetworkImage
                v-if="deck.coverImageUrl && !brokenCovers.has(deck.coverImageUrl)"
                :src="deck.coverImageUrl"
                alt=""
                class="deck-cover"
                @error="brokenCovers.add(deck.coverImageUrl)"
              />
              <span v-else class="deck-cover deck-monogram" :style="{ '--tint': `var(${coverTint(deck.id)})` }" aria-hidden="true">{{ coverInitial(deck.label) }}</span>
              <span class="deck-text">
                <span class="deck-name">{{ deck.label }}</span>
                <small>{{ describeDeck(deck) }}</small>
                <StudyOwnScheduleTag v-if="deck.ownSchedule" />
                <span v-if="deck.dueBy.length > 1 && !deck.day" class="due-by">
                  <span v-for="part in deck.dueBy" :key="part.category" class="due-part">
                    {{ describeCriterion(part.category).track }}
                    <StudyDueCounts :counts="part.due" class="due-part-counts" />
                  </span>
                </span>
              </span>
              <StudyDayStatus v-if="deck.day" :day="deck.day" class="deck-day" />
              <template v-else>
                <span
                  v-for="column in COUNT_COLUMNS"
                  :key="column.key"
                  class="deck-count"
                  :class="[`count-${column.key}`, { none: deck.due[column.key] === 0 }]"
                  :aria-label="`${deck.due[column.key]} ${column.label.toLowerCase()}`"
                >{{ deck.due[column.key] }}</span>
              </template>
            </NuxtLink>
            <div class="deck-side">
              <span class="deck-summary">
                {{ describeCriterion(deck.criterion).chip }}
                <small>{{ describeSettings(deck) }}</small>
                <button
                  v-if="describeSharedToday(deck)"
                  type="button"
                  class="shared-btn"
                  :aria-expanded="openShared === keyOf(deck)"
                  @click="toggleShared(keyOf(deck))"
                >{{ describeSharedToday(deck) }}</button>
              </span>
              <StudyDeckSettings v-slot="{ close }" :deck-name="deck.label">
                <StudyDeckGrading :deck="deck" :in-use="gradingsOf(deck)" @changed="close(); refresh()" />
                <StudyDeckSchedule :deck="deck" @changed="refresh()" />
                <div class="setting">
                  <strong>While studying</strong>
                  <StudyDeckPicture :deck="deck" :deck-name="deck.label" :model-value="deck.pictureStyle" @changed="refresh()" />
                  <StudyDeckPlayback :deck="deck" :deck-name="deck.label" :random-start="deck.randomStart" :auto-reveal="autoRevealOf(deck)" @changed="refresh()" />
                </div>
                <div class="setting">
                  <strong>New cards</strong>
                  <DeckNewCardsControl :deck="deck" :deck-name="deck.label" :per-day="deck.newCardsPerDay" @saved="refresh()" />
                </div>
                <button
                  type="button"
                  class="remove-btn"
                  :disabled="removing === keyOf(deck)"
                  :aria-label="`Remove ${deck.label} from My decks`"
                  title="Its cards and their progress stay."
                  @click="remove(deck)"
                >
                  Remove from My decks
                </button>
              </StudyDeckSettings>
            </div>
            <div v-if="openShared === keyOf(deck) && describeSharedToday(deck)" class="shared-today">
              <p>A song counts once for all your decks, so starting it in one uses up a new card in the others.</p>
              <ul>
                <li v-for="song in deck.sharedToday" :key="song.cardId">
                  <strong>{{ song.songTitle }}</strong>
                  <span>{{ song.animeTitle }} · {{ formatThemeSlotLabel(song.themeSlot) }}</span>
                  <span>
                    <template v-if="deck.dueBy.length > 1">{{ song.parts.map((part) => describeCriterion(part).chip).join(", ") }} · </template>also in {{ otherDeckNames(deck.label, song).join(", ") }}
                  </span>
                </li>
              </ul>
            </div>
          </li>
        </ul>
        <p class="note">
          <strong>Songs in more than one deck:</strong> your progress on a song is shared. Answer its anime title in one deck and it comes back
          on the same day in every deck that asks for the title. Song name, artist and OP/ED number each keep a schedule of their own.
          To keep a deck apart from the others, open its gear and give it its own schedule.
        </p>
        <p v-if="hasOwnGrading" class="note">
          Study all asks for anime titles only. Open a deck to study its song names, artists or OP/ED numbers.
        </p>
        <p v-if="hasOwnSchedule" class="note">Study all leaves out decks with their own schedule. Open one to study it.</p>
        <p v-if="activeFilters" class="note">
          {{ activeFilters }} study {{ activeFilters === 1 ? "filter is" : "filters are" }} on, so a session may have fewer cards than this.
          Change that under Filters while studying.
        </p>
      </template>
    </div>
  </main>
</template>

<style scoped>
.my-decks {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.my-decks-header {
  position: relative;
  z-index: var(--z-chrome);
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  min-height: var(--header-height);
  padding: 14px 28px;
  background: var(--surface-sunken);
  border-bottom: 1px solid var(--border);
}

h1 {
  margin: 0;
  font: 400 19px/1 var(--font-display);
}

.study-all {
  margin-left: auto;
  padding: 10px 20px;
  border-radius: var(--radius-pill);
  background: var(--accent-fill, var(--accent));
  color: var(--accent-ink);
  font-weight: 700;
  text-decoration: none;
}

.study-all.done {
  border: 1px solid var(--pass);
  background: transparent;
  color: var(--pass);
}

.my-decks-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 24px 28px;
}

.my-decks-body > * {
  max-width: 1160px;
  margin-inline: auto;
}

.state {
  padding: 48px 16px;
  color: var(--muted);
  text-align: center;
}

.state strong {
  color: var(--text);
  font: 400 22px var(--font-display);
}

.state p {
  max-width: 440px;
  margin: 8px auto 0;
}

.state-error,
.action-error {
  color: var(--fail);
}

.deck-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0;
  list-style: none;
}

.deck-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  align-items: center;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
}

.deck-row:not(.deck-head):hover {
  border-color: var(--accent);
}

.deck-head {
  margin-bottom: 6px;
  border-color: transparent;
  background: none;
}

.deck-main {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) repeat(3, 72px);
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  color: var(--text);
  text-decoration: none;
}

.deck-head > * {
  padding-block: 0;
  color: var(--muted);
  font-size: 13px;
}

.deck-head-name {
  grid-column: span 2;
}

.deck-head .deck-count {
  font: inherit;
}

.deck-cover {
  width: 44px;
  height: 60px;
  border-radius: var(--radius-xs);
  object-fit: cover;
}

.deck-monogram {
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--tint) 22%, var(--surface-raised));
  color: var(--tint);
  font: 400 20px var(--font-display);
}

.deck-text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.deck-name {
  display: block;
  font-weight: 700;
}

.deck-text small {
  color: var(--muted);
}

.due-by {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;
  margin-top: 4px;
  color: var(--muted);
  font-size: 12px;
}

.due-part {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}

.due-part-counts {
  gap: 3px;
  font-size: 12px;
}

.deck-day {
  grid-column: span 3;
}

.deck-count {
  text-align: center;
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.count-new {
  color: var(--count-new);
}

.count-learning {
  color: var(--count-learning);
}

.count-review {
  color: var(--count-review);
}

.deck-count.none {
  color: var(--faint);
  font-weight: 400;
}

.deck-side {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
}

.deck-summary {
  min-width: 0;
  font-weight: 600;
}

.deck-summary small {
  display: block;
  color: var(--muted);
  font-weight: 400;
}

.shared-btn {
  padding: 2px 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: 500 13px/1.35 var(--font-sans);
  text-align: left;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.shared-today {
  grid-column: 1 / -1;
  padding: 10px 14px 12px;
  border-top: 1px solid var(--border);
  font-size: 14px;
}

.shared-today p {
  margin: 0 0 8px;
  color: var(--muted);
}

.shared-today ul {
  display: grid;
  gap: 6px;
  max-height: 260px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.shared-today li {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
}

.shared-today li span {
  color: var(--muted);
}

.setting {
  display: grid;
  gap: 8px;
}

.remove-btn {
  justify-self: start;
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--muted);
  font: 600 13px var(--font-sans);
  cursor: pointer;
}

.remove-btn:hover {
  border-color: var(--fail);
  color: var(--fail);
}

.note {
  margin-top: 14px;
  color: var(--muted);
  font-size: 14px;
}

.note strong {
  color: var(--text);
}

@media (max-width: 820px) {
  .deck-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .deck-head .deck-side {
    display: none;
  }

  .my-decks-header {
    gap: 10px;
    padding: 12px 16px;
  }

  .study-all {
    padding: 8px 14px;
  }

  .my-decks-body {
    flex: none;
    overflow: visible;
    padding: 16px;
  }

  .deck-main {
    grid-template-columns: 40px minmax(0, 1fr) repeat(3, 46px);
    gap: 8px;
  }

  .deck-head > * {
    font-size: 11px;
  }

  .deck-cover {
    width: 40px;
    height: 54px;
  }

  .deck-side {
    padding-top: 0;
  }
}
</style>
