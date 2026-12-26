<script setup lang="ts">
import type { PartyCensorBox, PartyHostCommand, PartySongCensor } from "~/composables/usePartyHost";

const props = defineProps<{ index: number; censor: PartySongCensor | null }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const KIND_LABELS: Record<PartyCensorBox["kind"], string> = { anime: "Anime title", song: "Song name", artist: "Artist" };
const status = computed(() => queueCensorStatus({ censor: props.censor }));
const busy = computed(() => props.censor?.status === "queued" || props.censor?.status === "scanning");
const boxes = computed(() => props.censor?.boxes ?? []);

// The box's own values are in the address, so a removed box never leaves its
// picture on the one that takes its place.
const stillSrc = (box: PartyCensorBox, i: number) =>
  `/api/party/host/censor-still?${new URLSearchParams({ index: String(props.index), box: String(i), key: props.censor!.key, v: `${box.start}-${box.end}-${box.x}-${box.y}` })}`;
const isWhole = (box: PartyCensorBox) => box.w >= 1 && box.h >= 1;
const outline = (box: PartyCensorBox) => ({ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` });
</script>

<template>
  <div class="review">
    <div class="review-head">
      <p class="review-status" :class="{ failed: status.key === 'failed' }">{{ status.label }}</p>
      <button type="button" class="review-btn" :disabled="busy" @click="emit('command', { type: 'censorScan', index })">
        {{ censor ? "Scan again" : "Scan titles" }}
      </button>
      <button v-if="boxes.length > 1" type="button" class="review-btn danger" @click="emit('command', { type: 'censorRemove', index })">Remove all</button>
    </div>
    <ul v-if="boxes.length" class="review-list">
      <li v-for="(box, i) in boxes" :key="stillSrc(box, i)" class="review-box">
        <span class="still">
          <img :src="stillSrc(box, i)" alt="" loading="lazy" />
          <span class="still-outline" :style="outline(box)" />
        </span>
        <span class="review-text">{{ KIND_LABELS[box.kind] }}{{ isWhole(box) ? " (whole picture)" : "" }}<br />{{ clipTimeLabel(box.start) }} to {{ clipTimeLabel(box.end) }}</span>
        <button type="button" class="review-btn danger" :aria-label="`Remove the ${KIND_LABELS[box.kind].toLowerCase()} blur at ${clipTimeLabel(box.start)}`" @click="emit('command', { type: 'censorRemove', index, box: i })">
          Remove
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.review {
  flex-basis: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.review-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.review-status {
  margin: 0;
  flex: 1 1 140px;
  color: var(--muted);
  font-size: 13px;
}

.review-status.failed {
  color: var(--fail);
}

.review-btn {
  padding: 5px 12px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.review-btn.danger {
  border-color: var(--fail);
  color: var(--fail);
}

.review-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.review-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.review-box {
  display: flex;
  align-items: center;
  gap: 10px;
}

.still {
  position: relative;
  flex: none;
  width: 128px;
  min-height: 48px;
  background: var(--surface-raised);
}

.still img {
  display: block;
  width: 100%;
}

.still-outline {
  position: absolute;
  border: 2px solid var(--fail);
  border-radius: 3px;
}

.review-text {
  flex: 1;
  min-width: 0;
  font-size: 13px;
}
</style>
