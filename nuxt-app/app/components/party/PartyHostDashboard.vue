<script setup lang="ts">
import { downloadSession } from "~/utils/partySongExport";
import { HOST_PANELS, layoutPanels, type HostPanelId } from "~/utils/partyHostLayout";
import { HOST_STYLES } from "~/utils/partyHostStyle";
import { BIG_VIEWS, bigViewForPanel, opensBigView, type BigViewId } from "~/utils/partyBigViews";
import { clockLabel } from "~/utils/partyVideoCopy";
import { PALETTE_SHORTCUT_LABEL, type PartyPaletteCommand } from "~/utils/partyPalette";
defineProps<{ displayUrl: string; controlUrls: string[]; isLoopback: boolean }>();
const emit = defineEmits<{ logout: []; sessionLost: [] }>();

const { style, focused: focusedStyle, setStyle } = usePartyHostStyle();
// The page rebuilds this panel when the style changes, so one dashboard only ever has one.
const focused = focusedStyle.value;
const { state, connected, sessionLost, commandError, send } = usePartyHost();
const { seats, hideOn, setHide, hiding, shown, addSeat } = usePartySeats(state);
const { endlessSource, sentSource } = usePartyNewGame();

// While endless runs, a source or filter change from any panel applies at once,
// with the difficulty and toggles it is already running on.
watch(() => JSON.stringify(endlessSource.value), (key) => {
  const alreadySent = key === sentSource.value;
  sentSource.value = null;
  if (alreadySent) return;
  const running = state.value?.endless;
  const { scope, filters } = endlessSource.value;
  if (!running || (!scope && !running.outsideLibrary)) return;
  const { catalogNote: _note, dryTiers: _dry, themeTypes: _types, popularityNote: _popularity, ...config } = running;
  send({ type: "endless", config: { ...config, scope: scope ?? { type: "all" }, filtered: Boolean(filters) }, ...(filters ? { filters } : {}) });
});
const lastLoad = ref<{ loaded: number; skipped: number; total: number } | null>(null);
const hasGame = computed(() => Boolean(state.value && state.value.index >= 0 && state.value.queue.length));

watch(sessionLost, (lost) => {
  if (lost) emit("sessionLost");
});

// Settings shows one group at a time; 1-6 open it on that group.
const TABS = [
  { id: "round", label: "Round" },
  { id: "screen", label: "Screen" },
  { id: "players", label: "Players" },
  { id: "game", label: "New game" },
  { id: "themes", label: "Themes" },
  { id: "layout", label: "Layout" },
] as const;
type TabId = (typeof TABS)[number]["id"];
const tab = ref<TabId>("round");
const settingsOpen = ref(false);
// With no game, New game sits in the middle column rather than in Settings.
const visibleTabs = computed(() => (hasGame.value ? TABS : TABS.filter((item) => item.id !== "game")));
watch(hasGame, (running) => {
  if (!running && tab.value === "game") tab.value = "round";
});

/** Open Settings on a tab, or point at the inline New game when no game runs. */
function openTab(id: TabId) {
  if (id === "game" && !hasGame.value) {
    settingsOpen.value = false;
    void jumpTo({ id: "panel-new-game", target: "new-game", kind: "jump" });
    return;
  }
  tab.value = id;
  settingsOpen.value = true;
}

// Add songs starts open with no game, and folds away once one is running.
const addSongsOpen = ref(true);
watch(hasGame, (running, was) => {
  if (running !== was) addSongsOpen.value = !running;
}, { immediate: true });

// Unlike the app-wide Ambient preference, the host's glow starts on.
const AMBIENT_KEY = "gaqSrs:partyHostAmbient";
const ambientOn = ref(true);
onMounted(() => {
  try {
    ambientOn.value = localStorage.getItem(AMBIENT_KEY) !== "0";
  } catch {
    // Storage can be unavailable; the glow just stays on.
  }
});
function toggleAmbient() {
  ambientOn.value = !ambientOn.value;
  try {
    localStorage.setItem(AMBIENT_KEY, ambientOn.value ? "1" : "0");
  } catch {
    // The choice still holds until the page reloads.
  }
}

const PHONE_KEY = "gaqSrs:partyHostPhone";
const phoneOpen = ref(false);
onMounted(() => {
  try {
    phoneOpen.value = localStorage.getItem(PHONE_KEY) === "1";
  } catch {
    // It just starts closed.
  }
});
function togglePhone() {
  phoneOpen.value = !phoneOpen.value;
  try {
    localStorage.setItem(PHONE_KEY, phoneOpen.value ? "1" : "0");
  } catch {
    // The choice still holds until the page reloads.
  }
  if (phoneOpen.value) void jumpTo({ id: "phone", target: "phone", kind: "toggle" });
}

const { hidden, temporary, toggle: togglePanel, isHidden, showAll, reset: resetPanels, changed: panelsChanged } = usePartyPanelVisibility(hasGame, focused);

function openOnce(id: HostPanelId) {
  settingsOpen.value = false;
  if (id === "addSongs") addSongsOpen.value = true;
  temporary.value = id;
}

const bigView = ref<BigViewId | null>(null);
function toggleBigView(id: BigViewId) {
  if (BIG_VIEWS[id].needsGame ? !hasGame.value : !state.value) return;
  temporary.value = null;
  bigView.value = bigView.value === id ? null : id;
}
function onPanelDoubleClick(id: HostPanelId, event: MouseEvent) {
  const view = bigViewForPanel(id);
  if (!view || popped.value.includes(id) || !(event.target instanceof Element) || !opensBigView(event.target)) return;
  // The double-click also selects the title's word.
  window.getSelection()?.removeAllRanges();
  toggleBigView(view);
}
watch(hasGame, () => { bigView.value = null; });
watch(temporary, (id) => { if (id) bigView.value = null; });
/** The panels out of their columns right now, shown in a dialog instead. */
const popped = computed<readonly HostPanelId[]>(() => (bigView.value ? (BIG_VIEWS[bigView.value].panels as readonly HostPanelId[]).filter((id) => !focused || id !== "transport") : temporary.value ? [temporary.value] : []));
function closePopped() {
  temporary.value = null;
  bigView.value = null;
}

/** The one panel "Keep on screen" is about; with the controls that is the effects, which share their pop-up. */
const poppedPanel = computed<HostPanelId | null>(() => (bigView.value === "controls" ? "effects" : (popped.value[0] ?? null)));
const canKeep = computed(() => focused && poppedPanel.value !== null && poppedPanel.value !== "phone");
const keepLabel = computed(() => {
  const name = bigView.value === "controls" ? "effects " : "";
  return isHidden(poppedPanel.value!) ? `Keep ${name}on screen` : `Take ${name}off screen`;
});
async function togglePopped() {
  const id = poppedPanel.value;
  if (!id) return;
  closePopped();
  togglePanel(id);
  await nextTick();
  const target = document.querySelector<HTMLElement>(`[data-host-panel="${id}"]`);
  if (target) pointAt(target);
}
/** A team event is drawn and started from the scoreboard, which may be off the screen. */
function showScoreboard() {
  if (!isHidden("scoreboard")) void jumpTo({ id: "panel-scoreboard", target: "scoreboard", kind: "toggle" });
  else if (bigView.value !== "scoreboard") toggleBigView("scoreboard");
}

// The controls show while connecting; every other panel needs the game's state.
function panelShows(id: HostPanelId): boolean {
  if (isHidden(id) || (focused && id === "transport")) return false;
  if (id === "endless") return Boolean(state.value?.endless);
  if (id === "phone") return phoneOpen.value && state.value !== null;
  return state.value !== null || id === "pinned" || id === "transport" || id === "songInfo";
}
const columnsGrid = ref<HTMLElement | null>(null);
const layout = usePartyHostLayout(columnsGrid, panelShows);
/** A column with nothing in it gives its room to the others, and comes back while a panel is being moved. */
const shownColumns = computed(() => layout.columns.value.flatMap((ids, index) => (!focused || ids.length || layout.dragging.value !== null ? [index] : [])));
const columns = usePartyHostColumns(columnsGrid, shownColumns);

const bar = ref<HTMLElement | null>(null);
const barHeight = ref(0);
watch(bar, (el, _before, onCleanup) => {
  barHeight.value = 0;
  if (!el) return;
  const observer = new ResizeObserver(() => (barHeight.value = el.offsetHeight));
  observer.observe(el);
  onCleanup(() => observer.disconnect());
});
/** Popped panels the layout leaves out because they are hidden; the first column holds them for now. */
const poppedHidden = computed(() => popped.value.filter((id) => !layout.columns.value.some((ids) => ids.includes(id))));

const { languages, toggleLanguage } = usePartyTitleLanguages();
const panelHeights = usePartyPanelHeights();
/** A folded panel, or one holding only a note or the New game form, keeps its natural height. */
function canResize(id: HostPanelId): boolean {
  if (id === "gameModes" || popped.value.includes(id)) return false;
  if (id === "addSongs") return addSongsOpen.value;
  return hasGame.value || (id !== "queue" && id !== "songInfo" && id !== "transport");
}
function panelHeight(id: HostPanelId): number | null {
  return (canResize(id) && panelHeights.heights.value[id]) || null;
}
const layoutChanged = computed(() => layout.changed.value || panelHeights.changed.value || panelsChanged.value);
function resetLayout() {
  layout.reset();
  panelHeights.reset();
  resetPanels();
}

const helpOpen = ref(false);
const { actionContext } = usePartyHotkeys(
  state,
  send,
  () => {
    helpOpen.value = !helpOpen.value;
  },
  (index) => {
    const target = TABS[index];
    if (target) openTab(target.id);
  },
  toggleBigView,
);

// Shift+P replaces the shortcuts list rather than opening under it.
const commandBar = usePartyCommandBar(() => {
  helpOpen.value = false;
});
const onlineLink = usePartyTunnel();
const paletteLocal = computed(() => ({ ambientOn: ambientOn.value, phoneOpen: phoneOpen.value }));

const FLASH_MS = 1200;
const FIELD_SELECTOR = "input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:disabled), textarea:not(:disabled)";

const panelTargets: Partial<Record<string, HostPanelId>> = {
  "add-songs": "addSongs",
  "game-modes": "gameModes",
  "song-info": "songInfo",
  ...(focused ? {} : { "now-playing": "transport" }),
  queue: "queue",
  scoreboard: "scoreboard",
  effects: "effects",
};

async function jumpTo(command: Pick<PartyPaletteCommand, "id" | "target" | "kind" | "tab">) {
  bigView.value = null;
  if (command.tab && (command.tab !== "game" || hasGame.value)) {
    tab.value = command.tab;
    settingsOpen.value = true;
  } else {
    settingsOpen.value = false;
  }
  if (command.target === "add-songs") addSongsOpen.value = true;
  if (command.kind === "jump") {
    const id = panelTargets[command.target ?? ""];
    temporary.value = id && isHidden(id) ? id : null;
  }
  await nextTick();
  // The effect controls are only on the page while their panel is unfolded.
  if (command.target?.startsWith("effects") && (command.kind === "jump" || command.target !== "effects")) {
    document.querySelector<HTMLButtonElement>(".effects-title button[aria-expanded=false]")?.click();
    await nextTick();
  }
  const target = document.querySelector<HTMLElement>(`[data-palette-target="${command.target}"]`);
  // A panel that only shows during a game may not be on the page; the pick just closes.
  if (!target) return;
  pointAt(target);
  if (command.kind === "jump") target.querySelector<HTMLElement>(FIELD_SELECTOR)?.focus({ preventScroll: true });
}

function pointAt(target: HTMLElement) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
  if (!reduced) {
    target.classList.remove("palette-flash");
    void target.offsetWidth;
    target.classList.add("palette-flash");
    window.setTimeout(() => target.classList.remove("palette-flash"), FLASH_MS);
  }
}

const sessionSave = usePartySessionSave();
const addToDeckOpen = ref(false);
const deckCard = computed(() => state.value?.queue[state.value.index]);
watch(() => state.value?.currentToken, () => { addToDeckOpen.value = false; });

function runCommand(command: PartyPaletteCommand) {
  if (command.local === "help") helpOpen.value = true;
  else if (command.local === "ambient") toggleAmbient();
  else if (command.local === "phone") togglePhone();
  else if (command.local === "addToDeck") addToDeckOpen.value = true;
  else if (command.local === "pastSessions") historyOpen.value = true;
  else if (command.local === "library") libraryOpen.value = true;
  else if (command.local === "videos") videosOpen.value = true;
  else if (command.local === "setLists") setListsOpen.value = true;
  else if (command.local === "looting") lootingOpen.value = true;
  else if (command.local === "teamEvent") teamEventOpen.value = true;
  else if (command.local === "tunnel" && state.value) onlineLink.toggle(state.value);
  else if (command.local === "exportSession") downloadSession();
  else if (command.local === "saveSession") void sessionSave.save();
  else if (command.run && state.value) {
    const sent = command.run(state.value, actionContext());
    if (sent) send(sent);
  }
}

function onPick(command: PartyPaletteCommand) {
  commandBar.remember(command.id);
  commandBar.close();
  runCommand(command);
  if (command.target && command.kind !== "action") void jumpTo(command);
}

const moreOpen = ref(false);
const editingPins = ref(false);
function editPins() {
  settingsOpen.value = false;
  editingPins.value = true;
  moreOpen.value = true;
}
const libraryOpen = ref(false);
const videosOpen = ref(false);
const setListsOpen = ref(false);
const historyOpen = ref(false);
const lootingOpen = ref(false);
const teamEventOpen = ref(false);
// One window at a time, so Esc never closes two.
watch([settingsOpen, helpOpen, moreOpen, libraryOpen, videosOpen, setListsOpen, historyOpen, lootingOpen, teamEventOpen, addToDeckOpen, commandBar.open], (open) => {
  if (open.some(Boolean)) closePopped();
});
const loot = usePartyLootRound(() => Boolean(state.value?.loot));
const lootChip = computed(() => {
  const status = state.value?.loot;
  if (!status) return null;
  if (status.phase === "looting") return `Looting: ${clockLabel(loot.round.value?.msLeft == null ? null : Math.ceil(loot.round.value.msLeft / 1000))}`;
  return status.phase === "over" ? "Looting: time's up" : "Looting box open";
});
/** The set list a video was just made into, for the window to open on. */
const freshSetList = ref<number | null>(null);
function openSetList(id: number) {
  videosOpen.value = false;
  freshSetList.value = id;
  setListsOpen.value = true;
}
function closeSetLists() {
  setListsOpen.value = false;
  freshSetList.value = null;
}

/** From More options or a pinned control: a toggle just flips (the pop-up stays open), anything else closes the pop-up. */
function onMoreOptionsPick(command: PartyPaletteCommand) {
  if (command.kind !== "toggle") moreOpen.value = false;
  runCommand(command);
  if (command.kind === "jump") void jumpTo(command);
}
</script>

<template>
  <PartyHostAmbient v-if="ambientOn" :state="state" />
  <div class="dashboard" :class="{ classic: !focused, 'has-game': hasGame, ambient: ambientOn, 'song-artist-colors': state?.options.songArtistColors }">
    <header class="dashboard-header">
      <MascotKai pose="clap" size="small" />
      <h1 class="dashboard-title">GAQ Party</h1>
      <button v-if="!focused" type="button" class="link-btn settings-btn" aria-haspopup="dialog" :aria-expanded="settingsOpen" @click="openTab(tab)">
        <span aria-hidden="true">&#9881;&#xFE0E;</span> Settings
      </button>
      <span class="status-chip" :class="{ online: connected }">
        <span class="status-dot" aria-hidden="true" />{{ connected ? "Connected" : "Connecting..." }}
      </span>
      <span v-if="!focused && state?.scoreboard.players.length" class="status-chip">
        {{ state.scoreboard.players.length }} player{{ state.scoreboard.players.length === 1 ? "" : "s" }}
      </span>
      <button v-if="focused && state" type="button" class="link-btn" :aria-pressed="bigView === 'scoreboard'" title="Scores, points and players (Shift+S)" @click="toggleBigView('scoreboard')">
        Scoreboard<span class="player-count">{{ state.scoreboard.players.length }}</span>
      </button>
      <button v-if="lootChip" type="button" class="link-btn loot-chip" @click="lootingOpen = true">{{ lootChip }}</button>
      <PartyOnlineControl v-if="state" :state="state" />
      <span v-if="commandError && (focused ? !hasGame : isHidden('transport') && temporary !== 'transport')" class="panel-error" role="alert">{{ commandError }}</span>
      <span v-if="sessionSave.note.value" class="status-chip" role="status">{{ sessionSave.note.value }}</span>
      <span class="dashboard-spacer" />
      <button v-if="isHidden('pinned')" type="button" class="link-btn" @click="moreOpen = true">More options</button>
      <template v-if="focused">
        <button type="button" class="link-btn" :aria-pressed="phoneOpen" title="See what a player sees on their phone" @click="togglePhone">Phone view</button>
        <button type="button" class="link-btn" :title="`Search every control (${PALETTE_SHORTCUT_LABEL})`" @click="commandBar.show()">Commands</button>
        <button type="button" class="link-btn" aria-haspopup="dialog" :aria-expanded="settingsOpen" @click="openTab(tab)">Settings</button>
        <PartyHostMenu>
          <button type="button" @click="openTab('layout')">Choose panels</button>
          <button v-if="layoutChanged" type="button" title="Put back the usual panels, places and heights" @click="resetLayout">Reset layout</button>
          <button type="button" @click="toggleAmbient">Turn the ambient glow {{ ambientOn ? "off" : "on" }}</button>
          <button type="button" @click="helpOpen = true">Shortcuts (?)</button>
          <button type="button" @click="emit('logout')">Log out</button>
        </PartyHostMenu>
      </template>
      <template v-else>
        <button type="button" class="link-btn" :aria-pressed="phoneOpen" title="See what a player sees on their phone" @click="togglePhone">Phone view: {{ phoneOpen ? "on" : "off" }}</button>
        <button v-if="layoutChanged" type="button" class="link-btn" title="Show all panels and restore their usual places and heights" @click="resetLayout">Reset layout</button>
        <button type="button" class="link-btn" :aria-pressed="ambientOn" @click="toggleAmbient">Ambient: {{ ambientOn ? "on" : "off" }}</button>
        <button type="button" class="link-btn" @click="commandBar.show()">Commands ({{ PALETTE_SHORTCUT_LABEL }})</button>
        <button type="button" class="link-btn" @click="helpOpen = true">Shortcuts (?)</button>
        <button type="button" class="link-btn" @click="emit('logout')">Log out</button>
      </template>
    </header>

    <!-- A panel opened large, or a hidden one used once, moves in here. The Teleports below defer,
         since panels shown from the start mount before this is on the page. -->
    <PartyHostDialog :open="popped.length > 0" :big="bigView !== null" :title="bigView ? BIG_VIEWS[bigView].title : temporary ? HOST_PANELS[temporary] : ''" :style="{ '--dialog-reserve': `${barHeight}px` }" @close="closePopped">
      <template #actions>
        <button v-if="canKeep" type="button" class="link-btn" @click="togglePopped">{{ keepLabel }}</button>
      </template>
      <div id="host-panel-once" :class="bigView && ['big-view', `big-${bigView}`]" />
    </PartyHostDialog>

    <div ref="columnsGrid" class="dashboard-grid" :class="{ resizing: columns.dragging.value !== null, moving: layout.dragging.value !== null, stretching: panelHeights.dragging.value !== null }" :style="columns.gridStyle.value">
      <template v-for="(ids, column) in layout.columns.value" :key="column">
        <div
          v-if="shownColumns.indexOf(column) > 0"
          class="col-divider"
          :class="{ dragging: columns.dragging.value === shownColumns.indexOf(column) - 1 }"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize the columns beside this"
          title="Drag to resize, double-click for equal columns"
          @pointerdown="columns.onPointerDown(shownColumns.indexOf(column) - 1, $event)"
          @dblclick="columns.reset()"
        />
        <div v-show="shownColumns.includes(column)" class="column" :data-host-column="column" :class="{ 'drop-end': layout.drop.value?.column === column && layout.drop.value.before === null }">
          <Teleport
            v-for="id in column === 0 ? [...ids, ...poppedHidden] : ids"
            :key="id"
            defer
            to="#host-panel-once"
            :disabled="!popped.includes(id)"
          >
            <div
              class="panel-slot"
              :class="[`slot-${id}`, { sized: panelHeight(id) !== null, lifted: layout.dragging.value === id, 'drop-before': layout.drop.value?.column === column && layout.drop.value.before === id }]"
              :style="{ '--panel-height': panelHeight(id) === null ? undefined : `${panelHeight(id)}px` }"
              :data-host-panel="id"
              @dblclick="onPanelDoubleClick(id, $event)"
            >
              <button
                v-if="!popped.includes(id)"
                type="button"
                class="panel-grip"
                :aria-label="`Move ${HOST_PANELS[id]}: drag, or use the arrow keys`"
                :title="`Drag to move ${HOST_PANELS[id]}`"
                @pointerdown="layout.onGripDown(id, $event)"
                @keydown="layout.onGripKeydown(id, $event)"
              ><span aria-hidden="true" /></button>

              <section v-if="id === 'endless' && state?.endless" class="panel">
                <PartyEndlessFilters :endless="state.endless" @command="send" @settings="jumpTo({ id: 'panel-endless', target: 'endless', kind: 'jump', tab: 'game' })" />
              </section>
              <section v-else-if="id === 'addSongs' && state" class="panel" data-palette-target="add-songs">
                <div class="add-songs-head">
                  <button type="button" class="panel-toggle" :aria-expanded="addSongsOpen" @click="addSongsOpen = !addSongsOpen">
                    <h2 class="panel-title">Add songs</h2>
                    <span class="toggle-mark" aria-hidden="true">{{ addSongsOpen ? "−" : "+" }}</span>
                  </button>
                  <button type="button" class="link-btn" @click="libraryOpen = true">Browse library</button>
                  <button type="button" class="link-btn" @click="videosOpen = true">YouTube</button>
                  <button type="button" class="link-btn" @click="setListsOpen = true">Set lists</button>
                  <button type="button" class="link-btn" @click="historyOpen = true">Past sessions</button>
                </div>
                <div v-show="addSongsOpen" class="add-songs-body">
                  <PartyQueueSearch :state="state" />
                </div>
              </section>
              <section v-else-if="id === 'gameModes' && state" class="panel game-modes" data-palette-target="game-modes" aria-labelledby="game-modes-title">
                <h2 id="game-modes-title" class="panel-title">Game modes</h2>
                <button type="button" class="link-btn" @click="lootingOpen = true">Looting</button>
                <button v-if="!state.teamEvent" type="button" class="link-btn" @click="teamEventOpen = true">Team event</button>
              </section>
              <template v-else-if="id === 'queue' && state">
                <section v-if="hasGame" class="panel queue-panel" data-palette-target="queue">
                  <template v-if="focused">
                    <PartyFocusedQueue :state="shown ?? state" :hiding="hiding" @jump="send({ type: 'jump', index: $event })" @command="send" />
                    <p v-if="lastLoad?.skipped" class="panel-hint">{{ lastLoad.skipped }} song{{ lastLoad.skipped === 1 ? " was" : "s were" }} skipped with no playable clip.</p>
                  </template>
                  <PartyQueueList v-else :state="shown ?? state" :hiding="hiding" @save-session="sessionSave.save()" @jump="send({ type: 'jump', index: $event })" @command="send" />
                </section>
                <p v-else class="panel panel-note queue-panel">The queue shows here once a game starts.</p>
              </template>
              <template v-else-if="id === 'songInfo'">
                <section v-if="state && hasGame" class="panel info-panel" data-palette-target="song-info" aria-label="Current song">
                  <p v-if="hiding && state.phase !== 'revealed'" class="panel-note">Hidden while you play. The answer shows here at the reveal. To see it now, untick "Hide answers" in Phone view.</p>
                  <PartySongInfo v-else :state="state" @command="send" />
                </section>
                <!-- With no game this is where one starts; during a game New game lives in Settings. -->
                <template v-else>
                  <section class="panel" data-palette-target="new-game">
                    <PartyQueueBuilder :game-running="hasGame" @loaded="lastLoad = $event" />
                  </section>
                  <section v-if="state" class="panel" data-palette-target="endless"><PartyEndlessPanel :state="state" :source="endlessSource" @command="send" /></section>
                </template>
              </template>
              <section v-else-if="id === 'pinned'" class="panel">
                <PartyGroupedControls v-if="focused" :state="state" :local="paletteLocal" @pick="onMoreOptionsPick" @more="moreOpen = true" @command="send" />
                <PartyPinnedControls v-else :state="state" :local="paletteLocal" @pick="onMoreOptionsPick" @more="moreOpen = true" @command="send" />
              </section>
              <section v-else-if="id === 'transport'" class="panel" aria-label="Now playing" data-palette-target="now-playing">
                <p v-if="!connected && !state" class="panel-note">Connecting to the party server...</p>
                <template v-else-if="hasGame && state">
                  <PartyNowPlaying :state="state" @command="send" />
                  <p v-if="lastLoad?.skipped" class="panel-hint">
                    {{ lastLoad.skipped }} song{{ lastLoad.skipped === 1 ? " was" : "s were" }} skipped with no playable clip.
                  </p>
                </template>
                <p v-else class="panel-note">No game yet. Build one under New game.</p>
                <p v-if="commandError" class="panel-error" role="alert">{{ commandError }}</p>
              </section>
              <section v-else-if="id === 'scoreboard' && state" class="panel">
                <PartyTeamEventPanel v-if="state.teamEvent" :state="state" :event="state.teamEvent" data-palette-target="scoreboard" @command="send" />
                <PartyScoreboardPanel v-else :state="shown ?? state" data-palette-target="scoreboard" @command="send" />
              </section>
              <section v-else-if="id === 'effects' && state" class="panel">
                <PartyEffectsPanel :state="state" :unfolded="bigView === 'controls'" data-palette-target="effects" @command="send" />
              </section>
              <section v-else-if="id === 'phone' && state" class="panel" data-palette-target="phone">
                <PartyPhoneView :state="state" :seats="seats" :hide-on="hideOn" :add-seat="addSeat" :large="bigView === 'phones'" @close="togglePhone" @large="toggleBigView('phones')" @hide="setHide" />
              </section>
              <button
                v-if="canResize(id)"
                type="button"
                class="panel-edge"
                :class="{ dragging: panelHeights.dragging.value === id }"
                :aria-label="`Resize ${HOST_PANELS[id]}: drag, or use the up and down arrow keys`"
                title="Drag up or down to resize, double-click to fit"
                @pointerdown="panelHeights.onEdgeDown(id, $event)"
                @dblclick="panelHeights.fit(id)"
                @keydown="panelHeights.onEdgeKeydown(id, $event)"
              ><span aria-hidden="true" /></button>
            </div>
          </Teleport>
          <p v-if="!ids.length" class="column-empty">Drag a panel here by the grip at its top.</p>
        </div>
      </template>
    </div>

    <div v-if="focused && state && hasGame" ref="bar" class="dashboard-bar" :class="{ lifted: popped.length > 0 }">
      <PartyHostBar :state="state" :error="commandError" @command="send" @scoreboard="showScoreboard" />
    </div>

    <PartyHostDialog :open="settingsOpen" title="Settings" wide @close="settingsOpen = false">
      <div class="tabs" role="tablist" aria-label="Game settings">
        <button
          v-for="item in visibleTabs"
          :key="item.id"
          type="button"
          role="tab"
          class="tab"
          :class="{ on: tab === item.id }"
          :aria-selected="tab === item.id"
          @click="tab = item.id"
        >
          {{ item.label }} <kbd class="tab-key">{{ TABS.indexOf(item) + 1 }}</kbd>
        </button>
      </div>

      <template v-if="tab === 'round' && state">
        <section class="panel" data-palette-target="points"><PartyPointsPanel :state="state" @command="send" /></section>
        <section class="panel" data-palette-target="buzzer"><PartyBuzzerPanel :state="state" @command="send" /></section>
        <section class="panel" data-palette-target="live"><PartyLivePanel :state="state" @command="send" /></section>
      </template>
      <template v-else-if="tab === 'screen' && state">
        <section class="panel" data-palette-target="rules"><PartyRulesPanel :state="state" @command="send" /></section>
        <section class="panel" data-palette-target="auto-effects"><PartyAutoEffectsPanel :state="state" @command="send" /></section>
        <section class="panel" data-palette-target="censor"><PartyCensorPanel :state="state" @command="send" /></section>
        <section class="panel" data-palette-target="reveal-fields"><PartyRevealPanel :state="state" @command="send" /></section>
        <section class="panel" data-palette-target="clip-source">
          <h2 class="panel-title">Where clips come from</h2>
          <PartyClipSourcePicker />
        </section>
        <section class="panel" data-palette-target="show"><PartyShowPanel :state="state" @command="send" /></section>
      </template>
      <template v-else-if="tab === 'players' && state">
        <section class="panel" data-palette-target="join"><PartyJoinPanel :state="state" @command="send" /></section>
        <section class="panel connect" data-palette-target="connect">
          <h2 class="panel-title">Connect a display or phone</h2>
          <dl class="links">
            <dt>Display screen (open it on the computer running GAQ Party)</dt>
            <dd><a :href="displayUrl" target="_blank" rel="noopener"><code>{{ displayUrl }}</code></a></dd>
            <dt>Host panel from a phone or laptop</dt>
            <dd v-for="url in controlUrls" :key="url"><code>{{ url }}</code></dd>
          </dl>
          <p v-if="isLoopback" class="panel-hint">
            Forgot the password later? Log out, then choose "Set a new password" on this computer.
          </p>
        </section>
      </template>
      <template v-else-if="tab === 'themes' && state">
        <section class="panel" data-palette-target="themes"><PartyThemePanel :state="state" @command="send" /></section>
      </template>
      <section v-else-if="tab === 'layout'" class="panel" data-palette-target="layout">
        <fieldset class="host-styles">
          <legend class="panel-title">Panel style</legend>
          <label v-for="option in HOST_STYLES" :key="option.id" class="host-style" :class="{ on: style === option.id }">
            <input type="radio" name="host-style" :checked="style === option.id" @change="setStyle(option.id)" />
            <span><strong>{{ option.label }}</strong><span class="host-style-hint">{{ option.hint }}</span></span>
          </label>
        </fieldset>
        <div class="layout-head">
          <h2 class="panel-title">Host panels</h2>
          <button type="button" class="link-btn" :disabled="!hidden.length" @click="showAll">Show all</button>
        </div>
        <p class="panel-note">{{ focused ? "Choose what stays on this dashboard. Anything you take off is still a key or button away: Shift+S opens the scoreboard, Shift+C the effects." : "Choose what stays on this dashboard. Open a hidden panel once without adding it back." }}</p>
        <div class="panel-list">
          <div v-for="id in layoutPanels(focused)" :key="id" class="panel-choice">
            <label><input type="checkbox" :checked="!hidden.includes(id)" @change="togglePanel(id)" /> {{ HOST_PANELS[id] }}</label>
            <template v-if="hidden.includes(id)">
              <small v-if="id === 'endless' && !state?.endless">During endless play</small>
              <small v-else-if="!hasGame && (id === 'songInfo' || id === 'queue')">During a game</small>
              <button v-else type="button" class="link-btn" :aria-label="`Open ${HOST_PANELS[id]} once`" @click="openOnce(id)">Open once</button>
            </template>
          </div>
        </div>
        <div class="layout-head">
          <h2 class="panel-title">Anime titles in Song info</h2>
        </div>
        <div class="title-languages">
          <label v-for="language in TITLE_LANGUAGES" :key="language">
            <input type="checkbox" :checked="languages.includes(language)" :disabled="languages.length === 1 && languages.includes(language)" @change="toggleLanguage(language)" />
            {{ language }}
          </label>
        </div>
        <div class="layout-head">
          <h2 class="panel-title">Quick controls</h2>
          <button type="button" class="link-btn" @click="editPins">Edit pins</button>
        </div>
        <p class="panel-note">Pin individual actions like Browse library or Looting. More options and Commands still work when panels are hidden.</p>
      </section>
      <template v-if="hasGame">
        <!-- Kept mounted so a half-built game survives a look at another tab. -->
        <section v-show="tab === 'game'" class="panel" data-palette-target="new-game">
          <PartyQueueBuilder :game-running="hasGame" @loaded="lastLoad = $event" />
        </section>
        <section v-if="tab === 'game' && state" class="panel" data-palette-target="endless"><PartyEndlessPanel :state="state" :source="endlessSource" @command="send" /></section>
      </template>
    </PartyHostDialog>

    <PartySetListPanel :open="setListsOpen" :has-game="hasGame" :start-with="freshSetList" @close="closeSetLists" @youtube="closeSetLists(); videosOpen = true" />
    <PartyHistoryPanel :open="historyOpen" :has-game="hasGame" @close="historyOpen = false" />
    <PartyAddToDeck v-if="addToDeckOpen && deckCard" :card-id="deckCard.cardId" @close="addToDeckOpen = false" />
    <PartyLootPanel :open="lootingOpen" :status="state?.loot ?? null" :loot="loot" :player-count="state?.scoreboard.players.length ?? 0" @close="lootingOpen = false" />
    <PartyTeamEventSetup v-if="state" :open="teamEventOpen" :state="state" @close="teamEventOpen = false" @opened="teamEventOpen = false; showScoreboard()" />
    <PartyVideoPanel :open="videosOpen" @close="videosOpen = false" @open-set-list="openSetList" />
    <PartyLibraryBrowser v-if="state" :open="libraryOpen" :state="state" @close="libraryOpen = false" />
    <PartyMoreOptions v-model:editing="editingPins" :open="moreOpen" :state="state" :local="paletteLocal" @pick="onMoreOptionsPick" @close="moreOpen = false" @command="send" />
    <PartyHotkeyHelp v-if="helpOpen" @close="helpOpen = false" />
    <PartyCommandBar
      v-if="commandBar.open.value"
      :state="state"
      :local="paletteLocal"
      :recent="commandBar.recent.value"
      @pick="onPick"
      @close="commandBar.close()"
    />
  </div>
</template>

<style scoped>
#host-panel-once .panel-slot {
  flex: none;
  min-height: 0;
}

/* Nothing keeps a height of its own here: the window scrolls instead. */
.big-view .panel-slot {
  --scores-max: none;
}

.big-controls {
  display: grid;
  gap: 12px;
  grid-template-areas: "pinned" "effects";
}

.classic .big-controls {
  grid-template-areas: "pinned" "transport" "effects";
}

.big-controls .slot-pinned { grid-area: pinned; }
.big-controls .slot-transport { grid-area: transport; }
.big-controls .slot-effects { grid-area: effects; }

.big-controls > * {
  min-width: 0;
}

@media (min-width: 1101px) {
  .big-view {
    zoom: 1.2;
  }

  /* Phones have their own scale, and a second one on top moves taps off target. */
  .big-phones {
    zoom: 1;
  }

  .big-scoreboard,
  .big-songInfo {
    zoom: 1.5;
  }

  .big-queue .slot-queue {
    height: calc((100vh - 110px - var(--dialog-reserve, 0px)) / 1.2);
  }

  .classic .big-controls {
    grid-template-columns: 1fr 1fr;
    grid-template-areas: "pinned pinned" "transport effects";
  }
}

.layout-head,
.panel-choice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}

.host-styles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 8px;
  margin: 0 0 18px;
  padding: 0;
  border: none;
}

.host-styles legend {
  margin-bottom: 8px;
  padding: 0;
}

.host-style {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.host-style.on {
  border-color: var(--accent);
}

.host-style-hint {
  display: block;
  color: var(--muted);
  font-size: 13px;
}

.layout-head {
  margin-bottom: 8px;
}

.layout-head .panel-title {
  margin: 0;
}

.layout-head button:disabled {
  opacity: 0.5;
  cursor: default;
}

.panel-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
  gap: 4px 16px;
  margin: 14px 0 22px;
}

.panel-choice {
  min-height: 42px;
  border-bottom: 1px solid var(--border);
}

.panel-choice label {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 0;
  font-weight: 700;
  cursor: pointer;
}

.panel-choice small {
  color: var(--muted);
}

.tab-key {
  margin-left: 4px;
  padding: 0 5px;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--muted);
  font-family: var(--font-sans);
  font-size: 11px;
}

/* One screen, no page scroll: each column scrolls on its own if it must,
   with a thin scrollbar. Below 1100px it stacks into one long page. */
.dashboard {
  /* Lifted off the app's near-black, so panels, fields and buttons stand apart. */
  --surface: #1d2029;
  --surface-raised: #2b2f3b;
  --surface-sunken: #12141a;
  --border: rgba(255, 255, 255, 0.2);
  position: relative;
  z-index: 1;
  height: 100vh;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dashboard-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.dashboard-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 22px;
  color: var(--accent);
}

.status-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--faint);
}

.status-chip.online .status-dot {
  background: var(--pass);
}

.dashboard-spacer {
  flex: 1;
}

.link-btn {
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  padding: 5px 9px;
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  text-decoration: none;
}

.dashboard:not(.classic) .link-btn[aria-pressed="true"] {
  border-color: var(--pass);
}

.player-count {
  margin-left: 7px;
  color: var(--muted);
}

.dashboard-bar {
  position: relative;
  flex: none;
}

/* A panel opened large leaves the playback buttons in reach. */
.dashboard-bar.lifted {
  z-index: calc(var(--z-modal) + 1);
}

.settings-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: var(--accent);
  color: var(--accent-ink);
}

.settings-btn span {
  font-size: 18px;
  line-height: 1;
}

.loot-chip {
  border-color: var(--star);
  color: var(--star);
  font-variant-numeric: tabular-nums;
}

.dashboard-grid {
  flex: 1;
  min-height: 0;
  display: grid;
}

.dashboard-grid.resizing {
  cursor: col-resize;
  user-select: none;
}

/* Faint at rest so touch screens, which never hover, can still find it. */
.col-divider {
  position: relative;
  cursor: col-resize;
  touch-action: none;
}

.col-divider::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 6px;
  width: 4px;
  border-radius: var(--radius-pill);
  background: var(--border);
  opacity: 0.5;
  transition: background 0.15s, opacity 0.15s;
}

.col-divider:hover::after,
.col-divider.dragging::after {
  background: var(--accent);
  opacity: 1;
}

.column {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
}

.column.drop-end::after,
.panel-slot.drop-before::before {
  content: "";
  flex: none;
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--accent);
}

.panel-slot.drop-before::before {
  position: absolute;
  top: -6px;
  left: 0;
  right: 0;
}

.panel-slot.drop-before:first-child::before {
  top: 0;
  z-index: 2;
}

.column-empty {
  margin: 0;
  padding: 32px 16px;
  border: 2px dashed var(--border);
  border-radius: var(--radius);
  color: var(--muted);
  text-align: center;
}

.dashboard-grid.stretching {
  cursor: row-resize;
  user-select: none;
}

.dashboard-grid.moving {
  cursor: grabbing;
  user-select: none;
}

.panel-slot {
  --tone: var(--faint);
  position: relative;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* In the classic style each panel has its own tone, so the eye finds one by colour. */
.classic .slot-endless { --tone: #b79bff; }
.classic .slot-gameModes { --tone: #bda2ff; }
.classic .slot-addSongs { --tone: #4fd1c5; }
.classic .slot-queue { --tone: #6cb2ff; }
.classic .slot-songInfo { --tone: #ff9ec4; }
.classic .slot-pinned { --tone: #ffd166; }
.classic .slot-transport { --tone: #ffb057; }
.classic .slot-scoreboard { --tone: #7ee0a1; }
.classic .slot-rules { --tone: #c3cad8; }
.classic .slot-effects { --tone: #ff8f7a; }
.classic .slot-phone { --tone: #8fd3ff; }

.panel-slot.lifted {
  opacity: 0.45;
}

/* When a column runs out of room its panels shrink to these heights and scroll
   inside; only past that does the column itself scroll. */
.slot-endless {
  flex: 0 1 auto;
  min-height: 140px;
}

.slot-scoreboard {
  flex: 0 1 auto;
  min-height: 105px;
}

.slot-effects {
  flex: 0 1 auto;
  min-height: 56px;
}

.slot-effects:has([aria-expanded="true"]) {
  min-height: 158px;
}

.slot-phone {
  flex: 0 1 auto;
  min-height: 320px;
}

/* Tall enough for the progress bar and the playback buttons. */
.has-game .slot-transport {
  flex: 0 1 auto;
  min-height: 155px;
}

.title-languages {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
}

.slot-songInfo {
  flex: 0 1 auto;
  min-height: 175px;
}

.slot-songInfo:has(.history-group[open]) {
  flex: 1 1 auto;
  min-height: 240px;
}

/* Room for the host's whole copy of a YouTube video, whose answers sit low in the picture. */
.slot-songInfo:has(.copy-video) {
  min-height: 330px;
}

/* Without a game this slot holds the New game form, which is as tall as it is. */
.slot-songInfo:not(:has(> .info-panel)) {
  flex: none;
}

/* Never shorter than its own content, whose list keeps a set minimum. */
.slot-queue {
  flex: 1 0 auto;
}

.panel-slot > .panel {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden auto;
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
}

.panel-slot > .queue-panel {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
}

/* A height the host dragged wins over everything above. */
.panel-slot.sized {
  flex: none;
  height: var(--panel-height);
  min-height: 0;
  --scores-max: none;
}

.panel-slot.sized > .queue-panel {
  flex: 1 1 0;
}

.panel-edge {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  height: 14px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: row-resize;
  touch-action: none;
}

.panel-edge span {
  width: 44px;
  height: 4px;
  border-radius: var(--radius-pill);
  background: var(--tone);
  opacity: 0.4;
}

.panel-edge:hover span,
.panel-edge:focus-visible span,
.panel-edge.dragging span {
  width: 64px;
  opacity: 1;
}

.panel-grip {
  position: absolute;
  top: 1px;
  left: 50%;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 88px;
  height: 14px;
  margin-left: -44px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: grab;
  touch-action: none;
}

.panel-grip span {
  width: 44px;
  height: 5px;
  border-radius: var(--radius-pill);
  background: var(--tone);
  opacity: 0.55;
}

.panel-grip:hover span,
.panel-grip:focus-visible span {
  width: 64px;
  opacity: 1;
}

.moving .panel-grip {
  cursor: grabbing;
}

.panel-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text);
  cursor: pointer;
}

.panel-toggle .panel-title {
  margin: 0;
}

.toggle-mark {
  font-size: 20px;
  font-weight: 700;
  color: var(--muted);
}

.add-songs-body {
  margin-top: 10px;
}

.add-songs-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.add-songs-head > .panel-toggle {
  flex: 1 1 150px;
  width: auto;
}

.add-songs-head > .link-btn {
  flex: none;
}

.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-sunken);
  flex: none;
}

.tab {
  flex: 1 0 max-content;
  padding: 8px 6px;
  border: none;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--muted);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.tab.on {
  background: var(--accent);
  color: var(--accent-ink);
}


.panel {
  flex: none;
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--panel-bg, var(--surface));
  box-shadow: var(--shadow-soft);
}

.panel-slot > .panel {
  padding: 10px;
}

.classic .panel-slot > .panel {
  --panel-bg: color-mix(in srgb, var(--tone) 9%, var(--surface));
  border-color: color-mix(in srgb, var(--tone) 45%, transparent);
  border-top: 3px solid var(--tone);
}

.classic .panel-slot :deep(h2),
.classic .panel-slot :deep(.np-count),
.classic .panel-slot :deep(.rules-toggle) {
  color: color-mix(in srgb, var(--tone) 75%, white);
}

.panel-title {
  margin: 0 0 10px;
  font-family: var(--font-display);
  font-size: 18px;
}

.panel-note,
.panel-hint,
.panel-error {
  margin: 0;
  color: var(--muted);
}

.panel-error {
  margin-top: 12px;
  color: var(--fail);
  font-weight: 700;
}

.panel-hint {
  margin-top: 12px;
  font-size: 13px;
  color: var(--faint);
}

.links {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.links dt {
  font-weight: 700;
  font-size: 13px;
}

.links dt:not(:first-child) {
  margin-top: 8px;
}

.links dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.links code {
  font-size: 13px;
  color: var(--accent-secondary);
}

.panel-slot :deep(:is(.now-playing, .scores, .queue)) {
  gap: 5px;
}

.slot-queue :deep(.queue-item) {
  gap: 8px;
  padding: 5px 8px;
}

.slot-pinned :deep(.pin-btn) {
  font-size: 13px;
  padding: 4px 6px;
}

/* Keep dialogs and the single-column touch layout at their normal scale. */
@media (min-width: 1101px) {
  .dashboard-grid {
    zoom: 0.9;
  }

  .panel-slot > .panel {
    padding-block: 16px 12px;
  }

  .slot-scoreboard :deep(.player-row) {
    padding-block: 2px;
  }
}

.slot-gameModes > .game-modes {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px 9px;
}

.game-modes .panel-title {
  margin: 0 auto 0 0;
  font-size: 15px;
}

.game-modes .link-btn {
  font-size: 13px;
  padding: 4px 9px;
}

/* A side grip keeps this single row shallow without covering the buttons. */
@media (min-width: 1101px) {
  .slot-gameModes > .game-modes {
    padding-left: 22px;
  }

  .slot-gameModes .panel-grip {
    inset: 3px auto 1px 1px;
    width: 20px;
    height: auto;
    margin: 0;
  }

  .slot-gameModes .panel-grip span {
    width: 4px;
    height: 20px;
  }
}

/* A 4K screen at 100% scaling would otherwise render the panel at a third
   of the screen's height. */
@media (min-width: 3000px) and (min-height: 1800px) {
  .dashboard {
    zoom: 1.6;
    height: calc(100vh / 1.6);
    /* vh is not zoomed, so the preview's height cap is scaled back down. */
    --preview-height: 16.25vh;
  }
}

@media (max-width: 600px) {
  .tabs {
    border-radius: var(--radius);
  }

  .tab-key {
    display: none;
  }
}

@media (max-width: 1100px) {
  .dashboard {
    height: auto;
  }

  .dashboard:not(.classic) {
    min-height: 100dvh;
  }

  .dashboard-bar {
    position: sticky;
    bottom: 0;
    z-index: var(--z-chrome);
    margin-inline: -4px;
  }

  /* The columns dissolve into one list, ordered so a phone host reaches
     the transport first. */
  .dashboard-grid {
    display: flex;
    flex-direction: column;
  }

  .column {
    display: contents;
  }

  .col-divider {
    display: none;
  }

  .panel-grip,
  .panel-edge,
  .column-empty {
    display: none;
  }

  .slot-queue {
    flex: none;
    order: 4;
  }

  .slot-songInfo {
    flex: none;
    order: 2;
  }

  .panel-slot.sized {
    height: auto;
  }

  .panel-slot > .panel {
    flex: none;
    overflow: visible;
  }

  .slot-pinned,
  .slot-transport {
    order: 1;
  }

  .slot-scoreboard,
  .slot-rules,
  .slot-effects,
  .slot-phone {
    order: 3;
  }

  .slot-endless,
  .slot-addSongs,
  .slot-gameModes {
    order: 4;
  }


  .dashboard-header {
    flex-wrap: wrap;
  }
}
</style>

<style scoped>
.dashboard.ambient .panel {
  background: color-mix(in srgb, var(--panel-bg, var(--surface)) 82%, transparent);
  backdrop-filter: blur(16px);
}
</style>
