<script setup lang="ts">
const backdropTint = ref<Record<string, string> | null>(null);
</script>

<template>
  <div class="app-shell" :class="{ 'ambient-tinted': backdropTint }" :style="backdropTint ?? undefined">
    <AmbientAppThemeDecor />
    <AmbientBackdrop @update:tint="backdropTint = $event" />
    <NavBar />
    <div class="app-content">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  align-items: flex-start;
  min-height: 100vh;
  min-height: 100dvh;
}

/* min-width: 0 so the content column can shrink below its content's
   intrinsic width instead of pushing the rail off-screen.

   A full-height flex column as of 50b: .app-shell sets align-items:
   flex-start, so this column would otherwise be only as tall as its
   content, and a page that wants to fill the window (study's split panes,
   and every other Akiba Neon screen after it) would have nothing to
   measure against. A page opts in with flex: 1; pages that don't stay in
   normal flow exactly as before.

   height, not min-height: min-height let the column grow past the window,
   so "fill the window" resolved to "fill the content" and a page could
   never size anything against the viewport - /study's panes grew to their
   tallest child and ran the player off the bottom instead of fitting.
   A definite height makes the leftover space real, so /study's .side
   scrolls inside its pane (its overflow-y: auto never engaged before) and
   the player can cap its height. Taller pages are unaffected: overflow
   stays visible, so their content still extends the document and the
   window scrolls exactly as before. */
.app-content {
  flex: 1;
  min-width: 0;
  height: 100vh;
  height: 100dvh;
  min-height: 0;
  display: flex;
  flex-direction: column;
  /* a phone on its side with the notch on the right; 0 everywhere else */
  padding-right: env(safe-area-inset-right, 0px);
}

/* The phone layout. Holding split panes in one window leaves each too short
   to be worth showing, so the column grows and the page scrolls instead.
   The rail is a tab bar fixed along the bottom edge here, so the column keeps
   its height clear of it: border-box sizing puts that padding inside the
   min-height, and a page that fills the window (flex: 1) ends just above the
   bar. */
@media (max-width: 820px) {
  .app-content {
    height: auto;
    min-height: 100vh;
    min-height: 100dvh;
    padding-bottom: var(--tabbar-space);
    padding-left: env(safe-area-inset-left, 0px);
  }
}

/* Nothing here caps width, so a full-bleed page's fixed-width or
   aspect-locked surfaces (study/index.vue's 480px .side, StudyMediaPlayer's
   height-capped 16:9 .player-frame) simply stop growing on a very wide
   monitor and leave the rest as dead space instead of more usable layout.
   Centering a capped column past this point turns that into one deliberate,
   symmetric margin instead - every page renders through this one wrapper,
   so the bound applies everywhere with no per-page change. Immersive/expanded
   surfaces (StudyMediaPlayer's .player-card.expanded, CardPreviewModal) are
   position: fixed against the viewport, not this element, so they stay
   unbounded by design. */
@media (min-width: 2600px) {
  .app-content {
    max-width: var(--content-max-width);
    margin-inline: auto;
  }
}
</style>
