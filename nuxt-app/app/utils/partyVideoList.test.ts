import { expect, it } from "vitest";
import { videoLength, videoSize } from "./partyVideoList";

it("videoLength reads like a player's clock", () => {
  expect([0, 59.6, 1553, 3729].map(videoLength)).toEqual(["0:00", "1:00", "25:53", "1:02:09"]);
});

it("videoSize never shows an empty file", () => {
  expect([10, 51_000_000, 1_640_000_000].map(videoSize)).toEqual(["1 MB", "51 MB", "1.6 GB"]);
});
