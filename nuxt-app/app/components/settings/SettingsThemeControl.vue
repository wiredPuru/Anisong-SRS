<script setup lang="ts">
import { APP_THEMES } from "~/utils/appTheme";

const { id, snow, setTheme, setSnow } = useAppTheme();
</script>

<template>
  <div class="themes" role="radiogroup" aria-label="Theme">
    <button
      v-for="theme in APP_THEMES"
      :key="theme.id"
      type="button"
      role="radio"
      class="theme-card"
      :class="{ on: id === theme.id }"
      :aria-checked="id === theme.id"
      @click="setTheme(theme.id)"
    >
      <span
        class="preview"
        :style="{ '--sw-bg': theme.swatch[0], '--sw-panel': theme.swatch[1], '--sw-accent': theme.swatch[2], '--sw-text': theme.swatch[3] }"
        aria-hidden="true"
      >
        <span class="preview-panel"><span class="preview-line" /><span class="preview-line short" /></span>
      </span>
      <strong>{{ theme.label }}</strong>
      <small>{{ theme.hint }}</small>
    </button>
  </div>
  <label v-if="id === 'christmas'" class="snow">
    <input type="checkbox" :checked="snow" @change="setSnow(($event.target as HTMLInputElement).checked)" />
    Falling snow
  </label>
</template>

<style scoped>
.themes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
  gap: 14px;
}

.snow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  cursor: pointer;
}

.theme-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px;
  border: 2px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: 400 15px var(--font-sans);
  text-align: left;
  cursor: pointer;
}

.theme-card:hover {
  border-color: var(--muted);
}

.theme-card.on {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-glow);
}

.theme-card small {
  color: var(--muted);
  font-size: 13px;
}

.preview {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  height: 90px;
  margin-bottom: 6px;
  padding: 12px;
  border-radius: var(--radius-xs);
  background: var(--sw-bg);
}

.preview-panel {
  display: grid;
  gap: 6px;
  width: 70%;
  padding: 10px 12px;
  border: 2px solid var(--sw-accent);
  border-radius: 8px;
  background: var(--sw-panel);
}

.preview-line {
  height: 6px;
  border-radius: 3px;
  background: var(--sw-text);
}

.preview-line.short {
  width: 55%;
  background: var(--sw-accent);
}
</style>
