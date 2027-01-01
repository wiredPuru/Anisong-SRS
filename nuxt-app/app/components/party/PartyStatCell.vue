<script setup lang="ts">
const props = defineProps<{ value: number; counted?: number; label: string; disabled?: boolean }>();
/** null goes back to the counted number. */
const emit = defineEmits<{ set: [value: number | null]; invalid: [] }>();

const typing = ref<string | null>(null);
const typedOver = computed(() => props.counted !== undefined && props.counted !== props.value);

function save() {
  const text = typing.value?.trim().replace(",", ".");
  typing.value = null;
  if (text === undefined || text === String(props.value)) return;
  if (text !== "" && !Number.isFinite(Number(text))) return emit("invalid");
  if (text !== "" || typedOver.value) emit("set", text === "" ? null : Number(text));
}
</script>

<template>
  <input
    class="cell"
    :class="{ 'typed-over': typedOver }"
    inputmode="decimal"
    autocomplete="off"
    :aria-label="label"
    :title="typedOver ? `Counted ${counted}. Clear the cell to go back to that.` : undefined"
    :disabled="disabled"
    :value="typing ?? value"
    @focus="($event.target as HTMLInputElement).select()"
    @input="typing = ($event.target as HTMLInputElement).value"
    @keydown.esc.stop="typing = null"
    @change="save"
    @blur="save"
  />
</template>

<style scoped>
.cell {
  box-sizing: border-box;
  width: 100%;
  min-width: 72px;
  padding: 8px 10px;
  border: none;
  background: none;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.cell:hover {
  background: var(--surface-raised);
}

.cell.typed-over {
  color: var(--accent-secondary);
  font-weight: 700;
}
</style>
