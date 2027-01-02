<script setup lang="ts">
import type { ClipSource } from "~/utils/clipSource";
const { data, pending, error, refresh } = await useFetch<{
  libraryPaths: string[];
  defaultDownloadFolder: string | null;
  boxOneStreakRequired: number;
  dayStartHour: number;
  streamCacheMaxBytes: number;
  streamCachePath: string;
  playbackMode: "auto" | "audioOnly";
  autoDownload: boolean;
  japaneseBreakdown: boolean;
  afterAnswer: "details" | "card" | "bar";
  answerCardTheme: "match" | "neutral" | "glass" | "moe" | "christmas";
  offlineMode: boolean;
  playableOfflineOnly: boolean;
  themesOnly: boolean;
  includeInsertSongs: boolean;
  clipSource: ClipSource;
  missingCoverCount: number;
  coversNotLocalCount: number;
  missingAnimeDetailsCount: number;
  animethemesUncheckedCount: number;
  animethemesMissingLinkCount: number;
  movableCardCount: number;
}>("/api/media-library");

type SettingsSection =
  | "library"
  | "study"
  | "playback"
  | "appearance"
  | "hotkeys"
  | "cache"
  | "import"
  | "health"
  | "about";

const SECTIONS: SettingsSection[] = [
  "library",
  "study",
  "playback",
  "appearance",
  "hotkeys",
  "cache",
  "import",
  "health",
  "about",
];
const SECTION_LABELS: Record<SettingsSection, string> = {
  library: "Media library",
  study: "Study pacing",
  playback: "Playback",
  appearance: "Appearance",
  hotkeys: "Hotkeys",
  cache: "Cache",
  import: "Import & export",
  health: "Library health",
  about: "About",
};

const appVersion = useRuntimeConfig().public.appVersion;
const { status: updateStatus, pending: updatePending, check: checkForUpdate } = useUpdateCheck();
onMounted(() => checkForUpdate());

const releaseNoteBlocks = computed(() =>
  updateStatus.value?.releaseNotes ? parseReleaseNotes(updateStatus.value.releaseNotes) : [],
);
const downloadLabel = computed(() => {
  const url = updateStatus.value?.downloadUrl;
  if (!url) return null;
  const platform = downloadPlatformLabel(url);
  return `Download ${updateStatus.value?.latest}${platform ? ` for ${platform}` : ""}`;
});

function parseSection(value: unknown): SettingsSection {
  return SECTIONS.includes(value as SettingsSection) ? (value as SettingsSection) : "library";
}

const route = useRoute();
const router = useRouter();

const activeSection = ref<SettingsSection>(parseSection(route.query.section));

watch(
  () => route.query.section,
  (section) => {
    activeSection.value = parseSection(section);
  },
);

function setSection(section: SettingsSection) {
  router.push({ query: { section } });
}

const sectionRail = ref<HTMLElement | null>(null);

// On a phone the rail is a sideways strip, and a link such as
// ?section=about would otherwise open with its own chip out of sight.
function revealActiveSection(behavior: ScrollBehavior = "auto") {
  const rail = sectionRail.value;
  const item = rail?.querySelector<HTMLElement>(".section-rail-item.active");
  if (!rail || !item || rail.scrollWidth <= rail.clientWidth) return;
  rail.scrollTo({ left: item.offsetLeft - (rail.clientWidth - item.offsetWidth) / 2, behavior });
}

onMounted(() => revealActiveSection());
watch(activeSection, () => nextTick(() => revealActiveSection("smooth")));

const newPath = ref("");
const addError = ref<string | null>(null);
const isAdding = ref(false);
const isSettingDefault = ref(false);
const defaultFolderError = ref<string | null>(null);
const removeFolderError = ref<string | null>(null);

async function addFolder() {
  const path = newPath.value.trim();
  if (!path) return;

  addError.value = null;
  isAdding.value = true;
  try {
    await $fetch("/api/media-library/folders", { method: "POST", body: { path } });
    newPath.value = "";
    await refresh();
  } catch (err) {
    addError.value = extractErrorMessage(err, "Failed to add folder.");
  } finally {
    isAdding.value = false;
  }
}

async function removeFolder(path: string) {
  removeFolderError.value = null;
  try {
    await $fetch("/api/media-library/folders", { method: "DELETE", body: { path } });
    await refresh();
  } catch (err) {
    removeFolderError.value = extractErrorMessage(err, "Failed to remove folder.");
  }
}

async function setDefaultDownloadFolder(path: string) {
  defaultFolderError.value = null;
  isSettingDefault.value = true;
  try {
    await $fetch("/api/media-library/default-download-folder", { method: "POST", body: { path } });
    await refresh();
  } catch (err) {
    defaultFolderError.value = extractErrorMessage(err, "Failed to set default download folder.");
  } finally {
    isSettingDefault.value = false;
  }
}

const importPath = ref("");
const isImporting = ref(false);
const importSummary = ref<string | null>(null);
const importErrors = ref<string[]>([]);
const importError = ref<string | null>(null);

async function importDeck() {
  const sourcePath = importPath.value.trim();
  if (!sourcePath) return;

  importSummary.value = null;
  importErrors.value = [];
  importError.value = null;
  isImporting.value = true;
  try {
    const result = await $fetch<{ created: number; skipped: number; errors: string[] }>("/api/decks/import", {
      method: "POST",
      body: { sourcePath },
    });
    importSummary.value = `Imported ${result.created} card${result.created === 1 ? "" : "s"} (${result.skipped} skipped)`;
    importErrors.value = result.errors;
  } catch (err) {
    importError.value = extractErrorMessage(err, "Failed to import deck.");
  } finally {
    isImporting.value = false;
  }
}
</script>

<template>
  <main class="settings">
    <nav ref="sectionRail" class="section-rail" aria-label="Settings sections">
      <button
        v-for="section in SECTIONS"
        :key="section"
        type="button"
        class="section-rail-item"
        :class="{ active: activeSection === section }"
        @click="setSection(section)"
      >
        {{ SECTION_LABELS[section] }}
      </button>
    </nav>

    <div class="settings-content">
      <header class="settings-header">
        <span class="settings-header-title">{{ SECTION_LABELS[activeSection] }}</span>
        <span class="settings-header-hint">Changes save as you go</span>
      </header>

      <div class="settings-body">
        <!-- Deliberately outside the settings fetch below: the running version
             is exactly what you want readable when settings fail to load. -->
        <div v-if="activeSection === 'about'" class="section-panels">
          <div class="panel panel-full">
            <div class="panel-header">
              <span class="panel-title">Version</span>
              <span class="panel-hint">This copy of GAQ SRS, and whether a newer release exists.</span>
            </div>

            <p class="version-line">{{ updateStatus?.current ?? appVersion }}</p>
            <SettingsSelfUpdate />

            <p v-if="updatePending" class="state">Checking for updates...</p>
            <div
              v-else-if="updateStatus?.updateAvailable && updateStatus.downloadUrl"
              class="update-available"
            >
              <p class="update-headline">Update available - {{ updateStatus.latest }}</p>
              <div class="update-actions">
                <a :href="updateStatus.downloadUrl" rel="noreferrer" class="update-link update-download">
                  {{ downloadLabel }}
                </a>
                <a
                  v-if="updateStatus.releaseUrl"
                  :href="updateStatus.releaseUrl"
                  target="_blank"
                  rel="noreferrer"
                  class="update-link"
                >
                  Release page
                </a>
              </div>
              <div v-if="releaseNoteBlocks.length" class="release-notes">
                <template v-for="(block, blockIndex) in releaseNoteBlocks" :key="blockIndex">
                  <h3 v-if="block.type === 'heading'" class="release-notes-heading">{{ block.text }}</h3>
                  <ul v-else-if="block.type === 'list'" class="release-notes-list">
                    <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
                      <template v-for="(span, spanIndex) in item" :key="spanIndex">
                        <strong v-if="span.bold">{{ span.text }}</strong>
                        <code v-else-if="span.code">{{ span.text }}</code>
                        <template v-else>{{ span.text }}</template>
                      </template>
                    </li>
                  </ul>
                  <p v-else class="release-notes-paragraph">
                    <template v-for="(span, spanIndex) in block.spans" :key="spanIndex">
                      <strong v-if="span.bold">{{ span.text }}</strong>
                      <code v-else-if="span.code">{{ span.text }}</code>
                      <template v-else>{{ span.text }}</template>
                    </template>
                  </p>
                </template>
              </div>
            </div>
            <a
              v-else-if="updateStatus?.updateAvailable && updateStatus.releaseUrl"
              :href="updateStatus.releaseUrl"
              target="_blank"
              rel="noreferrer"
              class="update-link"
            >
              Update available - {{ updateStatus.latest }}
            </a>
            <p v-else-if="updateStatus?.offlineMode" class="version-hint">
              Updates not checked while Offline mode is enabled.
            </p>
            <p v-else-if="updateStatus && !updateStatus.checkFailed" class="version-hint">
              You're up to date.
            </p>
            <p v-else class="version-hint">Couldn't check for updates.</p>

            <button
              type="button"
              class="add-btn version-check-btn"
              :disabled="updatePending || updateStatus?.offlineMode === true"
              @click="checkForUpdate(true)"
            >
              Check again
            </button>
          </div>

          <div class="panel panel-full">
            <div class="panel-header">
              <span class="panel-title">Kanji data</span>
              <span class="panel-hint">Behind the Japanese breakdown card.</span>
            </div>
            <p class="version-hint">
              Kanji meanings, readings, stroke counts and component parts come from KANJIDIC2 and KRADFILE, copyright the
              Electronic Dictionary Research and Development Group, used under the
              <a href="https://www.edrdg.org/edrdg/licence.html" target="_blank" rel="noopener">CC BY-SA 4.0 licence</a>.
              The data was reduced to the fields this app uses and is bundled with it, so it works offline.
              The keywords are KANJIDIC2's first English meaning, not Heisig's own RTK keywords; the RTK number is only a
              pointer into your copy of the book.
            </p>
          </div>

          <div class="panel panel-full">
            <div class="panel-header">
              <span class="panel-title">Icons</span>
              <span class="panel-hint">On the party scoreboard, phones and results screen.</span>
            </div>
            <p class="version-hint">
              Two-tone icons are from the Solar set by 480 Design, used under the
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0 licence</a>.
              They were recoloured to match the app.
            </p>
          </div>
        </div>

        <!-- Outside the settings fetch too: the scan reads everything it needs
             from its own route. -->
        <div v-else-if="activeSection === 'health'" class="section-panels">
          <SettingsLibraryHealth class="panel-full" />
          <SettingsLibraryRecover class="panel-full" />
        </div>

        <!-- These two live in the browser, so no settings fetch is needed. -->
        <div v-else-if="activeSection === 'appearance'" class="section-panels">
          <div class="panel panel-full">
            <div class="panel-header">
              <span class="panel-title">Theme</span>
              <span class="panel-hint">Saved in this browser. The party screen has its own, on the host panel.</span>
            </div>
            <SettingsThemeControl />
          </div>
        </div>

        <div v-else-if="activeSection === 'hotkeys'" class="section-panels">
          <SettingsHotkeys class="panel-full" />
        </div>

        <template v-else>
        <div v-if="pending" class="state">
          <MascotState pose="laptop"><ActivityStatus label="Loading your settings" /></MascotState>
        </div>
        <div v-else-if="error" class="state state-error">
          <MascotState pose="slump">Couldn't load settings. Try refreshing.</MascotState>
        </div>
        <template v-else-if="data">
          <div class="section-panels">
            <template v-if="activeSection === 'library'">
              <SettingsOfflineModeControl :enabled="data.offlineMode" />
              <SettingsPlayableOfflineControl v-if="data.offlineMode" :enabled="data.playableOfflineOnly" @saved="refresh" />
              <div class="panel panel-full">
                <div class="panel-header">
                  <span class="panel-title">Local folders</span>
                  <span class="panel-hint">Folders the app looks in for local anime clips.</span>
                </div>
                <ul v-if="data.libraryPaths.length" class="folder-list">
                  <li v-for="path in data.libraryPaths" :key="path" class="folder-row">
                    <span class="path">{{ path }}</span>
                    <button type="button" class="remove-btn" @click="removeFolder(path)">Remove</button>
                  </li>
                </ul>
                <p v-else class="state">No folders configured yet.</p>
                <p v-if="removeFolderError" class="add-error">{{ removeFolderError }}</p>

                <form class="add-form" @submit.prevent="addFolder">
                  <input
                    v-model="newPath"
                    type="text"
                    placeholder="/path/to/anime/clips"
                    :disabled="isAdding"
                    class="path-input"
                  />
                  <button type="submit" class="add-btn" :disabled="isAdding">Add folder</button>
                </form>
                <p v-if="addError" class="add-error">{{ addError }}</p>
              </div>

              <div class="panel">
                <div class="panel-header">
                  <span class="panel-title">Downloads</span>
                </div>
                <div v-if="data.libraryPaths.length === 1" class="state download-folder-note">
                  Downloads will go to <span class="path">{{ data.libraryPaths[0] }}</span>.
                </div>
                <div v-else-if="data.libraryPaths.length > 1" class="download-folder-picker">
                  <label for="download-folder-select">Default download folder</label>
                  <select
                    id="download-folder-select"
                    class="download-folder-select"
                    :disabled="isSettingDefault"
                    :value="data.defaultDownloadFolder ?? ''"
                    @change="setDefaultDownloadFolder(($event.target as HTMLSelectElement).value)"
                  >
                    <option value="" disabled>Choose a folder...</option>
                    <option v-for="path in data.libraryPaths" :key="path" :value="path">{{ path }}</option>
                  </select>
                  <p v-if="defaultFolderError" class="add-error">{{ defaultFolderError }}</p>
                </div>
                <p v-else class="state">Add a folder to configure downloads.</p>
              </div>

              <SettingsCoverArtControl :missing-count="data.missingCoverCount" :not-local-count="data.coversNotLocalCount" @saved="refresh" />

              <SettingsAnimeDetailsControl :missing-count="data.missingAnimeDetailsCount" @saved="refresh" />

              <SettingsAnimeThemesLinksControl :missing-count="data.animethemesMissingLinkCount" @saved="refresh" />

              <SettingsCardSourceControl
                :count="data.movableCardCount"
                :clip-source="data.clipSource"
                @saved="refresh"
              />
            </template>

            <template v-else-if="activeSection === 'study'">
              <p class="section-hint">
                Choose when a new day starts, how many never-studied cards each of My decks adds per day, how many correct
                answers a new card needs before it graduates, and what Study shows after an answer.
              </p>
              <SettingsDayStartControl :hour="data.dayStartHour" @saved="refresh" />
              <SettingsDeckNewCards />
              <SettingsBoxOneStreakControl :required="data.boxOneStreakRequired" @saved="refresh" />
              <SettingsAfterAnswerControl :value="data.afterAnswer" :look="data.answerCardTheme" @saved="refresh" />
            </template>

            <template v-else-if="activeSection === 'playback'">
              <p class="section-hint">
                Audio only plays every card from its audio source when one exists, and stops the streamed-clip cache
                from fetching or storing video - useful to save local storage. Takes effect starting with the next
                card; changing it here never affects a card already playing.
              </p>
              <SettingsPlaybackModeControl :mode="data.playbackMode" @saved="refresh" />
              <p class="section-hint">
                Automatically downloads each card's clip - video or audio, per Playback mode above - into your media
                library as you study or preview it, instead of relying on the manual Download button.
              </p>
              <SettingsAutoDownloadControl :enabled="data.autoDownload" @saved="refresh" />
              <SettingsJapaneseBreakdownControl :enabled="data.japaneseBreakdown" @saved="refresh" />
              <p class="section-hint">
                Ambient mode: a soft glow from the playing clip on Study, Listen and Preview, and the last played
                clip as a blurred backdrop on every other page. Saved on this device.
              </p>
              <SettingsAmbientControl />
              <p class="section-hint">
                Which sites clip files may stream and download from. A preferred site is used whenever it has the song,
                and the other one fills in the rest. Song and anime details are still looked up from both. Cards you
                already have keep their clip until you use Move cards in
                <NuxtLink to="/settings?section=library">Media library</NuxtLink>.
              </p>
              <SettingsClipSourceControl :source="data.clipSource" @saved="refresh" />
              <p class="section-hint">
                Off (default): add, download, and study any song, including ones only AnisongDB has. On: Study only
                serves songs that AnimeThemes.moe also has, and songs it lacks cannot be added. Clips still come from
                the Clip source above; your library and existing cards are never changed.
                <template v-if="data.animethemesUncheckedCount">
                  Check the songs below first, or this mode will also hide cards nobody has checked yet.
                </template>
              </p>
              <SettingsAnimeThemesMatchControl :unchecked-count="data.animethemesUncheckedCount" @saved="refresh" />
              <SettingsThemesOnlyControl :enabled="data.themesOnly" @saved="refresh" />
              <p class="section-hint">
                Off (default): imports skip insert songs, as AMQ does unless its lobby includes them. On: insert songs
                show in anime, song, and artist results. AnimeThemes.moe has no insert songs, so with the option above
                on they cannot be added. Turning this off never removes cards you already added.
              </p>
              <SettingsIncludeInsertSongsControl :enabled="data.includeInsertSongs" @saved="refresh" />
            </template>

            <template v-else-if="activeSection === 'cache'">
              <p class="section-hint">
                Remote clips are cached to disk after they're played, up to this size, so replaying them doesn't
                re-fetch from the CDN.
              </p>
              <SettingsStreamCacheSizeControl
                :max-bytes="data.streamCacheMaxBytes"
                :path="data.streamCachePath"
                @saved="refresh"
              />
              <p class="section-hint">
                Answers from AniList, AnimeThemes.moe and AnisongDB are saved here, so a repeated search or import
                doesn't ask them again, and a saved answer still works when one of them is rate-limiting or down.
                Anime details are kept for about two weeks and searches for a day or three. Clear them to fetch
                everything fresh.
              </p>
              <SettingsApiCacheControl />
            </template>

            <template v-else-if="activeSection === 'import'">
              <div class="panel panel-full">
                <div class="panel-header">
                  <span class="panel-title">Import deck</span>
                  <span class="panel-hint">
                    Recreate cards from a bundle written by an "Export deck" action on
                    <NuxtLink to="/decks">/decks</NuxtLink>.
                  </span>
                </div>
                <form class="add-form" @submit.prevent="importDeck">
                  <input
                    v-model="importPath"
                    type="text"
                    placeholder="/path/to/exported/deck"
                    :disabled="isImporting"
                    class="path-input"
                  />
                  <button type="submit" class="add-btn" :disabled="isImporting || !importPath.trim()">
                    {{ isImporting ? "Importing..." : "Import" }}
                  </button>
                </form>
                <p v-if="importSummary" class="import-summary">{{ importSummary }}</p>
                <ul v-if="importErrors.length" class="import-error-list">
                  <li v-for="(msg, i) in importErrors" :key="i">{{ msg }}</li>
                </ul>
                <p v-if="importError" class="add-error">{{ importError }}</p>
              </div>
            </template>
          </div>
        </template>
        </template>
      </div>
    </div>
  </main>
</template>

<style scoped>
.settings {
  flex: 1;
  min-height: 0;
  display: flex;
}

.section-rail {
  flex: none;
  width: 210px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 22px 14px;
  background: var(--surface-sunken);
  border-right: 1px solid var(--border);
}

.section-rail-item {
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  border: none;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
}

/* Border and glow, never a fill - main.css's ambient-glass block strips
   backgrounds via !important elsewhere in the app, which would leave
   --accent-ink (near black) text on dark glass. Matched here for
   consistency even though /settings has no ambient mode of its own. */
.section-rail-item.active {
  background: var(--surface-raised);
  color: var(--accent);
  border: 1px solid var(--accent);
  box-shadow: 0 0 14px var(--accent-glow);
}

.settings-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.settings-header {
  flex: none;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20px;
  min-height: var(--header-height);
  padding: 16px 28px;
  background: var(--surface-sunken);
  border-bottom: 1px solid var(--border);
}

.settings-header-title {
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 400;
  line-height: 1;
}

.settings-header-hint {
  font-size: 13px;
  color: var(--faint);
}

.settings-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 28px 28px;
}

.section-panels {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  align-content: start;
}

.panel {
  padding: 20px;
  border-radius: var(--radius);
  background: var(--surface);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel-full {
  grid-column: 1 / -1;
}

.section-hint {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.panel-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.panel-title {
  font-weight: 900;
  font-size: 15px;
}

.panel-hint {
  font-size: 12px;
  color: var(--faint);
}

.state {
  padding: 16px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  border: 1px solid var(--border);
  color: var(--muted);
}

.version-line {
  font-size: 22px;
  font-family: var(--font-sans);
  color: var(--text);
}

.version-hint {
  font-size: 13px;
  color: var(--faint);
}

.update-link {
  align-self: flex-start;
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent);
  color: var(--accent);
  font-size: 13px;
  text-decoration: none;
}

.version-check-btn {
  align-self: flex-start;
}

.update-link:hover {
  background: var(--accent-fill, var(--accent));
  color: var(--accent-ink);
}

.update-available {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.update-headline {
  font-size: 15px;
  color: var(--accent);
}

.update-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.update-download {
  background: var(--accent-fill, var(--accent));
  color: var(--accent-ink);
}

.update-download:hover {
  background: var(--accent-fill-strong, var(--accent-strong));
}

.release-notes {
  max-height: 360px;
  overflow-y: auto;
  padding: 12px 16px;
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  border: 1px solid var(--border);
  color: var(--muted);
  font-size: 13px;
  line-height: 1.55;
}

.release-notes-heading {
  margin: 12px 0 4px;
  font-size: 14px;
  color: var(--text);
}

.release-notes-heading:first-child {
  margin-top: 0;
}

.release-notes-paragraph {
  margin: 0 0 8px;
  color: var(--text);
}

.release-notes-list {
  margin: 0;
  padding-left: 18px;
}

.release-notes code {
  padding: 0 4px;
  border-radius: var(--radius-xs);
  background: var(--surface-raised);
  font-size: 12px;
}

.state-error {
  color: var(--accent-strong);
  border-color: var(--accent-strong);
}

.folder-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.folder-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  border: 1px solid var(--border);
}

.path {
  font-family: var(--font-sans);
  word-break: break-all;
}

.remove-btn {
  flex: none;
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent-strong);
  background: transparent;
  color: var(--accent-strong);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.add-form {
  display: flex;
  gap: 10px;
}

.path-input {
  flex: 1;
  padding: 11px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
}

.path-input:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: var(--shadow-accent);
}

.add-btn {
  flex: none;
  padding: 11px 20px;
  border-radius: var(--radius-sm);
  border: none;
  background: var(--accent-fill, var(--accent));
  color: var(--accent-ink);
  font-family: var(--font-sans);
  font-weight: 800;
  cursor: pointer;
}

.add-btn:disabled,
.path-input:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.add-error {
  margin: 0;
  color: var(--accent-strong);
  font-size: 13px;
}

.download-folder-note {
  margin: 0;
}

.download-folder-picker {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.download-folder-picker label {
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
}

.download-folder-select {
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
}

.download-folder-select:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.import-summary {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.import-error-list {
  margin: 0;
  padding-left: 20px;
  color: var(--accent-strong);
  font-size: 13px;
}

/* 50h: the one page-specific narrow treatment in this pass (everywhere else
   reuses .study-grid's stacking pattern exactly). A 210px vertical rail
   stacked *above* the content pane would push every panel below the fold on
   a short window, so it becomes a horizontal scrollable strip instead -
   same "collapse to a strip" spirit as the icon rail. Placed last so it
   wins the source-order tiebreak over the earlier same-specificity rules. */
@media (max-width: 820px) {
  .settings {
    flex-direction: column;
  }

  /* The page scrolls as a whole on a phone, so the strip stays pinned to
     switch sections from anywhere in a long one such as Playback. */
  .section-rail {
    position: sticky;
    top: env(safe-area-inset-top, 0px);
    z-index: 2;
    width: 100%;
    flex-direction: row;
    gap: 6px;
    overflow-x: auto;
    scrollbar-width: none;
    border-right: none;
    border-bottom: 1px solid var(--border);
    padding: 10px 12px;
  }

  .section-rail::-webkit-scrollbar {
    display: none;
  }

  .section-rail-item {
    flex: none;
    padding: 7px 12px;
    font-size: 13px;
    white-space: nowrap;
  }

  .settings-header {
    min-height: 0;
    padding: 12px 14px;
  }

  .settings-body {
    overflow: visible;
    padding: 14px 12px 20px;
  }

  .section-panels {
    grid-template-columns: 1fr;
    gap: 14px;
  }

  .panel {
    padding: 16px;
  }

  .panel-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .folder-row {
    padding: 10px 12px;
  }

  .add-form {
    flex-wrap: wrap;
  }

  .path-input {
    flex: 1 1 100%;
    min-width: 0;
  }

  .add-btn {
    flex: 1 1 auto;
  }

  .version-check-btn {
    flex: none;
  }
}
</style>
