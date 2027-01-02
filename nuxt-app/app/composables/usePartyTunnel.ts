import type { PartyHostState } from "./usePartyHost";

/** The online join link's controls, shared so the command bar and the header agree on the open question. */
export function usePartyTunnel() {
  const confirming = useState("partyTunnelConfirming", () => false);
  const error = useState<string | null>("partyTunnelError", () => null);

  async function send(method: "POST" | "DELETE", body?: { temporary: boolean }) {
    confirming.value = false;
    error.value = null;
    try {
      await $fetch("/api/party/host/tunnel", { method, body });
    } catch (err) {
      error.value = extractErrorMessage(err, method === "POST" ? "Could not start the online link." : "Could not stop the online link.");
    }
  }

  /** Uses the host's own domain when one is set up, unless a temporary address is asked for. */
  const start = (temporary = false) => send("POST", { temporary });
  const stop = () => send("DELETE");

  /** Stopping a link in use asks first, since it cuts off everyone playing online. */
  function toggle(host: PartyHostState) {
    if (host.tunnel.status === "off") void start();
    else if (host.tunnel.status === "starting") void stop();
    else confirming.value = true;
  }

  return { confirming, error, start, stop, toggle };
}
