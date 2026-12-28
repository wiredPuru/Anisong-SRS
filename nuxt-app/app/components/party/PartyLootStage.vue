<script setup lang="ts">
import { groupTowers } from "~/utils/partyLootWalk";
import { clockLabel } from "~/utils/partyVideoCopy";
import type { PartyJoinInfo } from "~/composables/usePartyDisplay";

/** The whole looting box on the big screen, over the paused game. */
defineProps<{ join: PartyJoinInfo | null }>();

const stage = usePartyLootStage();
const ground = computed(() => groupTowers(stage.value?.cards ?? []));
/** Characters are drawn for a box this wide, so they stay readable however big the real one is. */
const DRAWN_FOR = 820;
const box = useTemplateRef<HTMLElement>("box");
const width = ref(0);
let watcher: ResizeObserver | null = null;
onMounted(() => {
  watcher = new ResizeObserver(([entry]) => (width.value = entry?.contentRect.width ?? 0));
  watcher.observe(box.value!);
});
onBeforeUnmount(() => watcher?.disconnect());

const secondsLeft = computed(() => (stage.value?.msLeft == null ? null : Math.ceil(stage.value.msLeft / 1000)));
const headline = computed(() => {
  if (secondsLeft.value !== null) return clockLabel(secondsLeft.value);
  return stage.value?.phase === "over" ? "Time's up!" : "Get ready to loot";
});
const hint = computed(() => {
  if (stage.value?.phase === "looting") return "Walk up to a card to see its anime. First to grab it owns it! A tower lets you choose from five.";
  return stage.value?.phase === "over" ? "The quiz is made of the songs you collected." : "Your phone is your character. Have a look around!";
});
</script>

<template>
  <section class="stage" aria-label="Looting box">
    <div class="side">
      <p class="headline" :class="{ clock: secondsLeft !== null, urgent: secondsLeft !== null && secondsLeft <= 10 }">{{ headline }}</p>
      <p class="hint">{{ hint }}</p>
      <div v-if="join && stage?.phase !== 'over'" class="join">
        <p>Join on your phone</p>
        <p v-for="url in join.urls" :key="url" class="url">{{ url }}</p>
      </div>
    </div>
    <div ref="box" class="box">
      <div v-if="stage" class="world" :style="{ '--size': stage.size, '--zoom': width / stage.size, '--grow': stage.size / DRAWN_FOR }">
        <PartyLootTower v-for="tower in ground.towers" :key="`tower-${tower.id}`" class="tower" :left="tower.left" :style="{ '--x': tower.x, '--y': tower.y }" />
        <span v-for="card in ground.loose" :key="card.id" class="card" :style="{ '--x': card.x, '--y': card.y }" aria-hidden="true">?</span>
        <PartyLootWalker
          v-for="player in stage.players"
          :id="player.id"
          :key="player.id"
          class="player"
          :name="player.name"
          :away="player.away"
          :style="{ '--x': player.x, '--y': player.y }"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
/* The phones' colours, since a display theme's text is made for its own cards. */
.stage {
  --bg: #191c25;
  --surface-raised: #323747;
  --surface-sunken: #161922;
  --text: #f4f1ea;
  --muted: #c3c6d2;
  --accent: #b79bff;
  --star: #ffd166;
  --fail: #ff7d8c;
  --side: min(92vh, 66vw);
  position: absolute;
  inset: 0;
  z-index: var(--z-chrome);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3vw;
  background: var(--bg);
  color: var(--text);
}

.side {
  display: grid;
  gap: 2vh;
  width: 24vw;
}

.side p {
  margin: 0;
}

.headline {
  font-family: var(--font-display);
  font-size: 6vh;
  line-height: 1.1;
}

.clock {
  font-size: 13vh;
  font-variant-numeric: tabular-nums;
}

.urgent {
  color: var(--fail);
}

.hint {
  color: var(--muted);
  font-size: 2.8vh;
}

.join {
  display: grid;
  gap: 0.6vh;
  color: var(--muted);
  font-size: 2.2vh;
}

.url {
  color: var(--text);
  font-weight: 700;
  overflow-wrap: anywhere;
}

.box {
  position: relative;
  flex: none;
  width: var(--side);
  height: var(--side);
  border: 0.7vh solid var(--accent);
  border-radius: 2.4vh;
  background: var(--surface-raised);
}

/* In the box's own units, scaled to fit the screen. */
.world {
  position: absolute;
  left: 0;
  top: 0;
  width: calc(var(--size) * 1px);
  height: calc(var(--size) * 1px);
  transform-origin: 0 0;
  transform: scale(var(--zoom));
}


.card {
  position: absolute;
  left: -30px;
  top: -38px;
  display: grid;
  place-items: center;
  width: 60px;
  height: 76px;
  border-radius: 12px;
  background: var(--star);
  color: var(--bg);
  font-size: 38px;
  font-weight: 700;
  /* Smaller than the players, or a full box has no floor left. */
  transform: translate(calc(var(--x) * 1px), calc(var(--y) * 1px)) scale(calc(var(--grow) * 0.6));
}

.tower {
  transform: translate(calc(var(--x) * 1px), calc(var(--y) * 1px)) scale(calc(var(--grow) * 0.6));
}

/* Positions arrive five times a second; this fills in between them. */
.player {
  transform: translate(calc(var(--x) * 1px), calc(var(--y) * 1px)) scale(var(--grow));
  transition: transform 0.25s linear;
}
</style>
