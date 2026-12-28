<script setup lang="ts">
import { describePreset, PRESET_NAME_MAX, samePresetSettings, type EndlessPreset, type EndlessPresetSettings } from "~/utils/endlessPresets";

const props = defineProps<{
  /** The settings on screen; null while a manual deck still has to be picked. */
  current: EndlessPresetSettings | null;
  currentDeck: string | null;
  running: boolean;
  offline: boolean;
  /** Remembers the picked setup; a second list of setups on the page needs its own. */
  stateKey?: string;
}>();
const emit = defineEmits<{ apply: [preset: EndlessPreset] }>();

const URL = "/api/party/host/endless-presets";
const presets = ref<EndlessPreset[]>([]);
const loaded = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
const activeId = useState<number | null>(props.stateKey ?? "partyEndlessPreset", () => null);
const form = ref<"new" | "rename" | null>(null);
const confirmingDelete = ref(false);
const name = ref("");
const nameInput = ref<HTMLInputElement | null>(null);

const matches = (preset: EndlessPreset) => props.current !== null && samePresetSettings(preset.settings, props.current);
// The picked setup stays picked while its settings are edited, so it can be updated.
const active = computed(() => presets.value.find((preset) => preset.id === activeId.value) ?? presets.value.find(matches) ?? null);
const changed = computed(() => active.value !== null && !matches(active.value));
const deckDeleted = computed(() => active.value !== null && active.value.settings.deckId !== null && !active.value.deck);

async function load() {
  error.value = null;
  try {
    presets.value = (await $fetch<{ presets: EndlessPreset[] }>(URL)).presets;
    loaded.value = true;
  } catch {
    error.value = "Couldn't load your saved setups.";
  }
}
onMounted(load);

async function save(method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>) {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    const result = await $fetch<{ id?: number; presets: EndlessPreset[] }>(URL, { method, body });
    presets.value = result.presets;
    activeId.value = result.id ?? null;
    form.value = null;
    confirmingDelete.value = false;
  } catch (err) {
    error.value = extractErrorMessage(err, "Couldn't save that.");
  } finally {
    busy.value = false;
  }
}

function pick(preset: EndlessPreset) {
  form.value = null;
  confirmingDelete.value = false;
  error.value = null;
  activeId.value = preset.id;
  emit("apply", preset);
}

async function openForm(kind: "new" | "rename") {
  form.value = kind;
  confirmingDelete.value = false;
  error.value = null;
  name.value = kind === "rename" ? (active.value?.name ?? "") : "";
  await nextTick();
  nameInput.value?.focus();
}

function submit() {
  if (form.value === "rename" && active.value) void save("PATCH", { id: active.value.id, name: name.value });
  else if (props.current) void save("POST", { name: name.value, settings: props.current });
}
</script>

<template>
  <div class="presets" role="group" aria-label="Saved setups">
    <p class="presets-label">Saved setups</p>
    <div class="presets-row">
      <button
        v-for="preset in presets"
        :key="preset.id"
        type="button"
        class="preset-chip"
        :class="{ active: active?.id === preset.id }"
        :aria-pressed="active?.id === preset.id"
        :disabled="offline && preset.settings.outsideLibrary"
        :title="offline && preset.settings.outsideLibrary ? 'Needs online mode' : describePreset(preset.settings, preset.deck?.label ?? null)"
        @click="pick(preset)"
      >
        {{ preset.name }}
      </button>
      <button v-if="loaded && form !== 'new'" type="button" class="preset-btn" :disabled="!current" @click="openForm('new')">+ Save these settings</button>
      <button v-else-if="!loaded && error" type="button" class="preset-btn" @click="load">Try again</button>
    </div>

    <form v-if="form" class="presets-row" @submit.prevent="submit">
      <input ref="nameInput" v-model="name" type="text" class="preset-name" :maxlength="PRESET_NAME_MAX" placeholder="Name, e.g. 2000s easy" aria-label="Setup name" @keydown.esc.stop="form = null" />
      <button type="submit" class="preset-btn" :disabled="busy || !name.trim() || (form === 'new' && !current)">{{ form === "new" ? "Save" : "Rename" }}</button>
      <button type="button" class="preset-btn quiet" @click="form = null">Cancel</button>
    </form>
    <p v-if="form === 'new' && current" class="presets-hint">Saves: {{ describePreset(current, currentDeck) }}</p>

    <template v-else-if="active && !form">
      <p class="presets-hint">
        <strong>{{ active.name }}</strong><template v-if="changed"> (changed)</template>: {{ describePreset(active.settings, active.deck?.label ?? null) }}
      </p>
      <p v-if="deckDeleted && changed" class="presets-hint">Its deck was deleted. Pick another source in New game, then update it.</p>
      <div v-if="confirmingDelete" class="presets-row">
        <span class="presets-hint">Delete "{{ active.name }}"?</span>
        <button type="button" class="preset-btn" :disabled="busy" @click="save('DELETE', { id: active.id })">Delete</button>
        <button type="button" class="preset-btn quiet" @click="confirmingDelete = false">Keep</button>
      </div>
      <div v-else class="presets-row">
        <button v-if="changed" type="button" class="preset-btn" :disabled="busy || !current" @click="save('PATCH', { id: active.id, settings: current })">
          Update "{{ active.name }}"
        </button>
        <button v-if="changed" type="button" class="preset-btn quiet" :disabled="offline && active.settings.outsideLibrary" @click="pick(active)">Undo changes</button>
        <button type="button" class="preset-btn quiet" @click="openForm('rename')">Rename</button>
        <button type="button" class="preset-btn quiet" @click="confirmingDelete = true">Delete</button>
      </div>
    </template>
    <p v-else-if="loaded && !presets.length && !form" class="presets-hint">Save the source, filters and difficulty you like, then bring them back with one click.</p>
    <p v-if="running && presets.length" class="presets-hint">Picking one changes the running playlist from the next song on.</p>
    <p v-if="error" class="presets-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.presets {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.presets-label {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.presets-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.presets-hint,
.presets-error {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  overflow-wrap: anywhere;
}

.presets-error {
  color: var(--fail);
  font-weight: 700;
}

.preset-chip,
.preset-btn {
  max-width: 100%;
  padding: 6px 14px;
  border: 2px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.preset-chip.active,
.preset-btn {
  border-color: var(--accent);
  color: var(--accent);
}

.preset-btn {
  border-width: 1px;
  background: transparent;
  font-size: 13px;
}

.preset-btn.quiet {
  border-color: var(--border);
  color: var(--muted);
}

.preset-chip:disabled,
.preset-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.preset-name {
  flex: 1 1 160px;
  min-width: 0;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
}
</style>
