<script setup lang="ts">
const props = defineProps<{ text: string; size: number; divided?: boolean }>();

const lines = computed(() => props.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean));
</script>

<template>
  <section class="rules" :class="{ divided }" :style="{ '--rules-scale': size / 100 }" aria-label="Rules">
    <h2 class="kai-banner kai-banner-neutral rules-title">Rules</h2>
    <ul class="rules-list">
      <li v-for="(line, i) in lines" :key="i">{{ line }}</li>
    </ul>
  </section>
</template>

<style scoped>
.rules {
  display: flex;
  flex-direction: column;
  gap: calc(10px * var(--rules-scale));
}

.rules.divided {
  padding-bottom: 10px;
  border-bottom: 2px dashed var(--border);
}

.rules-title {
  align-self: flex-start;
  margin: 0;
  color: var(--muted);
  font-size: calc(clamp(16px, 1.6vw, 2.41vh) * var(--rules-scale));
}

.rules-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: calc(4px * var(--rules-scale));
  font-size: calc(clamp(14px, 1.3vw, 2.1vh) * var(--rules-scale));
  line-height: 1.3;
  overflow-wrap: anywhere;
}
</style>
