import { describe, expect, it } from "vitest";
import { createCookieJar } from "./cookieJar.ts";

const reply = (...cookies: string[]) => {
  const headers = new Headers({ "content-type": "application/json" });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response("{}", { status: 201, headers });
};
const sent = (jar: ReturnType<typeof createCookieJar>, fromBrowser = "") => {
  const headers = new Headers(fromBrowser ? { cookie: fromBrowser } : {});
  jar.applyTo(headers);
  return headers.get("cookie");
};

describe("createCookieJar", () => {
  it("keeps a cookie for itself and hides it from the browser", async () => {
    const jar = createCookieJar();
    const response = jar.takeFrom(reply("gaq_party_player=abc; Path=/; HttpOnly", "other=1"));
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(response.status).toBe(201);
    expect(await response.text()).toBe("{}");
    expect(sent(jar)).toBe("gaq_party_player=abc; other=1");
  });

  it("never passes the browser's own cookies on, which another port may have set", () => {
    expect(sent(createCookieJar(), "gaq_party_player=someone-else")).toBeNull();
  });

  it("keeps jars apart, and forgets a cookie that is removed or cleared", () => {
    const one = createCookieJar();
    const two = createCookieJar();
    one.takeFrom(reply("a=1"));
    two.takeFrom(reply("a=2"));
    expect([sent(one), sent(two)]).toEqual(["a=1", "a=2"]);
    one.takeFrom(reply("a=; Max-Age=0"));
    two.clear();
    expect([sent(one), sent(two)]).toEqual([null, null]);
  });
});
