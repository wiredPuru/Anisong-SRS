<script setup lang="ts">
definePageMeta({ layout: "party" });
useHead({ title: "GAQ Party - Join" });

const player = usePartyPlayer();
</script>

<template>
  <PartyPlayerScreen :player="player" />
</template>
