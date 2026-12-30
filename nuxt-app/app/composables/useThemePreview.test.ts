import { nextTick } from "vue";
import { expect, it, vi } from "vitest";
import { useThemePreview } from "./useThemePreview";

it("plays the page's song on after a preview only if it was playing", async () => {
  let playing = true;
  const resume = vi.fn();
  const preview = useThemePreview(() => playing, resume);
  preview.openThemes("row");
  preview.setPreviewing(true);
  playing = false;
  preview.closeThemes();
  await nextTick();
  expect(resume).toHaveBeenCalledTimes(1);

  preview.openThemes();
  preview.setPreviewing(true);
  preview.closeThemes();
  await nextTick();
  expect(resume).toHaveBeenCalledTimes(1);
});

it("does not start a new song that took over", async () => {
  const resume = vi.fn();
  const preview = useThemePreview(() => true, resume);
  preview.openThemes();
  preview.setPreviewing(true);
  preview.resetThemes();
  await nextTick();
  expect([resume.mock.calls.length, preview.showThemes.value, preview.previewing.value]).toEqual([0, false, false]);
});
