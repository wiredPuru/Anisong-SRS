import { expect, it } from "vitest";
import { missingTool } from "./installHint.ts";

it("gives the install command of the system the party runs on", () => {
  expect(missingTool("cloudflared", "darwin")).toContain("brew install cloudflared");
  expect(missingTool("ffmpeg", "win32")).toContain("winget install Gyan.FFmpeg");
  expect(missingTool("yt-dlp", "linux")).not.toMatch(/brew|winget/);
});
