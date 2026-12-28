export interface CookieJar {
  /** Replaces whatever cookies the browser sent with the jar's own. */
  applyTo(headers: Headers): void;
  /** Keeps the cookies a response sets, and hides them from the browser. */
  takeFrom(response: Response): Response;
  clear(): void;
}

/**
 * Browsers share cookies between every port of one address, so phones side by
 * side in one window would all be the same player. A jar per port keeps them apart.
 */
export function createCookieJar(): CookieJar {
  const cookies = new Map<string, string>();
  return {
    applyTo(headers) {
      headers.delete("cookie");
      if (cookies.size) headers.set("cookie", [...cookies].map(([name, value]) => `${name}=${value}`).join("; "));
    },
    takeFrom(response) {
      const set = response.headers.getSetCookie();
      if (!set.length) return response;
      for (const line of set) {
        const [pair = "", ...attributes] = line.split(";");
        const at = pair.indexOf("=");
        if (at < 1) continue;
        const name = pair.slice(0, at).trim();
        const value = pair.slice(at + 1).trim();
        const expired = attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute));
        if (value && !expired) cookies.set(name, value);
        else cookies.delete(name);
      }
      const headers = new Headers(response.headers);
      headers.delete("set-cookie");
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    },
    clear: () => cookies.clear(),
  };
}
