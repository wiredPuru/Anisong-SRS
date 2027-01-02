<script setup lang="ts">
import type { ListenMediaCard } from "~/utils/listenRequests";
import type { ListenPlayerPort, ListenSlot } from "~/composables/useListenPlayback";
import type { ManagedPlaybackSnapshot } from "~/utils/managedPlayback";

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  card: ListenMediaCard;
  presentationKey: number;
  managedMode: boolean;
  slots: ListenSlot[];
  tailHideVideo?: boolean;
  tailHideCover?: boolean;
  // The incoming picture's opacity during a dissolve; null leaves the stack as is.
  dissolve?: number | null;
}>();
const emit = defineEmits<{
  "attach": [id: number, port: ListenPlayerPort];
  "report": [id: number, snapshot: ManagedPlaybackSnapshot];
  "local-path-updated": [{ cardId: number; kind: "video" | "audio"; localPath: string }];
  "local-path-cleared": [{ cardId: number; kind: "video" | "audio" }];
  "source-switched": [{ cardId: number; videoUrl: string | null; audioUrl: string | null }];
  "always-audio": [cardId: number];
  "update:media-kind": ["video" | "audio"];
  "playback-started": [key: number];
  "playback-paused": [key: number];
  "playback-ended": [key: number];
}>();

// One master volume for both slots; the saved level is only written by the
// foreground player's own slider, never by a temporary fade.
const VOLUME_STORAGE_KEY = "gaqSrs:playerVolume";
const masterVolume = ref(1);
onMounted(() => {
  try {
    const stored = Number(localStorage.getItem(VOLUME_STORAGE_KEY) ?? 1);
    if (Number.isFinite(stored) && stored >= 0 && stored <= 1) masterVolume.value = stored;
  } catch {
    // Storage can be unavailable; full volume for this visit.
  }
});

type MediaTime = { currentTime: number; duration: number | null };
type ClockSource = { getMediaTime(): MediaTime | null; playIfPaused(): void };

const slotPlayers = new Map<number, ClockSource>();
function bindPort(slot: ListenSlot, instance: unknown) {
  if (!instance) {
    slotPlayers.delete(slot.id);
    return;
  }
  slotPlayers.set(slot.id, instance as ClockSource);
  emit("attach", slot.id, instance as ListenPlayerPort);
}

// The outgoing slot keeps the veil state it had when it left the foreground.
const attrs = useAttrs();
const plainPlayer = ref<({ pause(): void } & ClockSource) | null>(null);

// The outgoing Mix slot is never asked, so lyrics cannot run on the other song's clock.
function mediaTime(cardId: number): MediaTime | null {
  if (!props.managedMode) return props.card.id === cardId ? (plainPlayer.value?.getMediaTime() ?? null) : null;
  const matching = props.slots.filter((candidate) => candidate.card.id === cardId && candidate.role !== "tail");
  const slot = matching.find((candidate) => candidate.role === "foreground") ?? matching[0];
  return slot ? (slotPlayers.get(slot.id)?.getMediaTime() ?? null) : null;
}

function resume() {
  if (!props.managedMode) return plainPlayer.value?.playIfPaused();
  const front = props.slots.find((slot) => slot.role === "foreground");
  if (front) slotPlayers.get(front.id)?.playIfPaused();
}
defineExpose({ pause: () => plainPlayer.value?.pause(), resume, mediaTime });
function veil(slot: ListenSlot, name: "hideVideo" | "hideCover") {
  if (slot.role === "tail") return name === "hideVideo" ? props.tailHideVideo : props.tailHideCover;
  const kebab = name === "hideVideo" ? "hide-video" : "hide-cover";
  return Boolean(attrs[kebab] ?? attrs[name]);
}

function forwardPlayback(event: "playback-started" | "playback-paused" | "playback-ended", owner: number | undefined, managed: boolean) {
  if (managed !== props.managedMode) return;
  const active = managed ? props.slots.find((slot) => slot.role === "foreground")?.id : props.presentationKey;
  if (owner === active) emit(event, props.presentationKey);
}

function adopt(slot: ListenSlot) {
  return slot.role === "foreground";
}
</script>

<template>
  <StudyMediaPlayer
    v-if="!managedMode"
    ref="plainPlayer"
    :key="presentationKey"
    :event-key="presentationKey"
    v-bind="$attrs"
    @playback-started="forwardPlayback('playback-started', $event, false)"
    @playback-paused="forwardPlayback('playback-paused', $event, false)"
    @playback-ended="forwardPlayback('playback-ended', $event, false)"
    :card="card"
    :read-only="card.libraryCardId === null"
    @local-path-updated="emit('local-path-updated', { cardId: card.id, ...$event })"
    @local-path-cleared="emit('local-path-cleared', { cardId: card.id, ...$event })"
    can-switch-source
    @source-switched="emit('source-switched', { cardId: card.id, ...$event })"
    @always-audio="emit('always-audio', card.id)"
    @update:media-kind="emit('update:media-kind', $event)"
  >
    <template #error-actions><slot name="error-actions" /></template>
  </StudyMediaPlayer>
  <div
    v-else
    class="mix-stack"
    :class="{ dissolving: dissolve != null }"
    :style="dissolve != null ? { '--incoming-opacity': dissolve, '--tail-opacity': 1 } : undefined"
  >
    <StudyMediaPlayer
      v-for="slot in slots"
      :key="slot.id"
      :event-key="slot.id"
      :ref="(instance: unknown) => bindPort(slot, instance)"
      v-bind="$attrs"
      @playback-started="forwardPlayback('playback-started', $event, true)"
      @playback-paused="forwardPlayback('playback-paused', $event, true)"
      @playback-ended="forwardPlayback('playback-ended', $event, true)"
      :card="slot.card"
      :read-only="slot.card.libraryCardId === null"
      :hide-video="veil(slot, 'hideVideo')"
      :hide-cover="veil(slot, 'hideCover')"
      :ghost="slot.role === 'tail'"
      :audio-only="slot.audioOnly"
      :random-start="slot.randomStart"
      :play-length="slot.playLength"
      :auto-download="slot.origin === 'foreground' && Boolean($attrs['auto-download'] ?? $attrs.autoDownload)"
      :managed="{ presentationId: slot.id, role: slot.role }"
      :master-volume="masterVolume"
      @managed-state="emit('report', slot.id, $event)"
      @update:master-volume="masterVolume = $event"
      @local-path-updated="emit('local-path-updated', { cardId: slot.card.id, ...$event })"
      @local-path-cleared="emit('local-path-cleared', { cardId: slot.card.id, ...$event })"
      can-switch-source
      @source-switched="emit('source-switched', { cardId: slot.card.id, ...$event })"
      @always-audio="emit('always-audio', slot.card.id)"
      @update:media-kind="adopt(slot) && emit('update:media-kind', $event)"
    >
      <template #error-actions><slot name="error-actions" /></template>
    </StudyMediaPlayer>
  </div>
</template>

<style scoped>
/* Both pictures share one cell so the outgoing song can stay beneath the
   incoming one. The properties are the hooks the dissolve drives; at their
   defaults the incoming picture is opaque and the outgoing one invisible. */
.mix-stack {
  --incoming-opacity: 1;
  --tail-opacity: 0;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  min-height: 0;
  min-width: 0;
}

.mix-stack :deep(.player-card) {
  grid-area: 1 / 1;
  min-width: 0;
  position: relative;
  z-index: 1;
  opacity: var(--incoming-opacity);
}

/* Ambient mode makes the frame transparent, which would let the outgoing picture
   show through letterbox bars; a dissolve gives the incoming frame a backdrop. */
.mix-stack.dissolving :deep(.player-card:not(.ghost) .player-frame) {
  background-color: var(--surface-sunken);
}

.mix-stack :deep(.player-card.ghost) {
  z-index: 0;
  opacity: var(--tail-opacity);
}
</style>
