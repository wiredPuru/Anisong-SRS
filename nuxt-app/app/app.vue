<script setup lang="ts">
import { partyThemeFontsUrl } from "~/utils/partyThemes";

const { refresh: refreshHotkeys } = useHotkeys();
const { canUseRemote } = useNetworkMode();
const { theme, refresh: refreshTheme } = useAppTheme();
const APP_FONTS =
  "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&family=Sora:wght@700&family=M+PLUS+Rounded+1c:wght@500;700;800&display=swap";
const fonts = computed(() => (canUseRemote.value ? [APP_FONTS, partyThemeFontsUrl(theme.value.fonts)].filter((url) => url !== null) : []));
useHead(() => ({
  meta: [{ name: "theme-color", content: theme.value.chrome }],
  link: fonts.value.map((href) => ({ rel: "stylesheet", href })),
}));

onMounted(() => {
  refreshHotkeys();
  refreshTheme();
  // A theme picked in another tab.
  window.addEventListener("storage", refreshTheme);
});
onUnmounted(() => window.removeEventListener("storage", refreshTheme));
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>
