<script setup lang="ts">
import { lastPart, replaceLastPart } from "~/utils/lastPart";
import type { TypedField } from "~/utils/partyMarks";

const api = usePartyPlayerApi();
const props = defineProps<{ field: Exclude<TypedField, "slot">; label: string; points: number }>();
const text = defineModel<string>({ required: true });
const emit = defineEmits<{ enter: [] }>();

const SEARCH_DELAY_MS = 150;

const listId = useId();
const input = ref<HTMLInputElement | null>(null);
const results = ref<string[]>([]);
const open = ref(false);
const active = ref(-1);
const loading = ref(false);
const composing = ref(false);
let timer: ReturnType<typeof setTimeout> | null = null;
let request = 0;
// A song can have several artists, so that box takes a list and searches the name being typed.
const isList = computed(() => props.field === "artist");
const searched = computed(() => (isList.value ? lastPart(text.value) : text.value.trim()));

function clear() {
  if (timer) clearTimeout(timer);
  request += 1;
  loading.value = false;
  results.value = [];
  active.value = -1;
}

function search() {
  if (timer) clearTimeout(timer);
  active.value = -1;
  const query = searched.value;
  if (query.length < 2) return clear();
  const run = ++request;
  loading.value = true;
  timer = setTimeout(async () => {
    try {
      const found = await $fetch<{ results: string[] }>(api("suggest"), { query: { field: props.field, q: query } });
      if (run === request) results.value = found.results;
    } catch {
      // Suggestions are only a help; what was typed still counts.
      if (run === request) results.value = [];
    } finally {
      if (run === request) loading.value = false;
    }
  }, SEARCH_DELAY_MS);
}

function onInput() {
  open.value = true;
  if (!composing.value) search();
}

function choose(name: string) {
  text.value = isList.value ? replaceLastPart(text.value, name) : name;
  open.value = false;
  clear();
}

const { holdEnter } = useEnterPicksTop<string>({
  enabled: () => true, query: searched, results, loading, open, active,
  names: (name) => [name],
  choose,
  settled: () => emit("enter"),
});

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing || composing.value) return;
  if (event.key === "Escape") open.value = false;
  else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.value.length) {
    event.preventDefault();
    open.value = true;
    const step = event.key === "ArrowDown" ? 1 : -1;
    active.value = active.value < 0 ? (step === 1 ? 0 : results.value.length - 1) : (active.value + step + results.value.length) % results.value.length;
    void nextTick(() => document.getElementById(`${listId}-${active.value}`)?.scrollIntoView({ block: "nearest" }));
  } else if (event.key === "Enter") {
    event.preventDefault();
    if (event.repeat || holdEnter()) return;
    const picked = open.value ? results.value[active.value] : undefined;
    if (picked) choose(picked);
    open.value = false;
    emit("enter");
  }
}

defineExpose({ focus: () => input.value?.focus(), blur: () => input.value?.blur() });
onBeforeUnmount(clear);
</script>

<template>
  <div class="answer-field">
    <label :for="`${listId}-input`"><span><PartyMarkTags :marks="[field]" aria-hidden="true" /> {{ label }}</span> <span class="worth">+{{ points }}</span></label>
    <input
      :id="`${listId}-input`"
      ref="input"
      v-model="text"
      type="text"
      role="combobox"
      maxlength="200"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="next"
      aria-autocomplete="list"
      :aria-expanded="open && results.length > 0"
      :aria-controls="listId"
      :aria-activedescendant="open && active >= 0 ? `${listId}-${active}` : undefined"
      @input="onInput"
      @keydown="onKeydown"
      @compositionstart="composing = true"
      @compositionend="composing = false; search()"
      @focus="open = true"
      :aria-describedby="isList ? `${listId}-hint` : undefined"
      @blur="open = false"
    />
    <small v-if="isList" :id="`${listId}-hint`" class="field-hint">More than one artist? Put a comma between them. One right name is enough, but a wrong one loses it.</small>
    <ul v-if="open && results.length" :id="listId" role="listbox" :aria-label="`${label} suggestions`">
      <li
        v-for="(name, index) in results"
        :id="`${listId}-${index}`"
        :key="name"
        role="option"
        :aria-selected="active === index"
        :class="{ active: active === index }"
        @mousedown.prevent
        @click="choose(name)"
      >
        {{ name }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.answer-field {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

label {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 700;
}

.field-hint {
  color: var(--muted);
  font-size: 13px;
}

.worth {
  color: var(--pass);
}

input {
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 18px;
}

ul {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  left: 0;
  z-index: 5;
  max-height: 240px;
  margin: 0;
  padding: 4px;
  overflow-y: auto;
  border: 2px solid var(--outline);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  box-shadow: var(--shadow-soft);
  list-style: none;
}

li {
  padding: 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  overflow-wrap: anywhere;
}

li:hover,
li.active {
  background: var(--accent);
  color: var(--accent-ink);
}
</style>
