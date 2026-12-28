import { latestNetworkMode, NETWORK_MODE_EVENT, networkModeChanged, networkModeEndpoint, newerBuild, parseNetworkMode, type NetworkMode } from "~/utils/networkMode";

const RELOADED_FOR_KEY = "gaqSrs:reloadedForBuild";

// Once per build, so a page that comes back unchanged (a cached copy) cannot reload forever.
function reloadForBuild(build: string): void {
  try {
    if (sessionStorage.getItem(RELOADED_FOR_KEY) === build) return;
    sessionStorage.setItem(RELOADED_FOR_KEY, build);
  } catch {
    return;
  }
  window.location.reload();
}

export function useNetworkMode() {
  const offlineMode = useState<NetworkMode>("networkMode", () => null);
  const pending = useState("networkModePending", () => false);
  const canUseRemote = computed(() => offlineMode.value === false);
  const route = useRoute();
  const ownBuild = useRuntimeConfig().app.buildId;
  const request = import.meta.server ? useRequestFetch() : $fetch;

  async function refresh(reloadOnChange = true): Promise<void> {
    if (pending.value) return;
    pending.value = true;
    const previous = offlineMode.value;
    try {
      const reply = await request<unknown>(networkModeEndpoint(route.path), { cache: "no-store" });
      const next = parseNetworkMode(reply);
      offlineMode.value = latestNetworkMode(previous, next);
      if (import.meta.client && reloadOnChange && networkModeChanged(previous, next)) window.location.reload();
      const build = newerBuild(ownBuild, reply);
      if (import.meta.client && build) reloadForBuild(build);
    } catch {
      offlineMode.value = latestNetworkMode(previous, null);
    } finally {
      pending.value = false;
    }
  }

  function notifyChanged(): void {
    if (!import.meta.client) return;
    try {
      localStorage.setItem(NETWORK_MODE_EVENT, String(Date.now()));
    } catch {}
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(NETWORK_MODE_EVENT);
      channel.postMessage("changed");
      channel.close();
    }
  }

  return { offlineMode, canUseRemote, pending, refresh, notifyChanged };
}
