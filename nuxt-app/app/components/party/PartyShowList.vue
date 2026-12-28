<script setup lang="ts">
import type { PartyHistoryShow } from "~/composables/usePartyDisplay";
import { measureRows, scrollToRow } from "~/utils/partyShowList";

/** The show's openings and endings on the display, following the host's scrolling, or scrolled here. */
const props = defineProps<{ shows: PartyHistoryShow[]; line: number }>();
const box = ref<HTMLElement | null>(null);

function follow(behavior: ScrollBehavior) {
  if (!box.value) return;
  box.value.scrollTo({ top: scrollToRow(measureRows(box.value), props.line, box.value), behavior });
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
watch(() => props.line, () => follow(calm() ? "auto" : "smooth"), { flush: "post" });
onMounted(() => follow("auto"));
</script>

<template>
  <section class="show-list">
    <div ref="box" class="show-list-scroll">
      <PartyThemeHistory :shows="shows" unfolded />
    </div>
  </section>
</template>

<style scoped>
.show-list {
  width: calc(min(58vh, 36vw) * var(--piece-width, 1));
  padding: clamp(8px, 1vw, 1.4vh);
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--glass-surface-panel);
  box-shadow: var(--shadow-soft);
}

.show-list-scroll {
  --history-size: clamp(14px, 1.3vw, 2vh);
  position: relative;
  max-height: 56vh;
  overflow-y: auto;
  overscroll-behavior: contain;
  /* The layout frame around it lets the pointer through. */
  pointer-events: auto;
}

/* Always drawn when there is more, as a screen across the room has no other hint. */
.show-list-scroll::-webkit-scrollbar {
  width: 0.7vh;
}

.show-list-scroll::-webkit-scrollbar-thumb {
  border-radius: var(--radius-pill);
  background: var(--outline);
}
</style>
