import { expect, it } from "vitest";
import { previewSources } from "./themePreview";

const amq = "https://naedist.animemusicquiz.com/a.webm";
const clips = { localVideoPath: "/v/a b.webm", localAudioPath: null, animethemesVideoUrl: amq, animethemesAudioUrl: "https://a.animethemes.moe/a.ogg" };

it("tries the downloaded file, then the stream, then the audio", () => {
  expect(previewSources(clips, false, "both").map((source) => [source.kind, source.url])).toEqual([
    ["video", "/api/media?path=%2Fv%2Fa%20b.webm"],
    ["video", `/api/media/stream?url=${encodeURIComponent(amq)}`],
    ["audio", `/api/media/stream?url=${encodeURIComponent("https://a.animethemes.moe/a.ogg")}`],
  ]);
});

it("leaves out sites the Clip source setting does, and video in audio-only mode", () => {
  expect(previewSources(clips, false, "anisongdb")).toHaveLength(2);
  expect(previewSources(clips, true, "both").map((source) => source.kind)).toEqual(["audio"]);
  expect(previewSources(clips, true, "anisongdb")).toEqual([]);
});
