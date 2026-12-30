<script setup lang="ts">
defineProps<{
  aniListId: number;
  animeTitle: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
  hidden?: boolean;
  startRow?: string | null;
}>();
const emit = defineEmits<{ close: []; previewing: [on: boolean] }>();

const panelRef = ref<HTMLElement | null>(null);

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") emit("close");
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  panelRef.value?.focus();
});
onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <div ref="panelRef" class="panel" role="dialog" aria-modal="true" aria-label="Openings and endings" tabindex="-1">
      <button type="button" class="close-btn" aria-label="Close" @click="emit('close')">✕</button>
      <StudyThemeHistory
        :ani-list-id="aniListId"
        :anime-title="animeTitle"
        :song-title="songTitle"
        :artist-name="artistName"
        :theme-slot="themeSlot"
        :hidden="hidden"
        :start-row="startRow"
        @previewing="emit('previewing', $event)"
      />
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  background: var(--scrim);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  z-index: var(--z-above-immersive);
}

.panel {
  position: relative;
  width: 100%;
  max-width: 640px;
  max-height: min(760px, 85vh);
  display: flex;
  flex-direction: column;
  padding: 28px;
  border-radius: calc(var(--radius) + 8px);
  background: var(--bg);
  border: 1px solid var(--outline);
  box-shadow: var(--shadow-soft);
}

.panel:focus {
  outline: none;
}

.close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-size: 16px;
  cursor: pointer;
}
</style>
