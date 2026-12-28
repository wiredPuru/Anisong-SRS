import type { CookieJar } from "./cookieJar.ts";
import { type Door, decideDoorRequest, doorClientIp } from "./partyDoors.ts";

interface DoorOptions {
  door: Door;
  hostname: string;
  port: number;
  internalOrigin: string;
  /** Party lab only: keeps the visitor's cookies here instead of in the browser. */
  jar?: CookieJar;
  /** Party lab only: the address reported for everyone using this door. */
  clientIp?: string;
}

/** One front door: an allowlisted proxy to the app on its loopback port. Throws when the port is taken. */
export function serveDoor({ door, hostname, port, internalOrigin, jar, clientIp }: DoorOptions) {
  return Bun.serve({
    hostname,
    port,
    // Server-sent event streams sit quiet between the app's 5s heartbeats.
    idleTimeout: 30,
    // Never Bun's development error page, which would show a stack trace
    // on the projector.
    development: false,
    async fetch(request, server) {
      const url = new URL(request.url);
      const decision = decideDoorRequest(door, url.pathname);
      if (decision.kind === "notFound") return new Response("Not Found", { status: 404 });
      if (decision.kind === "redirect") return Response.redirect(decision.location, 302);

      // Overwritten, never passed through: the app trusts these two headers
      // to know which door a request used and who sent it.
      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.set("x-gaq-party-door", door);
      headers.set("x-gaq-party-client-ip", clientIp ?? doorClientIp(server.requestIP(request)?.address, request.headers.get("cf-connecting-ip")));
      jar?.applyTo(headers);

      const hasBody = request.method !== "GET" && request.method !== "HEAD";
      try {
        const response = await fetch(`${internalOrigin}${url.pathname}${url.search}`, {
          method: request.method,
          headers,
          body: hasBody ? request.body : undefined,
          redirect: "manual",
          // Pass compressed bodies through as-is so Content-Encoding and
          // Content-Length stay true for the browser.
          decompress: false,
        });
        return jar ? jar.takeFrom(response) : response;
      } catch {
        return new Response("The party server is not responding.", { status: 502 });
      }
    },
  });
}
