<script setup lang="ts">
// The host panel frames this page, so the phone's own screen-size rules apply to it.
definePageMeta({ layout: "party" });
useHead({ title: "GAQ Party - Phone view" });

const { query } = useRoute();
const playerId = Number(query.player) || 0;
const ask = query.ask === "1";
/** A player the host plays; every other phone is only looked at. */
const playing = query.play === "1";
const player = playing ? usePartyPlayer({ id: playerId, ask }) : usePartyPhonePreview(playerId, { ask, hide: query.hide === "1" });
// A seat's only way in is Phone view's own "Add a player".
const ended = computed(() => playing && (player.view.value === "join" || player.view.value === "kicked"));
</script>

<template>
  <p v-if="ended" class="ended">This player is no longer in the game. Add them again in Phone view to keep playing.</p>
  <PartyPlayerScreen v-else :player="player" :preview="!playing" />
</template>

<style scoped>
.ended {
  margin: 0;
  padding: 40px 24px;
  color: var(--muted);
  text-align: center;
}
</style>
