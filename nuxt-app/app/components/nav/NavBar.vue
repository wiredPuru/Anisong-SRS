<script setup lang="ts">
interface NavLink {
  to: string;
  label: string;
  icon: string;
  // Kept in the phone tab bar; the rest sit behind its More button.
  primary?: boolean;
}

const baseLinks: NavLink[] = [
  { to: "/", label: "Home", icon: "◈", primary: true },
  { to: "/study", label: "Study", icon: "▶", primary: true },
  { to: "/listen", label: "Listen", icon: "♪", primary: true },
  { to: "/kanji", label: "Kanji", icon: "漢" },
  { to: "/cards", label: "Cards", icon: "▤", primary: true },
  { to: "/decks", label: "Decks", icon: "◫", primary: true },
  { to: "/stats", label: "Stats", icon: "◲" },
  { to: "/settings", label: "Settings", icon: "⚙" },
];

const { enabled: japaneseBreakdown, refresh: refreshJapaneseBreakdown } = useJapaneseBreakdownSetting();
const links = computed(() => baseLinks.filter((link) => link.to !== "/kanji" || japaneseBreakdown.value));
const moreLinks = computed(() => links.value.filter((link) => !link.primary));

const route = useRoute();

const { status: updateStatus, check: checkForUpdate } = useUpdateCheck();
onMounted(() => {
  checkForUpdate();
  refreshJapaneseBreakdown();
});

function isActive(to: string): boolean {
  if (to === "/") return route.path === "/";
  return route.path === to || route.path.startsWith(`${to}/`);
}

const moreOpen = ref(false);
const moreActive = computed(() => moreLinks.value.some((link) => isActive(link.to)));

watch(() => route.fullPath, () => (moreOpen.value = false));

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") moreOpen.value = false;
}

watch(moreOpen, (open) => {
  if (open) window.addEventListener("keydown", onKeydown);
  else window.removeEventListener("keydown", onKeydown);
});

onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <nav class="app-nav" aria-label="Main">
    <NuxtLink to="/" class="nav-logo" aria-label="GAQ SRS home">
      <MascotKai pose="giggle" size="small" />
    </NuxtLink>
    <div class="nav-links">
      <NuxtLink
        v-for="link in links"
        :key="link.to"
        :to="link.to"
        class="nav-link"
        :class="{ active: isActive(link.to), 'nav-link-secondary': !link.primary }"
      >
        <span class="nav-icon" aria-hidden="true">{{ link.icon }}</span>
        <span class="nav-label">{{ link.label }}</span>
        <span
          v-if="link.to === '/settings' && updateStatus?.updateAvailable"
          class="update-dot"
          :title="`Update available - ${updateStatus.latest}`"
        />
      </NuxtLink>
      <button
        type="button"
        class="nav-link nav-more"
        :class="{ active: moreActive || moreOpen }"
        :aria-expanded="moreOpen"
        aria-controls="nav-more-menu"
        @click="moreOpen = !moreOpen"
      >
        <span class="nav-icon" aria-hidden="true">⋯</span>
        <span class="nav-label">More</span>
        <span v-if="updateStatus?.updateAvailable" class="update-dot" />
      </button>
    </div>
    <div v-if="moreOpen" class="more-scrim" @click="moreOpen = false" />
    <div v-if="moreOpen" id="nav-more-menu" class="more-menu">
      <NuxtLink
        v-for="link in moreLinks"
        :key="link.to"
        :to="link.to"
        class="more-link"
        :class="{ active: isActive(link.to) }"
        @click="moreOpen = false"
      >
        <span class="more-icon" aria-hidden="true">{{ link.icon }}</span>
        <span>{{ link.label }}</span>
        <span v-if="link.to === '/settings' && updateStatus?.updateAvailable" class="more-update">Update</span>
      </NuxtLink>
    </div>
  </nav>
</template>

<style scoped>
.app-nav {
  position: sticky;
  top: 0;
  z-index: var(--z-chrome);
  flex: none;
  align-self: flex-start;
  height: 100vh;
  height: 100dvh;
  width: var(--rail-width);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 18px 0;
  padding-left: env(safe-area-inset-left, 0px);
  background: var(--surface-sunken);
  border-right: 1px solid var(--outline);
}

/* Kai's head as the rail's logo (84e), after the head on the sheet's
   "ANIME OP QUIZ" badge. */
.nav-logo {
  flex: none;
  display: block;
  margin-bottom: 6px;
  transition: transform 0.2s ease;
}

.nav-logo:hover {
  transform: rotate(-6deg) scale(1.06);
}

/* flex: 1 + min-height: 0 + overflow-y: auto, rather than plain flow, so a
   rail taller than the viewport scrolls its own links instead of overflowing
   into the page - which previously left the sticky rail almost no room to
   stay stuck before it released and scrolled away with the page. */
.nav-links {
  flex: 1;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  overflow-y: auto;
}

.nav-link {
  position: relative;
  width: 60px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 10px 0;
  border-radius: var(--radius);
  /* Transparent rather than absent, so the active state's border does not
     shift the item when it turns on. */
  border: 2px solid transparent;
  background: none;
  color: var(--muted);
  font-family: var(--font-sans);
  text-decoration: none;
  cursor: pointer;
}

.nav-icon {
  font-size: 17px;
  line-height: 1;
  transition: transform 0.18s ease;
}

.nav-link:hover .nav-icon {
  transform: translateY(-1px) scale(1.12);
}

.nav-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  white-space: nowrap;
}

.nav-link:hover {
  color: var(--text);
  background: var(--surface);
}

/* Absolutely positioned so turning it on never reflows the rail, and so it
   survives the icon-only collapse unchanged. */
.update-dot {
  position: absolute;
  top: 8px;
  right: 10px;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-pill);
  background: var(--accent-secondary);
  box-shadow: 0 0 6px var(--accent-secondary);
}

.nav-link.active {
  background: var(--surface);
  border-color: var(--outline);
  color: var(--accent);
  box-shadow: var(--shadow-soft);
}

/* The rail lists every link itself; More only exists in the tab bar. */
.nav-more,
.more-scrim,
.more-menu {
  display: none;
}

/* Without the logo every link still fits, down to the icon-only rail below. */
@media (min-width: 821px) and (max-height: 660px) {
  .nav-logo {
    display: none;
  }
}

/* Icon-only rail for a short window (a phone on its side): eight labelled
   links would not fit its height. --rail-width shrinks to match in main.css. */
@media (min-width: 821px) and (max-height: 560px) {
  .app-nav {
    padding-block: 10px;
    gap: 4px;
  }

  .nav-logo {
    display: none;
  }

  .nav-links {
    gap: 4px;
  }

  .nav-link {
    width: 40px;
    height: 40px;
    padding: 0;
    justify-content: center;
  }

  .nav-label {
    display: none;
  }

  .update-dot {
    top: 4px;
    right: 4px;
  }
}

/* The phone layout: a tab bar along the bottom edge, five destinations and a
   More button holding the rest, padded clear of the home indicator. */
@media (max-width: 820px) {
  .app-nav {
    position: fixed;
    top: auto;
    right: 0;
    bottom: 0;
    left: 0;
    width: auto;
    height: auto;
    align-self: auto;
    flex-direction: row;
    gap: 0;
    padding: 0 env(safe-area-inset-right, 0px) var(--safe-bottom) env(safe-area-inset-left, 0px);
    background: var(--tabbar-surface);
    border-right: 0;
    border-top: 1px solid var(--outline);
    box-shadow: 0 -8px 24px rgba(var(--shade-rgb), 0.35);
  }

  .nav-logo {
    display: none;
  }

  .nav-links {
    flex-direction: row;
    justify-content: space-around;
    align-items: stretch;
    gap: 0;
    height: var(--tabbar-height);
    padding: 0 4px;
    overflow: visible;
  }

  .nav-link,
  .nav-more {
    display: flex;
    flex: 1 1 0;
    width: auto;
    max-width: 96px;
    justify-content: center;
    gap: 4px;
    padding: 0;
    border: 0;
    border-radius: 0;
    color: var(--faint);
  }

  .nav-link.nav-link-secondary {
    display: none;
  }

  /* The pill behind the icon marks the current tab, so the label never
     moves when it turns on. */
  .nav-icon {
    display: grid;
    place-items: center;
    width: 52px;
    height: 28px;
    border-radius: var(--radius-pill);
    font-size: 16px;
    transition: background-color 0.15s ease;
  }

  .nav-link:hover {
    background: none;
    color: var(--text);
  }

  .nav-link:hover .nav-icon {
    transform: none;
  }

  .nav-link.active {
    background: none;
    border-color: transparent;
    box-shadow: none;
    color: var(--text);
  }

  .nav-link.active .nav-icon {
    background: rgba(var(--lift-rgb), 0.14);
  }

  .nav-label {
    font-size: 10px;
    letter-spacing: 0.4px;
  }

  .update-dot {
    top: 8px;
    right: calc(50% - 24px);
  }

  .more-scrim {
    display: block;
    position: fixed;
    inset: 0;
    z-index: -1;
  }

  .more-menu {
    position: absolute;
    right: max(10px, env(safe-area-inset-right, 0px));
    bottom: calc(100% + 10px);
    display: grid;
    min-width: 200px;
    padding: 6px;
    border-radius: var(--radius);
    border: 1px solid var(--outline);
    background: var(--surface-raised);
    box-shadow: var(--shadow-soft);
    animation: more-rise 0.18s ease-out;
  }

  .more-link {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 0 14px;
    border-radius: var(--radius-sm);
    color: var(--muted);
    font: 700 15px var(--font-sans);
    text-decoration: none;
  }

  .more-link.active {
    background: rgba(var(--lift-rgb), 0.08);
    color: var(--text);
  }

  .more-icon {
    width: 22px;
    font-size: 17px;
    text-align: center;
  }

  .more-update {
    margin-left: auto;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    background: var(--accent-secondary);
    color: var(--accent-secondary-ink);
    font-size: 11px;
  }
}

@keyframes more-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nav-logo,
  .nav-icon {
    transition: none;
  }

  .nav-link:hover .nav-icon {
    transform: none;
  }

  .more-menu {
    animation: none;
  }
}
</style>
