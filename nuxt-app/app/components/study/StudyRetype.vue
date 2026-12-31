<script setup lang="ts">
import { retypeMatches, type RetypePart } from "~/utils/retypeAnswer";

// The answers a round missed, typed out in full before Next unlocks.
const props = defineProps<{ parts: RetypePart[]; disabled: boolean }>();
const emit = defineEmits<{ "update:done": [boolean]; continue: [] }>();

const typed = reactive<Partial<Record<RetypePart["category"], string>>>({});
// Set by Enter on an unfinished box, cleared by the next edit.
const rejected = ref<RetypePart["category"] | null>(null);
const inputs = ref<HTMLInputElement[]>([]);
const baseId = useId();

const matched = computed(() => props.parts.map((part) => retypeMatches(part, typed[part.category] ?? "")));
const done = computed(() => matched.value.every(Boolean));
watch(done, (value) => emit("update:done", value), { immediate: true });

function focus() {
  const next = matched.value.indexOf(false);
  inputs.value[next === -1 ? 0 : next]?.focus({ preventScroll: true });
}

function onKeydown(event: KeyboardEvent, index: number) {
  if (event.key === "Escape") {
    (event.target as HTMLInputElement).blur();
    return;
  }
  if (event.key !== "Enter" || shouldIgnoreAnswerKey(props.disabled, event.isComposing, false, event.repeat)) return;
  event.preventDefault();
  if (!matched.value[index]) rejected.value = props.parts[index]!.category;
  else if (done.value) emit("continue");
  else focus();
}

onMounted(() => nextTick(focus));
defineExpose({ focus });
</script>

<template>
  <div class="retype" role="group" aria-label="Type what you missed to continue">
    <div
      v-for="(part, index) in parts"
      :key="part.category"
      class="retype-part"
      :class="{ ok: matched[index], rejected: rejected === part.category }"
    >
      <label :for="`${baseId}-${part.category}`">
        <span class="retype-kind">Type the {{ part.category === "slot" ? "OP/ED number" : part.label.toLowerCase() }}</span>
        <strong>{{ part.target }}</strong>
      </label>
      <div class="retype-field">
        <input
          :id="`${baseId}-${part.category}`"
          ref="inputs"
          v-model="typed[part.category]"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          :aria-invalid="rejected === part.category"
          @input="rejected = null"
          @keydown.stop="onKeydown($event, index)"
        />
        <span v-if="matched[index]" class="retype-mark" role="img" aria-label="Matches">✓</span>
        <span v-else-if="rejected === part.category" class="retype-mark" role="status">Not quite</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.retype {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
  gap: 10px 12px;
  min-width: 0;
}

.retype-part {
  display: grid;
  align-content: end;
  gap: 5px;
  min-width: 0;
}

label {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 8px;
  min-width: 0;
  font-size: 14px;
}

label strong { overflow-wrap: anywhere; }
.retype-kind { color: var(--muted); font-size: 12px; }

.retype-field { position: relative; }

input {
  box-sizing: border-box;
  width: 100%;
  padding: 10px 70px 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  font-size: 16px;
}

input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ok input { border-color: var(--pass); }
.rejected input { border-color: var(--fail); }

.retype-mark {
  position: absolute;
  top: 50%;
  right: 12px;
  transform: translateY(-50%);
  color: var(--fail);
  font-size: 12px;
  font-weight: 700;
  pointer-events: none;
}

.ok .retype-mark { color: var(--pass); font-size: 16px; }
</style>
