import { describe, expect, it } from "vitest";
import { clipProblem, queueClipStatus } from "./partyClipStatus";

describe("queueClipStatus", () => {
  it("uses the server's status when there is one", () => {
    expect(queueClipStatus({ status: "fetching", origin: "stream", history: "ready" }).key).toBe("fetching");
    expect(queueClipStatus({ status: "failed", origin: "local", history: "ready" }).key).toBe("failed");
  });

  it("treats an unchecked library file as ready and an unchecked stream as waiting", () => {
    expect(queueClipStatus({ status: null, origin: "local", history: "ready" })).toMatchObject({ key: "ready", label: "Downloaded to your library" });
    expect(queueClipStatus({ status: null, origin: "stream", history: "ready" }).key).toBe("waiting");
  });

  it("says where a ready clip lives", () => {
    expect(queueClipStatus({ status: "ready", origin: "stream", history: "ready" }).label).toBe("Downloaded and ready to play");
  });

  it("ticks a song only once its openings and endings are loaded too", () => {
    const local = { status: "ready", origin: "local" } as const;
    expect(queueClipStatus({ ...local, history: null }).key).toBe("waiting");
    expect(queueClipStatus({ ...local, history: "loading" }).key).toBe("fetching");
    expect(queueClipStatus({ ...local, history: "partial" }).key).toBe("partial");
    expect(queueClipStatus({ status: "failed", origin: "stream", history: "loading" }).key).toBe("failed");
  });
});

describe("clipProblem", () => {
  it("speaks up only when a clip needs the host", () => {
    expect((["failed", "noSource"] as const).every((status) => clipProblem({ status }))).toBe(true);
    expect(([null, "ready", "fetching"] as const).map((status) => clipProblem({ status }))).toEqual([null, null, null]);
  });
});
