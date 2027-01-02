import { mkdtempSync, rmSync, writeFileSync, type ReadStream } from "node:fs";
import { createServer, get, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp, eventHandler, toNodeListener } from "h3";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { serveRangedFile } from "./rangedFile.ts";

const opened = vi.hoisted(() => [] as ReadStream[]);

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  const createReadStream = (...args: Parameters<typeof actual.createReadStream>) => {
    const stream = actual.createReadStream(...args);
    opened.push(stream);
    return stream;
  };
  return { ...actual, createReadStream };
});

// Far more than the sockets can buffer, so a dropped request is always dropped partway.
const SIZE = 32 * 1024 * 1024;
const bytes = Buffer.alloc(SIZE, "0123456789abcdef!");
const folder = mkdtempSync(join(tmpdir(), "ranged-file-"));
const clip = join(folder, "clip.webm");

let server: Server;
let url: string;
let beforeServing: (() => Promise<void>) | null = null;

beforeAll(async () => {
  writeFileSync(clip, bytes);
  const app = createApp().use(eventHandler(async (event) => {
    await beforeServing?.();
    return serveRangedFile(event, clip, "video/webm");
  }));
  server = createServer(toNodeListener(app));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

afterEach(() => {
  opened.length = 0;
  beforeServing = null;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
  rmSync(folder, { recursive: true, force: true });
});

async function dropPartway(headers: Record<string, string> = {}) {
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    get(url, { headers, agent: false }, resolve).on("error", reject);
  });
  await new Promise((resolve) => response.once("data", resolve));
  response.on("error", () => {});
  response.destroy();
  return response.statusCode;
}

async function expectFileClosed() {
  await vi.waitFor(() => {
    expect(opened).toHaveLength(1);
    expect(opened[0]!.closed).toBe(true);
  }, 2000);
}

describe("serveRangedFile", () => {
  it("closes the file when a whole-file request is dropped", async () => {
    expect(await dropPartway()).toBe(200);
    await expectFileClosed();
  });

  it("closes the file when a byte-range request is dropped", async () => {
    expect(await dropPartway({ range: "bytes=1000-" })).toBe(206);
    await expectFileClosed();
  });

  it("closes the file when the request was gone before it was opened", async () => {
    let release = () => {};
    const waiting = new Promise<void>((started) => {
      beforeServing = () => {
        started();
        return new Promise((resolve) => { release = resolve; });
      };
    });
    const dropped = new Promise<void>((resolve) => {
      server.once("request", (_request, response) => response.once("close", resolve));
    });
    const request = get(url, { agent: false });
    request.on("error", () => {});
    await waiting;
    request.destroy();
    await dropped;
    release();
    await expectFileClosed();
  });

  it("sends the whole file and closes it", async () => {
    const response = await fetch(url);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-length")).toBe(String(SIZE));
    expect(response.headers.get("content-type")).toBe("video/webm");
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(bytes.equals(Buffer.from(await response.arrayBuffer()))).toBe(true);
    await expectFileClosed();
  });

  it("sends exactly the requested bytes and closes the file", async () => {
    const response = await fetch(url, { headers: { range: "bytes=1000-200999" } });
    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe(`bytes 1000-200999/${SIZE}`);
    expect(response.headers.get("content-length")).toBe("200000");
    expect(bytes.subarray(1000, 201000).equals(Buffer.from(await response.arrayBuffer()))).toBe(true);
    await expectFileClosed();
  });
});
