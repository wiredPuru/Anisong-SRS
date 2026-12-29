<script setup lang="ts">
/**
 * A number box whose value comes from the server. The host page redraws many times a minute,
 * which would otherwise put the old number back while a new one is being typed.
 */
defineProps<{ value: number }>();
const typing = ref<string | null>(null);
</script>

<template>
  <input type="number" :value="typing ?? value" @input="typing = ($event.target as HTMLInputElement).value" @change="typing = null" @blur="typing = null" />
</template>
