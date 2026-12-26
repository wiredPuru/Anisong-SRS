// cloudflared's local status server takes the first free port of these.
const STATUS_PORTS = [20241, 20242, 20243, 20244, 20245];
const TIMEOUT_MS = 800;

interface TunnelConfig {
  config?: { ingress?: { service?: unknown }[] };
}

async function readStatus(port: number, path: string): Promise<unknown> {
  const response = await fetch(`http://127.0.0.1:${port}/${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`cloudflared answered ${response.status}`);
  return response.json();
}

function servesPort(config: unknown, port: number): boolean {
  const ingress = (config as TunnelConfig | null)?.config?.ingress;
  if (!Array.isArray(ingress)) return false;
  return ingress.some(({ service }) => {
    if (typeof service !== "string" || !URL.canParse(service)) return false;
    const url = new URL(service);
    return ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && url.port === String(port);
  });
}

async function tunnelAt(statusPort: number, targetPort: number): Promise<string | null> {
  try {
    const [tunnel, config] = await Promise.all([readStatus(statusPort, "quicktunnel"), readStatus(statusPort, "config")]);
    const hostname = (tunnel as { hostname?: unknown } | null)?.hostname;
    if (typeof hostname !== "string" || !/^[a-z0-9-]+\.trycloudflare\.com$/.test(hostname)) return null;
    return servesPort(config, targetPort) ? `https://${hostname}` : null;
  } catch {
    return null;
  }
}

/** The public address of a Cloudflare quick tunnel on this computer that leads to `targetPort`, or null. */
export async function findQuickTunnelUrl(targetPort: number): Promise<string | null> {
  const found = await Promise.all(STATUS_PORTS.map((port) => tunnelAt(port, targetPort)));
  return found.find((url) => url !== null) ?? null;
}
