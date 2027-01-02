<script setup lang="ts">
import { sessionFileName } from "~/utils/partySongExport";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const CSV = "/api/party/host/session-export";
const PAGE = `${CSV}?format=html`;
// Worked out on opening, since a party can run past midnight.
const today = ref(new Date());
watch(() => props.open, (open) => open && (today.value = new Date()));
</script>

<template>
  <PartyHostDialog :open="open" title="Export session" @close="emit('close')">
    <div class="choice">
      <h3>Web page</h3>
      <p>Scores, highlights, and every song with who scored on it. The saved file opens in any browser.</p>
      <div class="actions">
        <a class="btn primary" :href="PAGE" target="_blank" rel="noopener" @click="emit('close')">Open page</a>
        <a class="btn" :href="PAGE" :download="sessionFileName(today, 'html')" @click="emit('close')">Save page</a>
      </div>
    </div>
    <div class="choice">
      <h3>Spreadsheet (CSV)</h3>
      <p>One line per player per song, with points, typed answers and picks.</p>
      <div class="actions">
        <a class="btn" :href="CSV" :download="sessionFileName(today, 'csv')" @click="emit('close')">Save CSV</a>
      </div>
    </div>
  </PartyHostDialog>
</template>

<style scoped>
.choice {
  display: grid;
  gap: 8px;
}

.choice + .choice {
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

h3,
p {
  margin: 0;
}

h3 {
  font-size: 17px;
}

p {
  color: var(--muted);
  font-size: 15px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.btn {
  padding: 9px 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;
}

.btn.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}
</style>
