<script setup lang="ts">
/** One player's phone at a real phone's size, shrunk to the room it gets. */
const props = defineProps<{ playerId: number; name: string; play: boolean; ask: boolean; hide: boolean }>();

const PHONE_WIDTH = 400;
const src = computed(() => `/party/phone?player=${props.playerId}${props.play ? "&play=1" : ""}${props.ask ? "&ask=1" : ""}${props.hide && !props.play ? "&hide=1" : ""}`);

const box = ref<HTMLElement | null>(null);
const scale = ref(1);
let observer: ResizeObserver | null = null;
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    if (entry?.contentRect.width) scale.value = entry.contentRect.width / PHONE_WIDTH;
  });
  if (box.value) observer.observe(box.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div ref="box" class="phone-box" :class="{ play }">
    <iframe :key="src" class="phone-frame" :title="play ? `${name}'s phone, played from here` : `What ${name} sees`" :src="src" :style="{ '--phone-scale': scale }" />
  </div>
</template>

<style scoped>
.phone-box {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 7;
  overflow: hidden;
  border: 4px solid var(--outline);
  border-radius: 20px;
  background: #191c25;
}

.phone-box.play {
  border-color: var(--accent);
}

.phone-frame {
  position: absolute;
  inset: 0 auto auto 0;
  width: 400px;
  height: 700px;
  border: none;
  transform: scale(var(--phone-scale));
  transform-origin: 0 0;
}
</style>
