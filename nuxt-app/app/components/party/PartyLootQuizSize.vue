<script setup lang="ts">
/** The most songs a looting quiz plays; 0 plays everything that was collected. */
const size = defineModel<number>({ required: true });

const MAX = 200;
const last = ref(size.value || 30);
watch(size, (value) => {
  if (value) last.value = value;
});

function setSize(input: HTMLInputElement) {
  const value = Math.round(Number(input.value));
  if (input.value.trim() && Number.isFinite(value)) size.value = Math.min(MAX, Math.max(1, value));
  input.value = String(size.value);
}
</script>

<template>
  <div class="size">
    <label class="limit"><input type="checkbox" :checked="size > 0" @change="size = ($event.target as HTMLInputElement).checked ? last : 0" /> Limit the quiz to</label>
    <PartyNumberInput class="songs" step="1" min="1" :max="MAX" :value="size || last" :disabled="!size" aria-label="Songs in the quiz" @change="setSize($event.target as HTMLInputElement)" />
    <span>songs, shared evenly between players</span>
  </div>
</template>

<style scoped>
.size {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 15px;
}

.limit {
  display: flex;
  align-items: center;
  gap: 8px;
}

.songs {
  width: 76px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
  font-size: 17px;
}

.songs:disabled {
  opacity: 0.5;
}
</style>
