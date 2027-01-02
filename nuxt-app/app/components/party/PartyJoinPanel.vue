<script setup lang="ts">
import type { PartyJoinInfo } from "~/composables/usePartyDisplay";
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { isTemporaryLink } from "~/utils/partyOnlineLink";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const linkHint = computed(() => {
  const { status, own, domain } = props.state.tunnel;
  if (status === "on" && !own) return "This link was started outside the host panel, so it stays open until you stop it.";
  const closes = "The online link works from anywhere. It closes when you stop it or when the party server stops";
  if (!domain) return `${closes}, and each start gives a new link.`;
  if (status === "off") return `${closes}. Your domain keeps the same address; a temporary link is a new one each time.`;
  return isTemporaryLink(props.state.onlineUrl) ? `${closes}, and this address won't work again after that.` : `${closes}.`;
});

const info = ref<PartyJoinInfo | null>(null);
const error = ref<string | null>(null);

onMounted(async () => {
  try {
    info.value = await $fetch<PartyJoinInfo>("/api/party/host/join-info");
  } catch (err) {
    error.value = extractErrorMessage(err, "Could not load the join address.");
  }
});
</script>

<template>
  <section class="join" aria-labelledby="join-title">
    <h2 id="join-title" class="join-title">Players join at</h2>
    <PartyOnlineControl :state="state" class="join-online" />
    <p class="hint">
      {{ linkHint }}
    </p>
    <template v-if="info">
      <ul v-if="info.urls.length" class="urls">
        <li v-for="url in info.urls" :key="url"><code><PartyCopyLink :url="url" /></code></li>
      </ul>
      <p v-else class="hint">No network address found. Players need to be on the same network as this computer.</p>
      <label class="check" data-palette-target="join-info">
        <input
          type="checkbox"
          :checked="state.joinInfoVisible"
          @change="emit('command', { type: 'joinInfo', visible: ($event.target as HTMLInputElement).checked })"
        />
        Show on screen during a game
      </label>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.join {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.join-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.join-online {
  align-self: flex-start;
}

.urls {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.urls code {
  font-size: 15px;
  font-weight: 700;
}

.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
}

.hint {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.error {
  margin: 0;
  color: var(--fail);
  font-weight: 700;
}
</style>
