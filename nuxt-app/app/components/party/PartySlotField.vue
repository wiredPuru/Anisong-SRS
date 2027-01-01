<script setup lang="ts">
import { parseTypedSlot, TYPED_SLOT_MAX } from "~/utils/partyMarks";

const props = defineProps<{ types: ("OP" | "ED" | "IN")[]; points: number }>();
/** "OP1", "ED2", "IN", or empty until the player picks one. */
const slot = defineModel<string>({ required: true });

const KINDS = [
  { id: "OP", label: "Opening" },
  { id: "ED", label: "Ending" },
  { id: "IN", label: "Insert" },
] as const;

const kinds = computed(() => KINDS.filter(({ id }) => props.types.includes(id)));
const label = computed(() => {
  const names = kinds.value.map((kind, index) => (index ? kind.label.toLowerCase() : kind.label));
  return names.length > 2 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names.join(" or ");
});
const labelId = useId();
const picked = computed(() => parseTypedSlot(slot.value));
const number = ref(picked.value?.number || 1);

function pick(kind: (typeof KINDS)[number]["id"]) {
  slot.value = kind === "IN" ? "IN" : `${kind}${number.value}`;
}

function setNumber(next: number) {
  number.value = Math.min(TYPED_SLOT_MAX, Math.max(1, next));
  if (picked.value) pick(picked.value.type);
}

function onInput(event: Event) {
  const next = Number((event.target as HTMLInputElement).value);
  if (Number.isInteger(next) && next > 0) setNumber(next);
}

function onBlur(event: Event) {
  (event.target as HTMLInputElement).value = String(number.value);
}
</script>

<template>
  <div class="slot-field">
    <span :id="labelId" class="slot-label"><span><PartyMarkTags :marks="['slot']" aria-hidden="true" /> {{ label }}</span> <span class="worth">+{{ points }}</span></span>
    <small>Bonus requires a correct anime guess.</small>
    <div class="kinds" role="group" :aria-labelledby="labelId">
      <button v-for="kind in kinds" :key="kind.id" type="button" class="kind" :class="{ on: picked?.type === kind.id }" :aria-pressed="picked?.type === kind.id" @click="pick(kind.id)">
        {{ kind.label }}
      </button>
    </div>
    <div v-if="picked && picked.type !== 'IN'" class="number">
      <span>Number</span>
      <button type="button" class="step" aria-label="Lower number" :disabled="number <= 1" @click="setNumber(number - 1)">−</button>
      <input type="number" inputmode="numeric" min="1" :max="TYPED_SLOT_MAX" :value="number" :aria-label="picked.type === 'OP' ? 'Opening number' : 'Ending number'" @input="onInput" @blur="onBlur" />
      <button type="button" class="step" aria-label="Higher number" :disabled="number >= TYPED_SLOT_MAX" @click="setNumber(number + 1)">+</button>
    </div>
  </div>
</template>

<style scoped>
.slot-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.slot-label {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
  font-weight: 700;
}

.worth {
  color: var(--pass);
}

.kinds {
  display: flex;
  gap: 8px;
}

.kind,
.step,
.number input {
  min-height: 48px;
  border: 2px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 16px;
  font-weight: 700;
}

.kind {
  flex: 1;
}

.kind.on {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}

.number {
  display: flex;
  align-items: center;
  gap: 8px;
}

.number > span {
  flex: 1;
  color: var(--muted);
}

.step {
  width: 48px;
  font-size: 22px;
}

.step:disabled {
  opacity: 0.4;
}

.number input {
  width: 64px;
  text-align: center;
}
</style>
