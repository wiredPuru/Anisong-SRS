<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import type { QueuePosition } from "~/composables/usePartyQueueAdd";
import { roundTag } from "~/utils/partyQueueRound";
import { slotWithOverall, versionCountLabel } from "~/utils/partyOptions";
import { otherUseLabels, type PartyHistoryAdd } from "~/utils/partyThemeHistory";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const current = computed(() => props.state.queue[props.state.index] ?? null);
const answer = computed(() => current.value?.answer ?? null);
const rows = computed(() => songInfoRows(answer.value?.facts));
const { shown: previewShown, toggle: togglePreview } = usePartyPreview();
const hasPreview = computed(() => current.value?.kind === "video" && props.state.currentToken !== null);
const copy = ref<{ show: (seconds: number) => void } | null>(null);
const moveDisplay = (seconds: number) => emit("command", { type: "seek", seconds });
const versions = computed(() => versionCountLabel(props.state.themeNote));
const alsoUsed = computed(() => otherUseLabels(props.state.themeHistory ?? []));
const { busy, note, place } = usePartyQueueAdd(() => props.state);
const queueTheme = (song: PartyHistoryAdd, position: QueuePosition) =>
  place(song.song, position, () => $fetch<{ loaded?: number; moved?: number }>("/api/party/host/history-add", { method: "POST", body: { ...song, position } }));
const { languages } = usePartyTitleLanguages();
const { focused } = usePartyHostStyle();
const editing = ref(false);
watch(() => props.state.currentToken, () => (editing.value = false));
const titles = computed(() => answer.value ? hostAnimeTitles(answer.value, languages.value) : []);
</script>

<template>
  <div class="song-info">
    <div v-if="!current?.video" class="si-chips">
      <span v-if="state.lightning" class="si-chip chip-lightning">Lightning: {{ state.lightning.mode }}</span>
      <span class="si-chip" :class="state.phase === 'revealed' ? 'chip-revealed' : 'chip-hidden'">
        {{ state.phase === "revealed" ? "Revealed" : focused ? "Hidden from players" : "Hidden" }}
      </span>
      <span v-if="focused && current && roundTag(current)" class="si-chip chip-owner">{{ roundTag(current) }}</span>
      <span v-else-if="current?.lootOwner" class="si-chip chip-owner">{{ current.lootOwner }}'s card</span>
      <span v-if="answer && alsoUsed.length" class="si-chip chip-same">Same song as {{ alsoUsed.join(", ") }}</span>
      <a v-if="current?.aniListId != null" class="si-anilist" :href="'https://anilist.co/anime/' + current.aniListId" target="_blank" rel="noopener noreferrer">AniList ↗</a>
      <button v-if="hasPreview" type="button" class="si-preview" :aria-pressed="previewShown" @click="togglePreview">
        {{ previewShown ? "Show cover" : "Uncensored view" }}
      </button>
    </div>

    <template v-if="current && answer">
      <PartyVideoAnswerKey v-if="current.video && state.currentToken" :key="`key-${state.currentToken}`" :state="state" :token="state.currentToken" @peek="copy?.show($event)" @move="moveDisplay" />
      <PartyVideoCopy v-if="hasPreview && current.video" ref="copy" :key="`copy-${state.currentToken}`" :state="state" :token="state.currentToken!" @move="moveDisplay" />
      <div v-if="current.video" class="si-titles">
        <p class="si-title">{{ answer.animeTitleEnglish }}</p>
        <p class="si-alt">YouTube video by {{ answer.artistName }}</p>
        <p class="si-alt">Give points on the scoreboard as it plays. What you click stays lit for a few seconds, then fades so you can give it again.</p>
      </div>
      <template v-else>
        <div class="si-theme">
          <div v-if="(hasPreview && previewShown) || answer.coverImageUrl" class="si-media">
            <PartyUncensoredPreview v-if="hasPreview && previewShown" :key="state.currentToken!" :state="state" :token="state.currentToken!" :censor="current.censor" />
            <NetworkImage v-else-if="answer.coverImageUrl" :key="answer.coverImageUrl" class="si-cover" :src="answer.coverImageUrl" alt="" />
          </div>
          <div class="si-theme-text">
            <div class="si-titles">
              <p v-for="(title, i) in titles" :key="title.language" :class="i === 0 ? 'si-title' : 'si-alt'" :lang="title.language === 'Japanese' ? 'ja' : undefined">
                <PartyMainAppLink :path="animeCardsSearchPath(answer.animeTitleRomaji)" :label="title.text">{{ title.text }}</PartyMainAppLink>
              </p>
            </div>
            <p class="si-song">
              <span class="si-slot">{{ slotWithOverall(formatThemeSlotLabel(answer.themeSlot), state.themeNote) }}</span>
              {{ answer.songTitle }}
            </p>
            <p class="si-artist">
              by <PartyMainAppLink :path="artistLinkPath(current.artistId, answer.artistName)" :label="answer.artistName">{{
                answer.artistName
              }}</PartyMainAppLink>
              <small> · {{ current.kind === "audio" ? "Audio" : "Video" }}<template v-if="versions"> · {{ versions }}</template></small>
            </p>
            <PartyArtistFill v-if="answer.artistName === 'Unknown Artist' && current.cardId > 0" :key="current.cardId" :card-id="current.cardId" />
            <PartyArtistFillAll :key="`all-${current.cardId}`" :offer="answer.artistName === 'Unknown Artist'" />
            <dl v-if="rows.length" class="si-facts">
              <div v-for="row in rows" :key="row.label">
                <dt>{{ row.label }}</dt>
                <dd>{{ row.value }}</dd>
              </div>
            </dl>
          </div>
        </div>

        <PartyClipFix v-if="focused && clipProblem(current)" :item="current" :index="state.index" @command="emit('command', $event)" />
        <PartyShowListBox v-if="state.currentToken" :key="state.currentToken" :state="state" :token="state.currentToken" @command="emit('command', $event)">
          <template #default="{ initialGroup }">
            <PartyThemeHistory v-if="state.themeHistory" :shows="state.themeHistory" :initial-group="initialGroup" :unfolded="state.showList" queueable :busy="busy" :note="note" @add="queueTheme" />
          </template>
        </PartyShowListBox>
        <details v-if="focused" :key="`options-${state.currentToken}`" class="si-options">
          <summary>Song options</summary>
          <div class="si-options-body">
            <button v-if="current.cardId > 0" type="button" class="si-option" @click="editing = true">&#9998; Edit card</button>
            <PartyClipFix v-if="!clipProblem(current)" :item="current" :index="state.index" @command="emit('command', $event)" />
            <PartyCensorReview v-if="current.kind === 'video'" :index="state.index" :title="answer.animeTitleEnglish" :censor="current.censor" :blur="state.censorSettings.blur" @command="emit('command', $event)" />
          </div>
        </details>
        <PartyCardEditModal v-if="editing" :card-id="current.cardId" @close="editing = false" />
      </template>
    </template>
    <p v-else class="si-empty">The current song's answer shows here once a game starts.</p>
  </div>
</template>

<style scoped>
.song-info {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.song-info p {
  margin: 0;
}

.si-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.si-chip {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  border: 1px solid;
  font-size: 12px;
  font-weight: 700;
}

.chip-lightning {
  border-color: var(--accent);
  color: var(--accent);
  text-transform: capitalize;
}

.chip-owner {
  border-color: var(--star);
  background: color-mix(in srgb, var(--star) 20%, transparent);
}

.chip-same {
  border-color: var(--pass);
  background: color-mix(in srgb, var(--pass) 16%, transparent);
}

.chip-hidden {
  border-color: var(--border);
  color: var(--muted);
}

.chip-revealed {
  border-color: var(--pass);
  color: var(--pass);
}

.si-theme {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.si-preview {
  margin-left: auto;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  padding: 2px 8px;
  color: var(--text);
  background: var(--surface-raised);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.si-media {
  flex: 0 0 min(28%, 110px);
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.si-cover {
  width: 100%;
  box-sizing: border-box;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: var(--radius-sm);
  border: 2px solid var(--outline);
}

.si-theme-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.si-slot {
  margin-right: 4px;
  color: var(--accent-secondary);
  font-size: 14px;
  font-weight: 700;
}

.si-song {
  font-family: var(--font-display);
  font-size: 17px;
  line-height: 1.25;
  color: var(--accent);
}

.si-artist {
  font-size: 14px;
  color: var(--muted);
}

.si-artist :deep(a) {
  color: var(--text);
}

.si-titles {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.si-title {
  font-family: var(--font-display);
  font-size: 20px;
  line-height: 1.25;
}

.si-anilist {
  align-self: center;
  color: var(--accent-secondary);
  font-size: 11px;
  font-weight: 700;
}

.si-alt {
  color: var(--muted);
  font-size: 14px;
}

.si-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  margin: 3px 0 0;
  font-size: 12px;
  line-height: 1.25;
}

.si-facts > div {
  display: flex;
  gap: 4px;
  min-width: 0;
}

.si-facts dt {
  flex: none;
  color: var(--accent-secondary);
  font-weight: 700;
}

.si-facts dd {
  margin: 0;
  min-width: 0;
}

.si-options summary {
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.si-options-body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
}

.si-option {
  padding: 7px 14px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.si-empty {
  color: var(--muted);
}
</style>
