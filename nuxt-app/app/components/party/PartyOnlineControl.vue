<script setup lang="ts">
import type { PartyHostState } from "~/composables/usePartyHost";
import { isTemporaryLink } from "~/utils/partyOnlineLink";

const props = defineProps<{ state: PartyHostState }>();
const { confirming, error, start, stop, toggle } = usePartyTunnel();

const status = computed(() => props.state.tunnel.status);
const problem = computed(() => error.value ?? props.state.tunnel.error);

watch(status, (now) => {
  if (now !== "on") confirming.value = false;
});
</script>

<template>
  <div class="online" :class="{ on: status === 'on' }">
    <span class="dot" :class="status" aria-hidden="true" />
    <template v-if="status === 'on' && confirming">
      <span>Stop the link? Online players are cut off{{ isTemporaryLink(state.onlineUrl) ? ", and this link won't work again." : "." }}</span>
      <button type="button" class="online-btn stop" @click="stop()">Stop it</button>
      <button type="button" class="online-btn" @click="confirming = false">Keep it</button>
    </template>
    <template v-else>
      <PartyCopyLink v-if="status === 'on' && state.onlineUrl" :url="state.onlineUrl">Join link: </PartyCopyLink>
      <span v-else role="status">{{ status === "starting" ? "Getting a link..." : "Online link: off" }}</span>
      <button type="button" class="online-btn" @click="toggle(state)">
        {{ status === "off" ? (state.tunnel.domain ? "Use my domain" : "Start") : status === "starting" ? "Cancel" : "Stop" }}
      </button>
      <button
        v-if="status === 'off' && state.tunnel.domain"
        type="button"
        class="online-btn"
        title="A new trycloudflare.com address instead of your domain"
        @click="start(true)"
      >
        Temporary link
      </button>
    </template>
    <span v-if="problem" class="problem" role="alert">{{ problem }}</span>
  </div>
</template>

<style scoped>
.online {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  max-width: 100%;
  padding: 4px 6px 4px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-raised);
  font-size: 14px;
  font-weight: 700;
}

.dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--faint);
}

.dot.starting {
  background: var(--star);
}

.dot.on {
  background: var(--pass);
}

.online-btn {
  padding: 3px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  cursor: pointer;
}

.online-btn.stop {
  border-color: var(--fail);
  color: var(--fail);
}

.problem {
  color: var(--fail);
  overflow-wrap: anywhere;
}
</style>
