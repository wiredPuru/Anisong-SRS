<script setup lang="ts">
import type { PartyCensorSettings, PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";

// Client copy of server/utils/partyCensorStore.ts's SavedCensorRow.
interface SavedCensor {
  key: string;
  label: string;
  boxCount: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  scannedAt: string;
}

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const MODELS: { value: PartyCensorSettings["model"]; label: string }[] = [
  { value: "haiku", label: "Haiku (lightest)" },
  { value: "sonnet", label: "Sonnet" },
  { value: "opus", label: "Opus (most usage)" },
];
const settings = computed(() => props.state.censorSettings);

function update(patch: Partial<PartyCensorSettings>) {
  emit("command", { type: "censorSettings", settings: { ...settings.value, ...patch } });
}

const saved = ref<SavedCensor[]>([]);
const loadError = ref(false);
async function loadSaved() {
  try {
    saved.value = await $fetch<SavedCensor[]>("/api/party/host/censors");
    loadError.value = false;
  } catch {
    loadError.value = true;
  }
}
onMounted(loadSaved);
// A finished scan or a removed box changes the saved list.
watch(() => props.state.queue.map((item) => (item.censor ? `${item.censor.status}${item.censor.boxes.length}` : "")).join(), loadSaved);

const totals = computed(() => ({
  tokens: saved.value.reduce((sum, row) => sum + row.inputTokens + row.outputTokens, 0),
  cost: saved.value.reduce((sum, row) => sum + row.costUsd, 0),
}));
const usageLabel = (tokens: number, cost: number) => `${tokenLabel(tokens)} tokens (about $${cost.toFixed(2)} at API prices)`;

async function forget(key: string) {
  try {
    await $fetch("/api/party/host/censor-forget", { method: "POST", body: { key } });
    await loadSaved();
  } catch {
    loadError.value = true;
  }
}
</script>

<template>
  <section class="censor" aria-labelledby="censor-title">
    <h2 id="censor-title" class="censor-title">Title cards</h2>
    <p class="censor-hint">
      Claude Code on this computer looks through the whole video and blurs the anime title, song name and artist until the reveal. A title that is large or moves blurs the whole picture while it shows. Each video is scanned once, on your Claude subscription.
    </p>
    <label class="censor-row">
      <input type="checkbox" :checked="settings.auto" @change="update({ auto: ($event.target as HTMLInputElement).checked })" />
      Scan the next 3 songs automatically
    </label>
    <fieldset class="censor-levels" :disabled="!settings.auto">
      <legend class="censor-hint">Only shows this well known (one season at a time):</legend>
      <label v-for="level in SCAN_LEVELS" :key="level" class="censor-row">
        <input type="checkbox" :checked="settings.levels.includes(level)" @change="update({ levels: toggleScanLevel(settings.levels, level) })" />
        <span>{{ SCAN_LEVEL_LABELS[level].name }} <span class="censor-hint">{{ SCAN_LEVEL_LABELS[level].shows }}</span></span>
      </label>
      <p class="censor-hint">A song you scan yourself, or one already scanned, is blurred either way.</p>
    </fieldset>
    <label class="censor-row">
      Blur strength
      <input class="censor-range" type="range" min="10" max="100" step="5" :value="settings.blur" @change="update({ blur: Number(($event.target as HTMLInputElement).value) })" />
      <span class="censor-value">{{ settings.blur }}%</span>
    </label>
    <label class="censor-row">
      Claude model
      <select :value="settings.model" @change="update({ model: ($event.target as HTMLSelectElement).value as PartyCensorSettings['model'] })">
        <option v-for="model in MODELS" :key="model.value" :value="model.value">{{ model.label }}</option>
      </select>
    </label>

    <h3 class="censor-subtitle">Saved scans ({{ saved.length }})</h3>
    <p v-if="loadError" class="censor-error" role="alert">The saved scans could not be loaded or changed.</p>
    <p v-else-if="!saved.length" class="censor-hint">Nothing scanned yet.</p>
    <template v-else>
      <p class="censor-hint">These scans used {{ usageLabel(totals.tokens, totals.cost) }}. A subscription is not charged this.</p>
      <ul class="saved">
        <li v-for="row in saved" :key="row.key" class="saved-row">
          <span class="saved-text">
            {{ row.label }}
            <span class="saved-detail">{{ row.boxCount ? `${row.boxCount} blurred` : "Nothing to blur" }} · {{ tokenLabel(row.inputTokens + row.outputTokens) }} tokens</span>
          </span>
          <button type="button" class="saved-delete" :aria-label="`Delete the scan of ${row.label}`" @click="forget(row.key)">Delete</button>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.censor {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.censor-title,
.censor-subtitle {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.censor-subtitle {
  font-size: 15px;
}

.censor-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.censor-error {
  margin: 0;
  color: var(--fail);
  font-size: 13px;
}

.censor-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.censor-levels {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0 0 0 24px;
  border: 0;
}

.censor-levels:disabled {
  opacity: 0.55;
}

.censor-range {
  flex: 1;
  max-width: 260px;
}

.censor-value {
  min-width: 44px;
}

.saved {
  max-height: 260px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.saved-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  border-top: 1px solid var(--border);
}

.saved-text {
  flex: 1;
  min-width: 0;
}

.saved-detail {
  display: block;
  color: var(--faint);
  font-size: 12px;
}

.saved-delete {
  padding: 5px 12px;
  border: 1px solid var(--fail);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--fail);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
</style>
