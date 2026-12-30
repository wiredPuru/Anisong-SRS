import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { downloadMediaFile } from "./mediaDownload.ts";

const cache = vi.hoisted(() => ({ cachedFilePathIfPresent: () => null, runningCacheFetch: vi.fn() }));
vi.mock("./streamCache.ts", () => cache);
vi.mock("./networkMode.ts", () => ({ assertOnline: () => {}, OfflineModeError: class extends Error {} }));

let dir: string;
beforeEach(() => { cache.runningCacheFetch.mockReset(); dir = mkdtempSync(join(tmpdir(), "gaq-download-")); });
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
});

const serve = (...parts: (string | Error)[]) =>
  vi.stubGlobal("fetch", async () => new Response(new ReadableStream({
    pull(controller) {
      const part = parts.shift();
      if (part === undefined) controller.close();
      else if (part instanceof Error) controller.error(part);
      else controller.enqueue(new TextEncoder().encode(part));
    },
  })));
const download = () => downloadMediaFile("https://v.animethemes.moe/a.webm", dir, "a", ".webm");

it("saves the whole file", async () => {
  serve("one", "two");
  const events = [];
  for await (const event of download()) events.push(event.type);
  expect(events).toEqual(["progress", "progress", "success"]);
  expect(readFileSync(join(dir, "a.webm"), "utf8")).toBe("onetwo");
});

it("leaves no half file behind after an error, or when nobody is waiting any more", async () => {
  serve("one", new Error("cut off"));
  const events = [];
  for await (const event of download()) events.push(event.type);
  expect(events).toEqual(["progress", "error"]);
  expect(readdirSync(dir)).toEqual([]);

  serve("one", "two", "three");
  for await (const _event of download()) break;
  expect(readdirSync(dir)).toEqual([]);
});

it("waits for the copy already being fetched for playback instead of fetching it again", async () => {
  const other = mkdtempSync(join(tmpdir(), "gaq-cache-"));
  writeFileSync(join(other, "cached"), "clip");
  const fetchAgain = vi.fn();
  vi.stubGlobal("fetch", fetchAgain);
  cache.runningCacheFetch.mockReturnValue({ progress: { loaded: 2, total: 4 }, result: Promise.resolve({ path: join(other, "cached") }) });
  const events = [];
  for await (const event of download()) events.push(event);
  expect(events[0]).toEqual({ type: "progress", loaded: 2, total: 4 });
  expect(events.at(-1)).toMatchObject({ type: "success" });
  expect(readFileSync(join(dir, "a.webm"), "utf8")).toBe("clip");
  expect(fetchAgain).not.toHaveBeenCalled();

  cache.runningCacheFetch.mockReturnValue({ progress: { loaded: 0, total: 0 }, result: Promise.resolve({ error: "down" }) });
  serve("own");
  for await (const _event of download());
  expect(readFileSync(join(dir, "a (2).webm"), "utf8")).toBe("own");
  rmSync(other, { recursive: true });
});
