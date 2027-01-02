<script setup lang="ts">
import type { ClipSource } from "~/utils/clipSource";
import type { AudioFirstStyle } from "~/utils/audioFirst";

interface CardWithDetails {
  id: number;
  songId: number;
  localVideoPath: string | null;
  localAudioPath: string | null;
  animethemesVideoUrl: string | null;
  animethemesAudioUrl: string | null;
  notes: string | null;
  // Optional: /stats opens this modal with a card copy that does not carry it.
  audioFirst?: boolean;
  audioFirstStyle?: AudioFirstStyle;
  playsAsAudio?: boolean;
  box: number;
  nextReviewAt: string;
  createdAt: string;
  songTitle: string;
  songTitleNative: string;
  themeSlot: string;
  artistId: number;
  artistName: string;
  animeId: number;
  animeAniListId: number;
  // Optional: /decks and /stats open this modal with their own card copies,
  // which do not carry the link slugs.
  animeAnimethemesSlug?: string | null;
  animethemesVideoSlug?: string | null;
  animeTitleEnglish: string;
  animeTitleRomaji: string;
  animeTitleNative: string;
  animeCoverImageUrl: string | null;
  // Optional: /cards, /decks and /stats pass their own hand-kept card copies.
  animeYear?: number | null;
  animeStudios?: string[];
  animeTags?: { name: string; rank: number }[];
}

interface ManualDeck {
  id: number;
  name: string;
}

const props = defineProps<{
  card: CardWithDetails | null;
  open: boolean;
  editOnly?: boolean;
  hasDefaultDownloadFolder?: boolean;
  audioOnly?: boolean;
  autoDownload?: boolean;
  clipSource?: ClipSource;
}>();
const emit = defineEmits<{ close: []; updated: [card: CardWithDetails] }>();

function onLocalPathUpdated({ kind, localPath }: { kind: "video" | "audio"; localPath: string }) {
  if (!props.card) return;
  emit("updated", {
    ...props.card,
    ...(kind === "video" ? { localVideoPath: localPath } : { localAudioPath: localPath }),
  });
}

function onSourceSwitched({ videoUrl, audioUrl }: { videoUrl: string | null; audioUrl: string | null }) {
  if (props.card) emit("updated", { ...props.card, animethemesVideoUrl: videoUrl, animethemesAudioUrl: audioUrl });
}

function onLocalPathCleared({ kind }: { kind: "video" | "audio" }) {
  if (!props.card) return;
  emit("updated", {
    ...props.card,
    ...(kind === "video" ? { localVideoPath: null } : { localAudioPath: null }),
  });
}

const { isTypingTarget } = useHotkeyGuard();

const sourceLinks = computed(() =>
  props.card
    ? buildSourceLinks({
        animeAniListId: props.card.animeAniListId,
        animeAnimethemesSlug: props.card.animeAnimethemesSlug ?? null,
        animethemesVideoSlug: props.card.animethemesVideoSlug ?? null,
      })
    : [],
);

const immersive = ref(false);

function onKeydown(event: KeyboardEvent) {
  if (props.editOnly) {
    if (event.key === "Escape") requestClose();
    return;
  }
  if (isTypingTarget(event)) return;
  if (event.key === "Escape") {
    // Two-step: StudyMediaPlayer's own Escape handling collapses immersive
    // first (v-model:immersive below); only close once that's already off,
    // so this handler and that one don't both fire the same keypress.
    if (immersive.value) return;
    emit("close");
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));

const { enabled: ambientMode, refresh: refreshAmbient, setEnabled: setAmbientMode } = useAmbientPreference();
onMounted(refreshAmbient);

const { setAmbientGlass } = useAmbientGlass();
watch(
  () => ambientMode.value && props.open,
  (active) => { if (!props.editOnly) setAmbientGlass(active); },
  { immediate: true },
);

function toggleAmbient() {
  setAmbientMode(!ambientMode.value);
}

const editing = ref(false);
const editSongTitle = ref("");
const editThemeSlot = ref("");
const editArtistMode = ref<"rename" | "reassign">("rename");
const editArtistName = ref("");
const editVideoPath = ref("");
const editAudioPath = ref("");
const editNotes = ref("");
const editSaving = ref(false);
const editError = ref<string | null>(null);
const togglingAudioFirst = ref(false);

// Saves at once, like deck membership, rather than waiting for Save.
async function toggleAudioFirst() {
  const target = props.card;
  if (!target || target.audioFirst === undefined) return;
  const audioFirst = !target.audioFirst;
  editError.value = null;
  togglingAudioFirst.value = true;
  try {
    await $fetch("/api/cards/audio-first", { method: "POST", body: { ids: [target.id], audioFirst } });
    emit("updated", { ...target, audioFirst });
  } catch (err) {
    editError.value = extractErrorMessage(err, "Failed to update the card.");
  } finally {
    togglingAudioFirst.value = false;
  }
}
const clearingVideo = ref(false);
const clearingAudio = ref(false);

const manualDecks = ref<ManualDeck[]>([]);
const cardMemberships = ref<Record<number, number[]>>({});
const togglingMembership = reactive<Record<string, boolean>>({});
const deckToggleError = ref<string | null>(null);
const loadingDecks = ref(false);
const editBusy = computed(() => editSaving.value || clearingVideo.value || clearingAudio.value
  || loadingDecks.value || Object.values(togglingMembership).some(Boolean));
const editorPanel = ref<HTMLElement | null>(null);
let returnFocus: HTMLElement | null = null;
onMounted(() => { if (props.editOnly && document.activeElement instanceof HTMLElement) returnFocus = document.activeElement; });
onUnmounted(() => { if (props.editOnly && returnFocus?.isConnected) returnFocus.focus(); });

function onPanelKeydown(event: KeyboardEvent) {
  if (!props.editOnly) return;
  event.stopPropagation();
  if (event.key === "Escape") { event.preventDefault(); requestClose(); }
  if (event.key !== "Tab") return;
  const controls = editorPanel.value?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href]');
  const first = controls?.[0];
  const last = controls?.[controls.length - 1];
  if (!first) { event.preventDefault(); return; }
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
}

function requestClose() {
  if (props.editOnly && editBusy.value) return;
  emit("close");
}

async function loadDeckData() {
  loadingDecks.value = true;
  deckToggleError.value = null;
  try {
    const [decksResult, membershipsResult] = await Promise.all([
      $fetch<{ decks: ManualDeck[] }>("/api/decks", { query: { type: "created" } }),
      $fetch<{ memberships: Record<number, number[]> }>("/api/decks/memberships"),
    ]);
    manualDecks.value = decksResult.decks;
    cardMemberships.value = membershipsResult.memberships;
  } catch (err) {
    deckToggleError.value = extractErrorMessage(err, "Failed to load decks.");
  } finally {
    loadingDecks.value = false;
  }
}

async function toggleDeckMembership(deckId: number, checked: boolean) {
  if (!props.card) return;
  const cardId = props.card.id;
  const key = `${cardId}-${deckId}`;
  deckToggleError.value = null;
  togglingMembership[key] = true;
  try {
    await $fetch("/api/decks/cards", {
      method: checked ? "POST" : "DELETE",
      body: { deckId, cardId },
    });
    const membershipsResult = await $fetch<{ memberships: Record<number, number[]> }>("/api/decks/memberships");
    cardMemberships.value = membershipsResult.memberships;
  } catch (err) {
    deckToggleError.value = extractErrorMessage(err, "Failed to update deck membership.");
  } finally {
    togglingMembership[key] = false;
  }
}

function startEdit() {
  if (!props.card) return;
  editSongTitle.value = props.card.songTitle;
  editThemeSlot.value = props.card.themeSlot;
  editArtistMode.value = "rename";
  editArtistName.value = props.card.artistName;
  editVideoPath.value = props.card.localVideoPath ?? "";
  editAudioPath.value = props.card.localAudioPath ?? "";
  editNotes.value = props.card.notes ?? "";
  editError.value = null;
  editing.value = true;
  loadDeckData();
  if (props.editOnly) nextTick(() => editorPanel.value?.querySelector("input")?.focus());
}

function cancelEdit() {
  editing.value = false;
  editError.value = null;
  if (props.editOnly) requestClose();
}

async function saveEdit() {
  if (!props.card || (props.editOnly && editBusy.value)) return;
  editError.value = null;
  editSaving.value = true;
  try {
    const result = await $fetch<{ card: CardWithDetails }>("/api/cards", {
      method: "PATCH",
      body: {
        id: props.card.id,
        songTitle: editSongTitle.value,
        themeSlot: editThemeSlot.value,
        artistMode: editArtistMode.value,
        artistName: editArtistName.value,
        localVideoPath: editVideoPath.value.trim() === "" ? null : editVideoPath.value.trim(),
        localAudioPath: editAudioPath.value.trim() === "" ? null : editAudioPath.value.trim(),
        notes: editNotes.value.trim() === "" ? null : editNotes.value.trim(),
      },
    });
    editing.value = false;
    emit("updated", result.card);
    if (props.editOnly) emit("close");
  } catch (err) {
    editError.value = extractErrorMessage(err, "Failed to update card.");
  } finally {
    editSaving.value = false;
  }
}

async function clearLocalPath(kind: "video" | "audio") {
  if (!props.card) return;
  editError.value = null;
  const busyRef = kind === "video" ? clearingVideo : clearingAudio;
  busyRef.value = true;
  try {
    const body =
      kind === "video" ? { id: props.card.id, localVideoPath: null } : { id: props.card.id, localAudioPath: null };
    const result = await $fetch<{ card: CardWithDetails }>("/api/cards", { method: "PATCH", body });
    if (kind === "video") editVideoPath.value = "";
    else editAudioPath.value = "";
    emit("updated", result.card);
  } catch (err) {
    editError.value = extractErrorMessage(err, "Failed to clear local file.");
  } finally {
    busyRef.value = false;
  }
}

watch(
  [() => props.card?.id, () => props.open],
  () => {
    editing.value = false;
    editError.value = null;
    immersive.value = false;
    if (props.editOnly && props.open && props.card) startEdit();
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="open && card" class="backdrop" @click.self="requestClose">
    <div ref="editorPanel" class="panel" :class="{ 'ambient-glass': ambientMode && !editOnly, immersive }"
      :role="editOnly ? 'dialog' : undefined" :aria-modal="editOnly ? true : undefined"
      :aria-label="editOnly ? 'Edit card' : undefined" @keydown="onPanelKeydown">
      <button
        v-if="!editOnly"
        type="button"
        class="ambient-btn"
        :class="{ active: ambientMode }"
        :aria-label="ambientMode ? 'Turn off ambient glow' : 'Turn on ambient glow'"
        @click="toggleAmbient"
      >
        ✨
      </button>
      <button type="button" class="close-btn" aria-label="Close" :disabled="editOnly && editBusy" @click="requestClose">✕</button>
      <h2 v-if="editOnly" class="edit-title">Edit card</h2>
      <StudyMediaPlayer
        v-if="!editOnly"
        :card="card"
        :ambient="ambientMode"
        :allow-expand="!editing"
        :has-default-download-folder="hasDefaultDownloadFolder"
        :audio-only="audioOnly"
        :auto-download="autoDownload"
        :clip-source="clipSource"
        v-model:immersive="immersive"
        @local-path-updated="onLocalPathUpdated"
        @local-path-cleared="onLocalPathCleared"
        can-switch-source
        @source-switched="onSourceSwitched"
        @always-audio="emit('updated', { ...card, playsAsAudio: true })"
      />

      <form v-if="editing" class="edit-form" @submit.prevent="saveEdit">
        <label class="field">
          <span class="field-label">Song title</span>
          <input v-model="editSongTitle" type="text" :disabled="editSaving" />
        </label>
        <label class="field">
          <span class="field-label">Theme slot</span>
          <input v-model="editThemeSlot" type="text" :disabled="editSaving" />
        </label>

        <div class="field">
          <span class="field-label">Artist</span>
          <div class="artist-mode-row">
            <label class="radio-row">
              <input v-model="editArtistMode" type="radio" value="rename" :disabled="editSaving" />
              Rename this artist everywhere
            </label>
            <label class="radio-row">
              <input v-model="editArtistMode" type="radio" value="reassign" :disabled="editSaving" />
              Use a different artist
            </label>
          </div>
          <input
            v-model="editArtistName"
            type="text"
            :placeholder="editArtistMode === 'rename' ? 'New name for this artist' : 'Existing or new artist name'"
            :disabled="editSaving"
          />
        </div>

        <label class="field">
          <span class="field-label">Local video path</span>
          <div class="path-row">
            <input v-model="editVideoPath" type="text" placeholder="Blank to clear" :disabled="editSaving" />
            <button
              type="button"
              class="clear-btn"
              :disabled="!card.localVideoPath || editSaving || clearingVideo"
              @click="clearLocalPath('video')"
            >
              {{ clearingVideo ? "Clearing..." : "Clear" }}
            </button>
          </div>
        </label>
        <label class="field">
          <span class="field-label">Local audio path</span>
          <div class="path-row">
            <input v-model="editAudioPath" type="text" placeholder="Blank to clear" :disabled="editSaving" />
            <button
              type="button"
              class="clear-btn"
              :disabled="!card.localAudioPath || editSaving || clearingAudio"
              @click="clearLocalPath('audio')"
            >
              {{ clearingAudio ? "Clearing..." : "Clear" }}
            </button>
          </div>
        </label>

        <label class="field">
          <span class="field-label">Notes</span>
          <textarea
            v-model="editNotes"
            rows="3"
            placeholder="A memory hook for this card - what threw you off last time, a mnemonic, anything worth remembering"
            :disabled="editSaving"
          />
        </label>

        <div v-if="card.audioFirst !== undefined" class="audio-first-row">
          <button
            type="button"
            class="audio-first-btn"
            :aria-pressed="card.audioFirst"
            :disabled="togglingAudioFirst || editSaving"
            @click="toggleAudioFirst"
          >
            {{ card.audioFirst ? "Not audio first" : "Audio first" }}
          </button>
          <span class="decks-note">Hides the picture in Study and Listen until the answer is revealed. Saves immediately.</span>
          <CardAudioFirstStyleSelect
            v-if="card.audioFirst && card.audioFirstStyle !== undefined"
            :card-id="card.id"
            :model-value="card.audioFirstStyle"
            :disabled="togglingAudioFirst || editSaving"
            @changed="emit('updated', { ...card, audioFirstStyle: $event })"
          />
        </div>
        <div v-if="card.playsAsAudio !== undefined" class="audio-first-row">
          <CardPlaysAsAudioButton :card="card" :disabled="editSaving" @changed="emit('updated', { ...card, playsAsAudio: $event })" />
        </div>
        <p v-if="editOnly" class="decks-note">Deck changes save immediately. Save applies the fields above.</p>
        <p v-if="loadingDecks" class="decks-note" role="status">Loading decks...</p>
        <button v-else-if="editOnly && deckToggleError && !manualDecks.length" type="button" class="cancel-btn" @click="loadDeckData">Retry loading decks</button>
        <fieldset v-if="!loadingDecks" class="membership-fields" :disabled="editOnly && editSaving">
          <DeckMembershipPanel
            :card-id="card.id"
            :decks="manualDecks"
            :memberships="cardMemberships"
            :toggling="togglingMembership"
            :error="deckToggleError"
            @toggle="toggleDeckMembership"
            @created="(deck) => manualDecks.push(deck)"
          />
        </fieldset>

        <p v-if="editError" class="edit-error">{{ editError }}</p>

        <div class="edit-actions">
          <button type="submit" class="save-btn" :disabled="editOnly ? editBusy : editSaving">{{ editSaving ? "Saving..." : "Save" }}</button>
          <button type="button" class="cancel-btn" :disabled="editOnly ? editBusy : editSaving" @click="cancelEdit">Cancel</button>
        </div>
      </form>
      <template v-else-if="!immersive">
        <StudyInfoPanel
          :song-title="card.songTitle"
          :song-title-native="card.songTitleNative"
          :artist-name="card.artistName"
          :artist-href="artistDeckPath(card.artistId)"
          artist-new-tab
          :anime-href="animeDeckPath(card.animeId)"
          anime-new-tab
          :anime-title-english="card.animeTitleEnglish"
          :anime-title-romaji="card.animeTitleRomaji"
          :anime-title-native="card.animeTitleNative"
          :anime-year="card.animeYear"
          :anime-studios="card.animeStudios"
          :anime-tags="card.animeTags"
          :theme-slot="card.themeSlot"
          :notes="card.notes"
          :source-links="sourceLinks"
          :ambient="ambientMode"
        />
        <button type="button" class="edit-toggle-btn" @click="startEdit">Edit card</button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.edit-title { margin: 0; padding-right: 36px; font-family: var(--font-display); font-size: 20px; }
.decks-note { margin: 0; color: var(--muted); font-size: 13px; }
.membership-fields { margin: 0; padding: 0; border: 0; min-width: 0; }
.backdrop {
  position: fixed;
  inset: 0;
  background: var(--scrim);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  z-index: var(--z-modal);
}

.panel {
  position: relative;
  width: 100%;
  max-width: 640px;
  max-height: 90vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 28px;
  border-radius: calc(var(--radius) + 8px);
  background: var(--bg);
  border: 1px solid var(--outline);
  box-shadow: var(--shadow-soft);
}

.panel.ambient-glass {
  background: var(--glass-surface);
  border-color: var(--glass-border);
  backdrop-filter: var(--glass-blur);
}

/* overflow: visible isn't load-bearing on its own (kept for safety/harmless),
   but backdrop-filter is: .panel.ambient-glass sets backdrop-filter, which
   creates a new containing block for position: fixed descendants in current
   browsers (same mechanism as `filter`) - so StudyMediaPlayer's
   .player-card.expanded resolved its fixed positioning against .panel's own
   box instead of the viewport. .panel's other content collapses to ~0
   height while immersive (nothing else renders in-flow then), so the
   "fullscreen" player inherited that collapsed size instead. /study never
   hits this since nothing in its ancestor chain uses backdrop-filter or
   overflow. Confirmed via DevTools: .player-card.expanded's computed width
   was exactly .panel's own max-width (638px), not the viewport. */
.panel.immersive {
  overflow: visible;
  backdrop-filter: none;
}

/* StudyMediaPlayer.vue's own .player-card.expanded reserves left:
   var(--rail-width) so /study's persistent nav rail stays reachable beside
   its page-level immersive mode. Preview is a modal, not a page - .backdrop
   already covers the full viewport (including the rail) before immersive
   even starts, so there's nothing to leave room for; reserving that space
   here just leaves a visible gap. !important to reliably beat
   StudyMediaPlayer.vue's own scoped rule, matching the same pattern
   study/index.vue's :deep() overrides already use. */
.panel :deep(.player-card.expanded) {
  left: 0 !important;
}

.close-btn,
.ambient-btn {
  position: absolute;
  top: 16px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-size: 16px;
  cursor: pointer;
  z-index: 1;
}

.close-btn {
  right: 16px;
}

.ambient-btn {
  right: 60px;
}

.ambient-btn.active {
  border-color: var(--accent-secondary);
  box-shadow: 0 0 14px var(--accent-secondary-glow);
}

.edit-toggle-btn {
  align-self: flex-start;
  padding: 8px 18px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent);
  background: transparent;
  color: var(--accent);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.edit-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 22px;
  border-radius: var(--radius);
  background: var(--surface);
  border: 1px solid var(--border);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12px;
  color: var(--faint);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.field input[type="text"] {
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
}

.field input[type="text"]:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: var(--shadow-accent);
}

.field textarea {
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  resize: vertical;
}

.field textarea:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: var(--shadow-accent);
}

.path-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.path-row input[type="text"] {
  flex: 1;
  min-width: 0;
}

.clear-btn {
  flex: none;
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--fail);
  background: transparent;
  color: var(--fail);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.clear-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.artist-mode-row {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 4px;
}

.radio-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  cursor: pointer;
}

.edit-actions {
  display: flex;
  gap: 8px;
}

.audio-first-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.audio-first-btn {
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent-secondary);
  background: transparent;
  color: var(--accent-secondary);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.audio-first-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.save-btn {
  padding: 8px 18px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent);
  background: transparent;
  color: var(--accent);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.cancel-btn {
  padding: 8px 18px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--fail);
  background: transparent;
  color: var(--fail);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.save-btn:disabled,
.cancel-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.edit-error {
  margin: 0;
  color: var(--fail);
  font-size: 13px;
}

/* Phones: the sheet is already the card, so the player drops its own slab
   and gets the sheet's full width, starting below the close and ambient
   buttons so they never sit on its Expand button. */
@media (max-width: 640px) {
  .panel > :deep(.player-card:not(.expanded)) {
    margin-top: 34px;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
  }
}
</style>
