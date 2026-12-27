<script setup lang="ts">
// The host panel frames this page, so the phone's own screen-size rules apply to it.
definePageMeta({ layout: "party" });
useHead({ title: "GAQ Party - Phone view" });

const route = useRoute();
const player = usePartyPhonePreview(Number(route.query.player) || 0);
</script>

<template>
  <PartyPlayerScreen :player="player" preview />
</template>
