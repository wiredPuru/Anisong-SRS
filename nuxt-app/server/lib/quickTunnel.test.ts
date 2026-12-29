import { afterEach, describe, expect, it, vi } from "vitest";
import { cloudflaredPid, findQuickTunnel, tunnelArgs } from "./quickTunnel.ts";

type Tunnel = { hostname: string; service: string };

function stubTunnels(tunnels: Record<number, Tunnel>) {
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const url = new URL(input);
    const tunnel = tunnels[Number(url.port)];
    if (!tunnel) throw new TypeError("connection refused");
    return Response.json(url.pathname === "/quicktunnel" ? { hostname: tunnel.hostname } : { config: { ingress: [{ service: tunnel.service }] } });
  }));
}

afterEach(() => void vi.unstubAllGlobals());

describe("findQuickTunnel", () => {
  it("finds the tunnel that leads to the player port", async () => {
    stubTunnels({
      20241: { hostname: "other-app.trycloudflare.com", service: "http://127.0.0.1:3000" },
      20242: { hostname: "party-time.trycloudflare.com", service: "http://localhost:4003" },
    });
    expect(await findQuickTunnel(4003)).toEqual({ url: "https://party-time.trycloudflare.com", ready: true, statusPort: 20242 });
  });

  it("is null with no tunnel, one to another port, or a named tunnel", async () => {
    stubTunnels({});
    expect(await findQuickTunnel(4003)).toBeNull();
    stubTunnels({ 20241: { hostname: "other-app.trycloudflare.com", service: "http://127.0.0.1:40030" } });
    expect(await findQuickTunnel(4003)).toBeNull();
    stubTunnels({ 20241: { hostname: "", service: "http://127.0.0.1:4003" } });
    expect(await findQuickTunnel(4003)).toBeNull();
  });
});

describe("the host's own domain", () => {
  const domain = { hostname: "example.online", tunnel: "gaq-party" };

  it("is the address of a tunnel that gives none itself", async () => {
    stubTunnels({ 20241: { hostname: "", service: "http://127.0.0.1:4003" } });
    expect(await findQuickTunnel(4003, domain)).toEqual({ url: "https://example.online", ready: true, statusPort: 20241 });
    stubTunnels({ 20241: { hostname: "", service: "http://127.0.0.1:3000" } });
    expect(await findQuickTunnel(4003, domain)).toBeNull();
  });

  it("does not hide a temporary link that is already running", async () => {
    stubTunnels({ 20241: { hostname: "party-time.trycloudflare.com", service: "http://127.0.0.1:4003" } });
    expect((await findQuickTunnel(4003, domain))?.url).toBe("https://party-time.trycloudflare.com");
  });

  it("starts its own tunnel, always to the player port", () => {
    expect(tunnelArgs(4003, domain)).toEqual(["tunnel", "--no-autoupdate", "run", "--url", "http://127.0.0.1:4003", "gaq-party"]);
    expect(tunnelArgs(4003, null)).toEqual(["tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:4003"]);
  });
});

describe("cloudflaredPid", () => {
  it("reads the process id only when it is cloudflared", () => {
    expect(cloudflaredPid("p4321\nccloudflared\nf8\n")).toBe(4321);
    expect(cloudflaredPid("p4321\ncnode\nf8\n")).toBeNull();
    expect(cloudflaredPid("")).toBeNull();
  });
});
