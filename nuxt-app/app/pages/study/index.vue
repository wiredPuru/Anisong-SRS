<script setup lang="ts">
// A bare /study is the My decks overview; ?type= opens a session. Separate keys
// give each a page of its own, so neither keeps running behind the other.
definePageMeta({ key: (route) => (route.query.type === undefined ? "my-decks" : "study-session") });

const route = useRoute();
</script>

<template>
  <StudyMyDecks v-if="route.query.type === undefined" />
  <StudySession v-else />
</template>
