<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import type { QueuePosition } from "~/composables/usePartyQueueAdd";
import { slotWithOverall, versionCountLabel } from "~/utils/partyOptions";
import { otherUseLabels, type PartyHistoryAdd } from "~/utils/partyThemeHistory";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const current = computed(() => props.state.queue[props.state.index] ?? null);
const answer = computed(() => current.value?.answer ?? null);
const rows = computed(() => songInfoRows(answer.value?.facts));
const { shown: previewShown } = usePartyPreview();
const hasPreview = computed(() => current.value?.kind === "video" && props.state.currentToken !== null);
const copy = ref<{ show: (seconds: number) => void } | null>(null);
const versions = computed(() => versionCountLabel(props.state.themeNote));
const alsoUsed = computed(() => otherUseLabels(props.state.themeHistory ?? []));
const { busy, note, place } = usePartyQueueAdd(() => props.state);
const queueTheme = (song: PartyHistoryAdd, position: QueuePosition) =>
  place(song.song, position, () => $fetch<{ loaded?: number; moved?: number }>("/api/party/host/history-add", { method: "POST", body: { ...song, position } }));
const showRomaji = computed(() => answer.value && answer.value.animeTitleRomaji !== answer.value.animeTitleEnglish);
const showNative = computed(
  () =>
    answer.value &&
    answer.value.animeTitleNative !== answer.value.animeTitleRomaji &&
    answer.value.animeTitleNative !== answer.value.animeTitleEnglish,
);
</script>

<template>
  <div class="song-info">
    <div v-if="!current?.video" class="si-chips">
      <span v-if="state.lightning" class="si-chip chip-lightning">Lightning: {{ state.lightning.mode }}</span>
      <span class="si-chip" :class="state.phase === 'revealed' ? 'chip-revealed' : 'chip-hidden'">
        {{ state.phase === "revealed" ? "Revealed" : "Hidden" }}
      </span>
      <span v-if="current?.lootOwner" class="si-chip chip-owner">{{ current.lootOwner }}'s card</span>
      <span v-if="answer && alsoUsed.length" class="si-chip chip-same">Same song as {{ alsoUsed.join(", ") }}</span>
    </div>

    <template v-if="current && answer">
      <PartyVideoAnswerKey v-if="current.video && state.currentToken" :key="`key-${state.currentToken}`" :state="state" :token="state.currentToken" @peek="copy?.show($event)" />
      <PartyVideoCopy v-if="hasPreview && current.video" ref="copy" :key="`copy-${state.currentToken}`" :state="state" :token="state.currentToken!" />
      <PartyUncensoredPreview v-if="hasPreview && !current.video" :key="state.currentToken!" :state="state" :token="state.currentToken!" :censor="current.censor" />
      <div v-if="current.video" class="si-titles">
        <p class="si-title">{{ answer.animeTitleEnglish }}</p>
        <p class="si-alt">YouTube video by {{ answer.artistName }}</p>
        <p class="si-alt">Give points on the scoreboard as it plays. What you click stays lit for a few seconds, then fades so you can give it again.</p>
      </div>
      <template v-else>
        <div class="si-theme">
          <NetworkImage v-if="answer.coverImageUrl && !(hasPreview && previewShown)" :key="answer.coverImageUrl" class="si-cover" :src="answer.coverImageUrl" alt="" />
          <div class="si-theme-text">
            <p class="si-slot">{{ slotWithOverall(formatThemeSlotLabel(answer.themeSlot), state.themeNote) }}<template v-if="versions"> · {{ versions }}</template> · {{ current.kind === "audio" ? "Audio" : "Video" }}</p>
            <p class="si-song">{{ answer.songTitle }}</p>
            <p class="si-artist">
              by <PartyMainAppLink :path="artistLinkPath(current.artistId, answer.artistName)" :label="answer.artistName">{{
                answer.artistName
              }}</PartyMainAppLink>
            </p>
            <PartyArtistFill v-if="answer.artistName === 'Unknown Artist' && current.cardId > 0" :key="current.cardId" :card-id="current.cardId" />
            <PartyArtistFillAll :key="`all-${current.cardId}`" :offer="answer.artistName === 'Unknown Artist'" />
          </div>
        </div>

        <div class="si-titles">
          <p class="si-title">
            <PartyMainAppLink :path="animeCardsSearchPath(answer.animeTitleRomaji)" :label="answer.animeTitleEnglish">
              {{ answer.animeTitleEnglish }}
            </PartyMainAppLink>
          </p>
          <p v-if="showRomaji" class="si-alt">{{ answer.animeTitleRomaji }}</p>
          <p v-if="showNative" class="si-alt" lang="ja">{{ answer.animeTitleNative }}</p>
          <a
            v-if="current.aniListId !== null"
            class="si-anilist"
            :href="`https://anilist.co/anime/${current.aniListId}`"
            target="_blank"
            rel="noopener noreferrer"
          >View on AniList</a>
        </div>

        <PartyShowListBox v-if="state.themeHistory && state.currentToken" :key="state.currentToken" :state="state" :token="state.currentToken" @command="emit('command', $event)">
          <PartyThemeHistory :shows="state.themeHistory" queueable :busy="busy" :note="note" @add="queueTheme" />
        </PartyShowListBox>
        <p v-else class="si-alt">Looking up this show's openings and endings...</p>

        <dl v-if="rows.length" class="si-facts">
          <template v-for="row in rows" :key="row.label">
            <dt>{{ row.label }}</dt>
            <dd>{{ row.value }}</dd>
          </template>
        </dl>
      </template>
    </template>
    <p v-else class="si-empty">The current song's answer shows here once a game starts.</p>
  </div>
</template>

<style scoped>
.song-info {
  display: flex;
  flex-direction: column;
  gap: 14px;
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
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  border: 2px solid;
  font-size: 13px;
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
  gap: 14px;
  align-items: flex-start;
}

.si-cover {
  flex-shrink: 0;
  width: 110px;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: var(--radius-sm);
  border: 2px solid var(--outline);
}

.si-theme-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.si-slot {
  color: var(--muted);
  font-size: 14px;
  font-weight: 700;
}

.si-song {
  font-family: var(--font-display);
  font-size: 20px;
  line-height: 1.25;
  color: var(--accent);
}

.si-artist {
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
  font-size: 18px;
  line-height: 1.25;
}

.si-anilist {
  align-self: flex-start;
  margin-top: 4px;
  color: var(--accent-secondary);
  font-size: 13px;
  font-weight: 700;
}

.si-alt {
  color: var(--muted);
  font-size: 14px;
}

.si-facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 12px;
  margin: 0;
  font-size: 14px;
}

.si-facts dt {
  color: var(--accent-secondary);
  font-weight: 700;
}

.si-facts dd {
  margin: 0;
  min-width: 0;
}

.si-empty {
  color: var(--muted);
}
</style>
