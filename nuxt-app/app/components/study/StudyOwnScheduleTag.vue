<template>
  <span class="own-schedule" title="Keeps its own progress, apart from your other decks. Change it under the deck's gear.">Own schedule</span>
</template>

<style scoped>
.own-schedule {
  display: inline-block;
  flex: none;
  padding: 2px 9px;
  border: 1px solid var(--accent-secondary);
  border-radius: 999px;
  color: var(--accent-secondary);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

/* On its own line under a deck's card count, beside the name in Study. */
small + .own-schedule {
  display: table;
  margin-top: 5px;
}
</style>
