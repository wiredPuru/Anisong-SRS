<script setup lang="ts">
import { PARTY_ICONS, type PartyIconName } from "~/utils/partyIcons";

defineProps<{ name: PartyIconName }>();
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- fixed drawings shipped with the app -->
  <svg class="party-icon" viewBox="0 0 24 24" aria-hidden="true" v-html="PARTY_ICONS[name]" />
</template>

<style scoped>
.party-icon {
  display: block;
  flex: none;
  width: 1.15em;
  height: 1.15em;
}
</style>
