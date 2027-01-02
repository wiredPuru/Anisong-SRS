<script setup lang="ts">
import type { ClipSource } from "~/utils/clipSource";
import { mediaLibraryCardId, type ListenMediaCard } from "~/utils/listenRequests";
import { keepAsAudio, playsAsAudio } from "~/utils/audioCards";
import { createMediaGain, type GainCurve } from "~/utils/mediaGain";
import { peepholeCenter, PEEPHOLE_RADIUS, type AudioFirstObscure } from "~/utils/audioFirst";
import type { HotkeyScope } from "~/utils/hotkeys";
import { networkImageSrc } from "~/utils/networkImage";
import { isOfflineUncachedFailure, networkMediaKind, OFFLINE_CLIP_MESSAGE } from "~/utils/networkPlayback";
import { createManagedPlayback, type ManagedPlaybackRole, type ManagedPlaybackSnapshot,
  type ManagedPlaybackFailure, type ManagedPlaybackResult } from "~/utils/managedPlayback";

const props = defineProps<{
  card: ListenMediaCard;
  readOnly?: boolean;
  eventKey?: number;
  keyboardBlocked?: boolean;
  hideVideo?: boolean;
  // Plays the video visibly but blurred, pixelated, or through a peephole
  // (feature 125). Ignored while hideVideo or an audio-only card veils it anyway.
  obscure?: AudioFirstObscure | null;
  randomStart?: boolean;
  ambient?: boolean;
  allowExpand?: boolean;
  // Which page's key bindings apply; Preview and the /cards inspector use the default.
  hotkeyScope?: HotkeyScope;
  immersive?: boolean;
  hideThemeBadge?: boolean;
  hasDefaultDownloadFolder?: boolean;
  audioOnly?: boolean;
  hideCover?: boolean;
  hideListeningLabel?: boolean;
  // Covers the picture with party mode's music player: bars moving with the song.
  musicPlayer?: boolean;
  // A typed-answer round is open: Kai thinks instead of just listening.
  guessing?: boolean;
  autoDownload?: boolean;
  // For a player the user opened with a Play press of its own, so that one
  // press starts the clip instead of leaving a second "Ready?" click.
  startOnMount?: boolean;
  // Starts the clip by itself on mount, saving a remote-only one to the
  // library first when a default download folder is set.
  autoplay?: boolean;
  // Seconds the host will play before moving on, so Random start leaves room
  // for all of them. Unset or 0 keeps the plain end margin.
  playLength?: number;
  clipSource?: ClipSource;
  // Recolours the page's accents from the clip while ambient mode is on.
  tintChrome?: boolean;
  // Remembers this clip as the backdrop for the rest of the app.
  lastPlayed?: { songTitle: string; animeTitle: string } | null;
  managed?: { presentationId: number; role: ManagedPlaybackRole };
  masterVolume?: number;
  // A slot that has left the foreground but whose picture stays on screen: it
  // is shown, inert and without chrome, until its owner removes it.
  ghost?: boolean;
  // The page takes `source-switched`, so the clip can be moved to the other site.
  canSwitchSource?: boolean;
  playbackHeld?: boolean;
}>();
const emit = defineEmits<{
  "update:immersive": [boolean];
  "update:media-kind": ["video" | "audio"];
  "playback-started": [eventKey?: number];
  "playback-paused": [eventKey?: number];
  "playback-ended": [eventKey?: number];
  "local-path-updated": [{ kind: "video" | "audio"; localPath: string }];
  "local-path-cleared": [{ kind: "video" | "audio" }];
  "source-switched": [{ videoUrl: string | null; audioUrl: string | null }];
  "always-audio": [];
  "managed-state": [ManagedPlaybackSnapshot];
  "update:master-volume": [number];
}>();

const managedStopped = ref(false);
const foreground = computed(() => !managedStopped.value && (!props.managed || props.managed.role === "foreground"));
let disposed = false;
const playbackEventKey = props.eventKey;
const writableCard = computed(() => mediaLibraryCardId(props.card, props.readOnly) !== null);

const { offlineMode, canUseRemote } = useNetworkMode();
const localAvailability = ref<{ video: boolean; audio: boolean } | null>(null);
const availabilityPending = ref(offlineMode.value !== false);
const localVideoPath = computed(() => offlineMode.value === false || localAvailability.value?.video ? props.card.localVideoPath : null);
const localAudioPath = computed(() => offlineMode.value === false || localAvailability.value?.audio ? props.card.localAudioPath : null);
let availabilityRequest = 0;
watch([() => props.card.id, () => props.card.localVideoPath, () => props.card.localAudioPath, () => offlineMode.value], async () => {
  const requestId = ++availabilityRequest;
  localAvailability.value = null;
  availabilityPending.value = offlineMode.value !== false;
  if (!import.meta.client || !availabilityPending.value) return;
  const check = async (path: string | null) => path
    ? (await $fetch<{ available: boolean }>("/api/media/availability", { query: { path }, cache: "no-store" })).available
    : false;
  try {
    const [video, audio] = await Promise.all([check(props.card.localVideoPath), check(props.card.localAudioPath)]);
    if (requestId === availabilityRequest) localAvailability.value = { video, audio };
  } catch {
    if (requestId === availabilityRequest) localAvailability.value = { video: false, audio: false };
  } finally {
    if (requestId === availabilityRequest) availabilityPending.value = false;
  }
}, { immediate: true });

function mediaUrl(localPath: string | null, remoteUrl: string | null): string | null {
  if (localPath) return `/api/media?path=${encodeURIComponent(localPath)}`;
  if (remoteUrl && offlineMode.value !== null) return `/api/media/stream?url=${encodeURIComponent(remoteUrl)}`;
  return null;
}

// A remote URL only counts as a source when the Clip source setting still
// allows its host - a local file always counts, regardless of the setting.
const remoteVideoAllowed = computed(() => isRemoteUrlAllowed(props.card.animethemesVideoUrl, props.clipSource ?? "anisongdb"));
const remoteAudioAllowed = computed(() => isRemoteUrlAllowed(props.card.animethemesAudioUrl, props.clipSource ?? "anisongdb"));
const hasVideoSource = computed(() => Boolean(localVideoPath.value) || remoteVideoAllowed.value);
const hasAudioSource = computed(() => Boolean(localAudioPath.value) || remoteAudioAllowed.value);

// Which element/src actually mounts - deliberately independent of hideVideo,
// so toggling it never swaps the underlying element mid-playback (that
// remount was resetting playback to paused, which felt like a bug). audioOnly
// is safe to read here too: callers resolve it once per page load, before
// this component ever mounts, and never change it reactively afterward - an
// earlier per-scope forced-mode feature swapped this mid-playback and caused
// overlapping audio, which is exactly what that constraint avoids. A card
// with no audio source at all still falls back to video even when audioOnly
// is on. audioFallbackChosen is the one other after-mount trigger, and only
// an explicit "Audio only" click sets it: a failed video is
// reported rather than silently swapped, so this fires on a deliberate click
// against a video that never played, and watch(mediaKind, ...) below pauses
// and resets both elements before the DOM swaps anyway. Both refs are
// per-card (reset below), so the choice never carries to the next card. It
// starts out set for a card that plays as audio (feature 188), and is read only
// then, so marking a card never swaps the clip already playing.
const failedKind = ref<"video" | "audio" | null>(null);
// The failure is a stream the cache cannot serve offline, so downloading cannot help.
const failedOffline = ref(false);
const startsAsAudio = () => writableCard.value && playsAsAudio(props.card);
const audioFallbackChosen = ref(startsAsAudio());
const audioQuestion = ref<"asking" | "saving" | "failed" | null>(null);
watch(
  () => props.card.id,
  () => {
    if (props.managed) stopPlayback();
    failedKind.value = null;
    audioFallbackChosen.value = startsAsAudio();
    audioQuestion.value = null;
    loadedSrc.value = null;
  },
);
const mediaKind = computed<"video" | "audio">(() => {
  return networkMediaKind({ offlineMode: offlineMode.value, audioOnly: Boolean(props.audioOnly),
    audioFallback: audioFallbackChosen.value, localVideo: Boolean(localVideoPath.value),
    localAudio: Boolean(localAudioPath.value), hasVideo: hasVideoSource.value, hasAudio: hasAudioSource.value });
});

// Lets the page's display-toggle strip show only the one Video/Cover pill
// that actually applies to this card - it has no other way to know which of
// the two is currently mounted (audioFallbackChosen included).
watch([mediaKind, foreground], ([kind, active]) => {
  if (active) emit("update:media-kind", kind);
}, { immediate: true });

// True only when the kind that just failed to load has nothing else to try -
// its only source is a remote URL the Clip source setting rejects, not a
// local file gone stale (that's feature 42's original, unrelated case). Drives
// the error veil's hint below instead of a Download/Redownload action that
// would just hit the same 403 a blocked host already produces.
const failedKindBlocked = computed(() => {
  if (failedKind.value === "video") {
    return !props.card.localVideoPath && props.card.animethemesVideoUrl !== null && !remoteVideoAllowed.value;
  }
  if (failedKind.value === "audio") {
    return !props.card.localAudioPath && props.card.animethemesAudioUrl !== null && !remoteAudioAllowed.value;
  }
  return false;
});

// Whether the video frame is actually shown. Hiding video (or audioOnly)
// always forces the audio-style veil, even when the video element keeps
// playing underneath for its own audio track (no separate audio source
// needed for this to work).
const quizType = computed<"video" | "audio">(() => (props.hideVideo || props.audioOnly ? "audio" : mediaKind.value));

// Shows the anime's cover image (and, in Step 2, sources the ambient glow
// from it) whenever no real <video> is mounted this session at all - a
// naturally audio-only card, or one the Audio Only setting forced there.
// Checks mediaKind, not quizType/hideVideo: mediaKind is deliberately
// unaffected by hideVideo, so a naturally audio-only card still gets its
// cover art even if hideVideo also happens to be on (nothing to hide there
// anyway) - while a genuinely video-capable card with Hide Video on keeps
// today's plain veil untouched, since mediaKind stays "video" for it.
const coverImageFailed = ref(false);
const coverSource = computed(() => networkImageSrc(props.card.animeCoverImageUrl, offlineMode.value));
watch(
  () => props.card.animeCoverImageUrl,
  () => {
    coverImageFailed.value = false;
  },
);
const showCoverArt = computed(
  () =>
    mediaKind.value === "audio" &&
    !props.hideCover &&
    Boolean(coverSource.value) &&
    !coverImageFailed.value,
);

// Names where the clip being loaded comes from, from the same inputs cardSrc
// uses, so the loading message can say which provider is being waited on.
const loadingLabel = computed(() => {
  const origin = mediaKind.value === "video"
    ? clipOrigin(localVideoPath.value, remoteVideoAllowed.value ? props.card.animethemesVideoUrl : null)
    : clipOrigin(localAudioPath.value, remoteAudioAllowed.value ? props.card.animethemesAudioUrl : null);
  return origin ? `Loading ${mediaKind.value} from ${clipOriginName(origin)}` : `Loading ${mediaKind.value}`;
});

// What the card's stored paths point at right now. The elements bind `src`
// below, not this, so a path that changes mid-card cannot re-point a source
// that is already working.
const cardSrc = computed(() =>
  mediaKind.value === "video"
    ? mediaUrl(localVideoPath.value, remoteVideoAllowed.value ? props.card.animethemesVideoUrl : null)
    : mediaUrl(localAudioPath.value, remoteAudioAllowed.value ? props.card.animethemesAudioUrl : null),
);

// A background Auto Download (feature 59) finishing mid-card writes a local
// path onto the card, which used to re-point the live element from the
// stream URL to the new file: the browser tore down a load that was working,
// and the abort surfaced as a failure over a clip that then played fine.
// Once a source has produced real data it stays for the rest of this
// presentation, and the downloaded file is picked up the next time the card
// comes up. Released only where the current source is no longer the one to
// keep - a card change, a media-kind swap, or a user-initiated retry or
// redownload - so feature 42's recovery from the failure veil still works.
const loadedSrc = ref<string | null>(null);
const src = computed(() => managedStopped.value || availabilityPending.value ? null : loadedSrc.value ?? cardSrc.value);
watch(offlineMode, () => { loadedSrc.value = null; });

// 3D parallax: the record tilts toward the cursor like a physical disk
// viewed from a shifting angle, and the visualizer ring (sitting "behind"
// the disk conceptually) drifts a little the opposite way at a smaller
// distance - two depth layers moving at different rates is what reads as
// parallax rather than just a single tilted plane. Record-only: there's no
// physical disk to tilt in video mode, so this no-ops there via the
// showCoverArt guard.
const RECORD_TILT_DEGREES = 10;
const VISUALIZER_PARALLAX_PX = 6;
const recordTiltX = ref(0);
const recordTiltY = ref(0);
const visualizerParallaxX = ref(0);
const visualizerParallaxY = ref(0);

function onPlayerPointerMove(event: MouseEvent) {
  if (!showCoverArt.value) return;
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const nx = (event.clientX - rect.left) / rect.width - 0.5;
  const ny = (event.clientY - rect.top) / rect.height - 0.5;
  recordTiltX.value = nx * RECORD_TILT_DEGREES;
  recordTiltY.value = -ny * RECORD_TILT_DEGREES;
  visualizerParallaxX.value = -nx * VISUALIZER_PARALLAX_PX;
  visualizerParallaxY.value = -ny * VISUALIZER_PARALLAX_PX;
}

function resetPlayerParallax() {
  recordTiltX.value = 0;
  recordTiltY.value = 0;
  visualizerParallaxX.value = 0;
  visualizerParallaxY.value = 0;
}

// Avoids the record reappearing at a stale tilt (from before it was last
// hidden) if the mouse hasn't moved since it came back - e.g. the card
// flips to video and back to audio-only without a mousemove in between.
watch(showCoverArt, (active) => {
  if (!active) resetPlayerParallax();
});

// Warms the stream cache for this card's remote clip as early as possible -
// on mount, and again if the card prop changes without a remount - so
// playback often finds it already cached by the time the user presses play.
// Client-only: onMounted never runs during SSR, and the watch below has no
// `immediate` so it only reacts to a genuine later change, not the initial value.
const prefetchUrl = computed(() =>
  resolveRemotePrefetchUrl(props.card, props.audioOnly || audioFallbackChosen.value, props.clipSource ?? "anisongdb"));

function triggerPrefetch(url: string | null) {
  if (!url || !canUseRemote.value || disposed) return;
  $fetch("/api/media/prefetch", { method: "POST", body: { url } }).catch(() => {});
}

onMounted(() => triggerPrefetch(prefetchUrl.value));
watch(prefetchUrl, (url) => triggerPrefetch(url));

const videoRef = ref<HTMLVideoElement | null>(null);
const audioRef = ref<HTMLAudioElement | null>(null);
const isPlaying = ref(false);
const currentTime = ref(0);
const duration = ref(0);
const errorMessage = ref<string | null>(null);
const isDragging = ref(false);

// Whether the active element is waiting on data rather than playing it.
// `isPlaying` cannot answer that: it is set from the `play` event, which
// fires when playback is *requested*, so the veil used to drop the instant
// the button was pressed and expose a <video> with no decoded frames - a
// black rectangle for however long the fetch took. That is not a brief
// window here: a remote clip goes through /api/media/stream, which caches
// the whole file before writing a single byte, so the request stays pending
// for the entire download (up to DOWNLOAD_TIMEOUT_MS) before anything, error
// included, reaches the element.
//
// `suspend` is in the cleared set alongside `canplay`: with the default
// preload the browser stops after metadata and never reaches canplay until
// play is pressed, so suspend is the only signal that it stopped fetching on
// purpose rather than being stuck.
const isBuffering = ref(false);
const loadAttempt = ref(0);

function markBuffering() {
  isBuffering.value = true;
}

// Whether the user has asked this clip to play and has not paused it since.
// A reload (the source swapping to a finished download, say) tears down a
// pending play request and leaves the element paused WITHOUT a `pause` event,
// so neither `isPlaying` nor anything else hears about it.
let playWanted = false;
// Set while the play request in flight is an autoplay one, including the
// replay after its download swaps the source, so a browser refusal stays quiet.
let quietPlay = false;
watch(
  () => props.card.id,
  () => {
    playWanted = false;
  },
);

function onLoadStart() {
  hasStarted.value = false;
  loadAttempt.value += 1;
  markBuffering();
  const el = activeEl.value;
  if (!el?.paused) return;
  isPlaying.value = false;
  if (playWanted && !props.managed) nextTick(playIfPaused);
}

function settleBuffering() {
  isBuffering.value = false;
}

// The veil itself stays up for every buffering moment (dropping it even
// briefly is the black flash this fix exists to remove), but the loading
// message waits out a short grace period so a local file, which resolves in
// a few milliseconds, never flashes one on its way to playing.
const LOADING_MESSAGE_DELAY_MS = 400;
const showLoadingMessage = ref(false);
let loadingMessageTimer: ReturnType<typeof setTimeout> | undefined;
watch([isBuffering, foreground], ([buffering, active]) => {
  clearTimeout(loadingMessageTimer);
  if (!buffering || !active) {
    showLoadingMessage.value = false;
    return;
  }
  loadingMessageTimer = setTimeout(() => {
    showLoadingMessage.value = true;
  }, LOADING_MESSAGE_DELAY_MS);
});
onUnmounted(() => clearTimeout(loadingMessageTimer));

// Reuses the timer behind ActivityStatus's own "Still waiting" line rather
// than picking a second threshold, so the recovery actions below appear on
// the same 15s the message already admits something is wrong. Without them
// the only other way out is the stream route's 30s fetch timeout, which is a
// long time to sit on a clip that is never going to arrive.
const displayBuffering = computed(() => foreground.value && isBuffering.value);
const { isSlow: loadIsSlow } = useActivityTimer(loadAttempt, displayBuffering);

const VOLUME_STORAGE_KEY = "gaqSrs:playerVolume";
const volume = ref(1);
const effectiveVolume = computed(() => props.managed && props.masterVolume !== undefined
  ? Math.max(0, Math.min(1, props.masterVolume)) : volume.value);
function changeVolume(event: Event) {
  const value = Number((event.target as HTMLInputElement).value);
  volume.value = value;
  if (props.managed) emit("update:master-volume", value);
}

onMounted(() => {
  try {
    const stored = Number(localStorage.getItem(VOLUME_STORAGE_KEY) ?? 1);
    if (Number.isFinite(stored) && stored >= 0 && stored <= 1) {
      volume.value = stored;
    }
  } catch {
    // localStorage unavailable (private browsing, locked-down environment) -
    // falls back to the default volume for this session.
  }
});

watch(volume, (value) => {
  try {
    localStorage.setItem(VOLUME_STORAGE_KEY, String(value));
  } catch {
    // localStorage unavailable - the slider still works for this session, it
    // just won't persist.
  }
});

const activeEl = computed<HTMLMediaElement | null>(() =>
  mediaKind.value === "video" ? videoRef.value : audioRef.value,
);

// mediaKind can change after mount and after playback has started: forcedMode
// (a scope's quiz-mode preference) loads asynchronously and can resolve after
// the user hits play. When that happens, Vue swaps the mounted <video>/<audio>
// element - but nothing else stops the outgoing one first, and some browsers
// keep a removed media element's audio playing in the background. This runs
// in Vue's default "pre" flush, before that DOM swap, so the ref below still
// points at the outgoing element when we pause it.
watch(mediaKind, () => {
  videoRef.value?.pause();
  audioRef.value?.pause();
  isPlaying.value = false;
  currentTime.value = 0;
  duration.value = 0;
  loadedSrc.value = null;
  settleBuffering();
});

const showVeil = computed(() => quizType.value === "audio" || !isPlaying.value || isBuffering.value);

// "Ready?" until this clip has actually played once, "Paused" after that.
const hasStarted = ref(false);
const idleMood = computed(() => {
  if (isPlaying.value) return props.guessing ? "guess" : "listening";
  return hasStarted.value ? "paused" : "ready";
});
const IDLE_TEXT = { listening: "Listening...", guess: "Guess?", paused: "Paused", ready: "Ready?" } as const;
const progressPercent = computed(() => (duration.value > 0 ? (currentTime.value / duration.value) * 100 : 0));

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function onTimeUpdate() {
  if (activeEl.value) currentTime.value = activeEl.value.currentTime;
}

let clearDurationProbe: (() => void) | null = null;
function onLoadedMetadata() {
  clearDurationProbe?.();
  clearDurationProbe = null;
  const el = activeEl.value;
  if (!el) return;
  const cardId = props.card.id;

  if (Number.isFinite(el.duration) && el.duration > 0) {
    duration.value = el.duration;
    if (props.randomStart && !props.managed) {
      el.currentTime = randomStartTime(el.duration, props.playLength);
    }
    return;
  }

  // Some webm streams report a duration of Infinity, NaN, or 0 until the
  // browser scans to the end of the stream; seeking past the end forces
  // that scan, then durationchange reports the real value. Standard
  // workaround for this browser quirk. A 0-duration loadedmetadata used to
  // slip past the check above (Number.isFinite(0) is true) and freeze the
  // scrub bar's total at "0:00" forever - see the fix's history entry.
  //
  // durationchange can itself fire more than once with a still-invalid
  // value before the real one lands, so this keeps listening (rather than
  // consuming a single { once: true } event) until a genuinely resolved
  // (> 0) duration shows up - capped at a few attempts so a clip that truly
  // never resolves settles into a safe state instead of listening forever.
  const MAX_DURATION_ATTEMPTS = 5;
  let durationAttempts = 0;
  const onDurationChange = () => {
    if (disposed || managedStopped.value || el !== activeEl.value || props.card.id !== cardId) {
      el.removeEventListener("durationchange", onDurationChange);
      return;
    }
    durationAttempts += 1;
    const resolved = el.duration;
    const isResolved = Number.isFinite(resolved) && resolved > 0;
    if (!isResolved && durationAttempts < MAX_DURATION_ATTEMPTS) return;
    el.removeEventListener("durationchange", onDurationChange);
    duration.value = isResolved ? resolved : 0;
    el.currentTime = props.managed ? managedController.value?.getSnapshot().startOffset ?? 0
      : props.randomStart && isResolved ? randomStartTime(resolved, props.playLength) : 0;
  };
  clearDurationProbe = () => el.removeEventListener("durationchange", onDurationChange);
  el.addEventListener("durationchange", onDurationChange);
  el.currentTime = 1e101;
}

// Only the element that is mounted right now can report a failure, and only
// for a reason that is actually about the clip. An error from any other
// element is about a source we already moved off: the <video> immediately
// after "Use audio", or the previous card's load inside
// CardPreviewModal, which keeps one player mounted across cards. And
// MEDIA_ERR_ABORTED means the load was torn down at our own request (a
// source swapped in by a background download, a card advance), not that the
// clip is broken - reporting that as a failure is what put the veil over a
// clip that then played perfectly.
const MEDIA_ERR_ABORTED = 1;

function onError(event: Event) {
  const el = event.target as HTMLMediaElement | null;
  if (!el || el !== activeEl.value) return;
  if (el.error?.code === MEDIA_ERR_ABORTED) return;

  settleBuffering();
  const kind = mediaKind.value;
  failedKind.value = kind;
  failedOffline.value = isOfflineUncachedFailure(offlineMode.value, el.currentSrc || el.getAttribute("src"));
  errorMessage.value = failedOffline.value
    ? OFFLINE_CLIP_MESSAGE
    : kind === "video" ? "Video failed to load." : "Couldn't load this clip.";
}

// The browser reaching a playable state retracts whatever failure is on
// screen: a verdict must never outlive the element it was about. Nothing
// else could clear one before, so a stale error sat over a clip that was
// already loaded and playing until the card changed.
function markPlayable() {
  settleBuffering();
  clearFailure();
  if (loadedSrc.value === null) loadedSrc.value = cardSrc.value;
}

function clearFailure() {
  errorMessage.value = null;
  failedKind.value = null;
  failedOffline.value = false;
}

// Clears a stale error the moment the media source actually changes - covers
// a successful fallback download below (the new local path recomputes `src`),
// switching this card to audio, and `card` changing while this component
// stays mounted (it doesn't remount per card inside CardPreviewModal, unlike
// /study). The failure state goes with it: whatever failed is no longer what
// is loaded.
watch(src, () => {
  clearFailure();
  settleBuffering();
});

// Re-attempts the source already loaded, without touching the card's stored
// paths. The cheapest recovery for a clip that streams from the CDN, where
// a transient failure is the likely cause - a full redownload below is the
// heavier answer, and only applies to a card with a local path to replace.
// Goes through activeEl, not videoRef: a stalled load offers this too, and
// that can be the <audio> element.
function retryLoad() {
  clearFailure();
  loadedSrc.value = null;
  const element = activeEl.value;
  if (props.managed) {
    retireManaged();
    if (element && src.value) element.setAttribute("src", src.value);
  }
  element?.load();
  if (props.managed && element && src.value) bindManaged(element);
}

const {
  downloading,
  downloadProgress,
  downloadError,
  downloadKey,
  canDownload,
  canRetryDownload,
  hasAnyDownloadableSource,
  downloadMedia,
  cancelDownload,
} = useCardDownloads();

// The ways out of a slow clip, offered as soon as it shows as loading or
// downloading. A file already on disk has nowhere else to come from.
const loadsRemotely = computed(() => canUseRemote.value && !(mediaKind.value === "video" ? localVideoPath.value : localAudioPath.value));
const canUseAudio = computed(() => mediaKind.value === "video" && hasAudioSource.value);
const canSwitch = computed(() => Boolean(props.canSwitchSource) && writableCard.value && props.clipSource !== "animethemes" && loadsRemotely.value);
const switchingSource = ref(false);
const switchError = ref<string | null>(null);
const switchNote = ref<string | null>(null);
watch(() => props.card.id, () => { switchError.value = switchNote.value = null; });

function useAudio() {
  const wasSaving = savingForAutoplay.value !== null;
  audioFallbackChosen.value = true;
  if (writableCard.value) {
    keepAsAudio(props.card.id);
    if (!props.card.playsAsAudio) audioQuestion.value = "asking";
  }
  cancelDownload(props.card.id, "video");
  // A download being waited on plays the clip itself once it stops.
  if (!wasSaving) void nextTick(playIfPaused);
}

// Asked after Audio only: whether the song should play as audio for good. Left
// alone or answered No, it stays audio until the page is refreshed.
async function alwaysPlayAsAudio() {
  const cardId = props.card.id;
  audioQuestion.value = "saving";
  try {
    await $fetch("/api/cards/plays-as-audio", { method: "POST", body: { ids: [cardId], playsAsAudio: true } });
    if (disposed || props.card.id !== cardId) return;
    audioQuestion.value = null;
    emit("always-audio");
  } catch {
    if (!disposed && props.card.id === cardId) audioQuestion.value = "failed";
  }
}

async function switchSource() {
  const cardId = props.card.id;
  const kind = mediaKind.value;
  if (switchingSource.value) return;
  switchingSource.value = true;
  switchError.value = switchNote.value = null;
  try {
    const { card, note } = await $fetch<{ card: { animethemesVideoUrl: string | null; animethemesAudioUrl: string | null }; note: string | null }>(
      "/api/cards/switch-source", { method: "POST", body: { cardId } });
    if (disposed || managedStopped.value || props.card.id !== cardId) return;
    switchNote.value = note;
    const wasSaving = savingForAutoplay.value !== null;
    emit("source-switched", { videoUrl: card.animethemesVideoUrl, audioUrl: card.animethemesAudioUrl });
    loadedSrc.value = null;
    cancelDownload(cardId, kind);
    if (!wasSaving) void nextTick(playIfPaused);
  } catch (error) {
    if (!disposed && props.card.id === cardId) switchError.value = extractErrorMessage(error, "Couldn't switch the source.");
  } finally {
    switchingSource.value = false;
  }
}

async function runDownload(kind: "video" | "audio"): Promise<string | null> {
  const cardId = mediaLibraryCardId(props.card, props.readOnly);
  if (cardId === null) return null;
  const result = await downloadMedia<{ localVideoPath: string | null; localAudioPath: string | null }>(
    cardId,
    cardId,
    kind,
  );
  if (disposed || managedStopped.value || props.card.id !== cardId) return null;
  if (!result) return null;
  const localPath = kind === "video" ? result.localVideoPath : result.localAudioPath;
  if (localPath) emit("local-path-updated", { kind, localPath });
  return localPath;
}

// The failure veil's own download action: the point of this one is to replace
// what is loaded right now, so it releases the pin above. The background
// auto-download below deliberately does not.
async function retryDownload(kind: "video" | "audio"): Promise<string | null> {
  const localPath = await runDownload(kind);
  if (localPath) loadedSrc.value = null;
  return localPath;
}

// Recovers a stale local file (moved/deleted from the media library folder)
// that still has a remote reference: clear the stored local path first - the
// download route refuses to download over an existing one, the same
// constraint feature 27's Clear button works around - then redownload fresh.
// A successful redownload's new local path recomputes `src`, which is what
// clears the failure state above.
async function redownload(kind: "video" | "audio") {
  const cardId = mediaLibraryCardId(props.card, props.readOnly);
  if (cardId === null) return;
  try {
    const body =
      kind === "video" ? { id: props.card.id, localVideoPath: null } : { id: props.card.id, localAudioPath: null };
    await $fetch("/api/cards", { method: "PATCH", body });
    if (disposed || managedStopped.value || props.card.id !== cardId) return;
    emit("local-path-cleared", { kind });
  } catch {
    downloadError[props.card.id] = `Failed to clear the stale local ${kind} file.`;
    return;
  }
  await retryDownload(kind);
}

// Silently downloads the currently-resolved media kind in the background -
// same trigger shape as the stream-cache prefetch above (computed ->
// onMounted + watch, no `immediate`), and the same download call the manual
// "Download video/audio" fallback buttons below use, minus that one's pin
// release: this is filling the library for next time, not fixing what is on
// screen, so it must not disturb playback. `canDownload` already covers
// "nothing to download" (no remote source, or already local), so this
// settles to null on its own once the download lands.
const autoDownloadTarget = computed<"video" | "audio" | null>(() =>
  writableCard.value && foreground.value && canUseRemote.value && props.autoDownload && props.hasDefaultDownloadFolder && canDownload(props.card, mediaKind.value)
    ? mediaKind.value
    : null,
);

function triggerAutoDownload(kind: "video" | "audio" | null) {
  if (!kind || !canUseRemote.value) return;
  runDownload(kind);
}

const autoplayPlan = computed(() =>
  planAutoplay({
    autoplay: !props.managed && Boolean(props.autoplay),
    hasSource: Boolean(src.value),
    canDownloadFirst: writableCard.value && canUseRemote.value && props.hasDefaultDownloadFolder === true && canDownload(props.card, mediaKind.value),
  }),
);

// The autoplay download is the one download for this mount, so Auto Download
// must not start a second one for the same card and kind.
onMounted(() => {
  if (autoplayPlan.value !== "download-then-play") triggerAutoDownload(autoDownloadTarget.value);
});
watch(autoDownloadTarget, (kind) => triggerAutoDownload(kind));
onMounted(() => {
  if (!props.managed && props.startOnMount) nextTick(playIfPaused);
});
onMounted(() => {
  if (autoplayPlan.value !== "none") runAutoplay(autoplayPlan.value);
});

const savingForAutoplay = ref<"video" | "audio" | null>(null);
watch(availabilityPending, (pending, previous) => {
  if (!props.managed && previous && !pending && (props.autoplay || props.startOnMount) && src.value) nextTick(playIfPaused);
});

async function runAutoplay(plan: "play" | "download-then-play") {
  const cardId = props.card.id;
  const generation = commandGeneration;
  quietPlay = true;
  if (plan === "download-then-play" && canUseRemote.value) {
    const kind = mediaKind.value;
    savingForAutoplay.value = kind;
    // A failed download is already reported through downloadError; the
    // remote stream still plays.
    await retryDownload(kind);
    savingForAutoplay.value = null;
    await nextTick();
  }
  if (!disposed && props.card.id === cardId && generation === commandGeneration) playIfPaused();
}

function playIfPaused() {
  if (disposed || managedStopped.value || props.playbackHeld) return;
  if (props.managed) { void playManaged(); return; }
  const el = activeEl.value;
  if (!el?.paused) return;
  playWanted = true;
  // A veil can outlive a source that never finished loading, so pressing
  // play reloads first. The S hotkey always reached this function, while
  // the button itself was disabled by the veil - this is what made a
  // working clip look dead behind a button that did nothing.
  if (errorMessage.value) retryLoad();
  // AudioContext starts suspended under autoplay policy; resuming here,
  // inside a real click/keypress handler, is what actually unlocks it.
  audioContext?.resume();
  const generation = commandGeneration;
  el.play().then(() => { if (disposed || props.playbackHeld || generation !== commandGeneration) el.pause(); }).catch((error: DOMException) => {
    if (disposed) return;
    // The reload above tears down an in-flight play request. That abort is
    // ours, the same way MEDIA_ERR_ABORTED is in onError.
    if (error?.name === "AbortError") return;
    playWanted = false;
    // The browser holds back autoplay until the page has had a click or key
    // press, so the first song after a reload stays on "Ready?".
    const quiet = quietPlay;
    quietPlay = false;
    if (quiet && error?.name === "NotAllowedError") return;
    failedOffline.value = isOfflineUncachedFailure(offlineMode.value, el.currentSrc || el.getAttribute("src"));
    errorMessage.value = failedOffline.value ? OFFLINE_CLIP_MESSAGE : "Couldn't play this clip.";
    // Without a kind the veil below renders its message and no actions at
    // all, which is the dead end this fix exists to remove.
    failedKind.value = mediaKind.value;
  });
}

function togglePlay() {
  if (!foreground.value || disposed) return;
  const el = activeEl.value;
  if (!el) return;
  quietPlay = false;
  if (el.paused) playIfPaused();
  else pausePlayback();
}

type ManagedController = ReturnType<typeof createManagedPlayback>;
const managedController = shallowRef<ManagedController | null>(null);
const managedSnapshot = shallowRef<ManagedPlaybackSnapshot | null>(null);
const connectionWaiters = new Set<(result: ManagedController | ManagedPlaybackFailure) => void>();
let managedGeneration = 0;
let commandGeneration = 0;

function settleConnections(result: ManagedController | ManagedPlaybackFailure) {
  for (const finish of [...connectionWaiters]) finish(result);
}

function retireManaged() {
  managedGeneration += 1;
  commandGeneration += 1;
  const controller = managedController.value;
  managedController.value = null;
  controller?.stop();
  settleConnections({ status: "cancelled" });
}

function bindManaged(element: HTMLMediaElement) {
  if (!props.managed || managedStopped.value || disposed) return;
  if (managedController.value) retireManaged();
  const generation = managedGeneration;
  const controller = createManagedPlayback(element, {
    ...props.managed,
    startAt: (length) => props.randomStart && length ? randomStartTime(length, props.playLength) : 0,
    onChange: (snapshot) => {
      if (generation !== managedGeneration || disposed) return;
      managedSnapshot.value = snapshot;
      duration.value = snapshot.duration ?? 0;
      currentTime.value = snapshot.currentTime;
      emit("managed-state", snapshot);
    },
  });
  managedController.value = controller;
  settleConnections(controller);
  void controller.prepare();
}

watch(src, () => { if (props.managed && managedController.value) retireManaged(); }, { flush: "pre" });
watch([activeEl, src], ([element, source]) => {
  if (element && source) bindManaged(element);
}, { flush: "post" });

watch(() => props.managed?.role, (role) => { if (role) managedController.value?.setRole(role); });
const managedPresentationId = props.managed?.presentationId;
watch(() => props.managed?.presentationId, (id) => {
  if (id !== managedPresentationId) stopPlayback();
});

async function connectedController(): Promise<ManagedController | ManagedPlaybackFailure> {
  await nextTick();
  if (disposed || managedStopped.value || !props.managed) return { status: "cancelled" };
  if (managedController.value) return managedController.value;
  if (!availabilityPending.value && !src.value) return { status: "failed", reason: "source" };
  return new Promise((resolve) => {
    const finish = (result: ManagedController | ManagedPlaybackFailure) => {
      clearTimeout(timeout);
      connectionWaiters.delete(finish);
      resolve(result);
    };
    const timeout = setTimeout(() => finish({ status: "failed", reason: "timeout" }), 30_000);
    connectionWaiters.add(finish);
  });
}

async function prepareManaged(): Promise<ManagedPlaybackResult<"ready">> {
  const generation = commandGeneration;
  const controller = await connectedController();
  if (generation !== commandGeneration || disposed || managedStopped.value) return { status: "cancelled" };
  return "status" in controller ? controller : controller.prepare();
}

async function playManaged(): Promise<ManagedPlaybackResult<"playing">> {
  if (props.playbackHeld) return { status: "cancelled" };
  if (foreground.value && errorMessage.value) retryLoad();
  const generation = commandGeneration;
  const controller = await connectedController();
  if (generation !== commandGeneration || disposed || managedStopped.value || props.playbackHeld) return { status: "cancelled" };
  if ("status" in controller) return controller;
  audioContext?.resume().catch(() => {});
  const result = await controller.play();
  if (controller === managedController.value && !disposed && result.status === "playing") fadeEnvelope?.resume();
  if (controller === managedController.value && !disposed && result.status === "failed") {
    errorMessage.value = "Couldn't play this clip.";
    failedKind.value = mediaKind.value;
  }
  return result;
}

function pausePlayback() {
  playWanted = false;
  fadeEnvelope?.hold();
  commandGeneration += 1;
  settleConnections({ status: "cancelled" });
  if (props.managed) managedController.value?.pause();
  else activeEl.value?.pause();
}

watch(() => props.playbackHeld, (held) => { if (held) pausePlayback(); }, { flush: "sync" });

function stopPlayback() {
  if (!props.managed || managedStopped.value) return;
  const wasForeground = foreground.value;
  managedStopped.value = true;
  clearDurationProbe?.();
  if (wasForeground && props.tintChrome) setTint(null);
  const controller = managedController.value;
  retireManaged();
  if (controller) {
    managedSnapshot.value = controller.getSnapshot();
    emit("managed-state", managedSnapshot.value);
  }
  stopAmbientInterval();
  stopVisualizerLoop();
  stopLastPlayedTimer();
  teardownAudioGraph();
}

const obscureActive = computed(() => (quizType.value === "video" ? (props.obscure ?? null) : null));

const peephole = ref<{ x: number; y: number }>({ x: 50, y: 50 });
let peepholeFrame = 0;
function stopPeephole() {
  cancelAnimationFrame(peepholeFrame);
  peepholeFrame = 0;
}
function startPeephole() {
  stopPeephole();
  peephole.value = { x: 50, y: 50 };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const startedAt = performance.now();
  const tick = (now: number) => {
    peephole.value = peepholeCenter((now - startedAt) / 1000, props.card.id);
    peepholeFrame = requestAnimationFrame(tick);
  };
  peepholeFrame = requestAnimationFrame(tick);
}
watch(
  () => obscureActive.value === "peephole",
  (on) => (on ? startPeephole() : stopPeephole()),
);
onMounted(() => {
  if (obscureActive.value === "peephole") startPeephole();
});

// The frame is always 16:9, so its height is 9/16 of the cqw width it measures.
const PEEPHOLE_RADIUS_CQW = PEEPHOLE_RADIUS * (9 / 16) * 100;
const videoObscureStyle = computed(() =>
  obscureActive.value === "peephole"
    ? { clipPath: `circle(${PEEPHOLE_RADIUS_CQW}cqw at ${peephole.value.x}% ${peephole.value.y}%)` }
    : undefined,
);

onBeforeUnmount(() => {
  disposed = true;
  stopPeephole();
  clearDurationProbe?.();
  stopPlayback();
  for (const element of [videoRef.value, audioRef.value]) {
    element?.pause();
    element?.removeAttribute("src");
    element?.load();
  }
});

// Read straight from the element: the reactive currentTime only moves on timeupdate.
function getMediaTime(): { currentTime: number; duration: number | null } | null {
  const el = activeEl.value;
  if (!el) return null;
  return { currentTime: el.currentTime, duration: Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null };
}

defineExpose({ prepare: prepareManaged, play: playManaged, pause: pausePlayback, stop: stopPlayback,
  getSnapshot: () => managedSnapshot.value, playIfPaused, getMediaTime,
  prepareGain, rampGain, holdGain: () => fadeEnvelope?.hold(),
  resumeGain: () => fadeEnvelope?.resume(), getGainSnapshot: () => fadeEnvelope?.getSnapshot() ?? null });

// Ambient glow: samples the *same* <video> already decoding for playback via
// canvas, rather than a second <video> playing a duplicate stream - avoids
// doubling network/decode cost for remote animethemes.moe clips. When
// showCoverArt is active instead, samples the cover <img> already rendered
// in the frame the same way - one shared canvas, whichever source is on
// screen.
const ambientCanvasRef = ref<HTMLCanvasElement | null>(null);
const coverImageRef = ref<HTMLImageElement | null>(null);
let ambientInterval: ReturnType<typeof setInterval> | null = null;
let ambientPrimed = false;

const AMBIENT_SAMPLE_MS = 100;
// Each sample is blended over the last at this opacity, so a hard cut in the
// video eases into the new colours over roughly half a second instead of
// snapping on the next tick.
const AMBIENT_BLEND = 0.22;

// A blurred or pixelated picture still gives its colours away through the glow.
const ambientActive = computed(
  () =>
    foreground.value &&
    Boolean(props.ambient) &&
    !obscureActive.value &&
    (quizType.value === "video" || showCoverArt.value),
);

function ambientSource(): CanvasImageSource | null {
  if (showCoverArt.value) {
    const img = coverImageRef.value;
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }
  const video = videoRef.value;
  return video && video.readyState >= 2 ? video : null;
}

function drawAmbientFrame(blend = true) {
  if (!ambientActive.value || disposed) return;
  const canvas = ambientCanvasRef.value;
  const ctx = canvas?.getContext("2d");
  const source = ambientSource();
  if (!canvas || !ctx || !source) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  ctx.globalAlpha = blend && ambientPrimed && !reduceMotion ? AMBIENT_BLEND : 1;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1;
  ambientPrimed = true;
  if (props.tintChrome && ambientDraws++ % TINT_EVERY_DRAWS === 0) updateTint(ctx, canvas);
}

// Accent colours follow the clip at a calmer pace than the glow itself, so
// buttons don't flicker through every cut.
const TINT_EVERY_DRAWS = 10;
let ambientDraws = 0;
const { setTint } = useAmbientTint();

function updateTint(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
  try {
    setTint(dominantTint(ctx.getImageData(0, 0, canvas.width, canvas.height).data));
  } catch {
    // A cross-origin cover taints the canvas; the accents stay pink.
    setTint(null);
  }
}

watch(
  () => Boolean(props.tintChrome) && ambientActive.value,
  (on) => {
    if (!on) setTint(null);
  },
);
onUnmounted(() => {
  if (foreground.value && props.tintChrome) setTint(null);
});

// Last played: a small frame (or the cover, for an audio card) kept for the
// rest of the app's ambient backdrop. Refreshed while playing so it ends up
// on wherever the user stopped rather than the clip's first second.
const LAST_PLAYED_EVERY_MS = 5000;
const MIN_BACKDROP_LUMA = 24;
const { setLastPlayed } = useLastPlayed();
let lastPlayedTimer: ReturnType<typeof setInterval> | null = null;
let snapshotCanvas: HTMLCanvasElement | null = null;

function recordLastPlayed() {
  if (!foreground.value || disposed || !writableCard.value) return;
  const meta = props.lastPlayed;
  if (!meta) return;
  const base = { cardId: props.card.id, songTitle: meta.songTitle, animeTitle: meta.animeTitle };
  if (showCoverArt.value) {
    const cover = coverSource.value;
    if (cover) setLastPlayed({ ...base, image: cover, tint: null });
    return;
  }
  const video = videoRef.value;
  if (!video || video.readyState < 2) return;
  snapshotCanvas ??= Object.assign(document.createElement("canvas"), { width: 192, height: 108 });
  const ctx = snapshotCanvas.getContext("2d");
  if (!ctx) return;
  try {
    ctx.drawImage(video, 0, 0, snapshotCanvas.width, snapshotCanvas.height);
    const pixels = ctx.getImageData(0, 0, snapshotCanvas.width, snapshotCanvas.height).data;
    // A fade-in or fade-out frame would blank the backdrop on every page.
    if (meanLuma(pixels) < MIN_BACKDROP_LUMA) return;
    const tint = dominantTint(pixels);
    setLastPlayed({ ...base, image: snapshotCanvas.toDataURL("image/jpeg", 0.72), tint });
  } catch {
    // A tainted frame can't be read back; keep the previous backdrop.
  }
}

function startLastPlayedTimer() {
  stopLastPlayedTimer();
  if (!props.lastPlayed || !foreground.value) return;
  recordLastPlayed();
  lastPlayedTimer = setInterval(recordLastPlayed, LAST_PLAYED_EVERY_MS);
}

function stopLastPlayedTimer() {
  if (lastPlayedTimer !== null) {
    clearInterval(lastPlayedTimer);
    lastPlayedTimer = null;
  }
}
onUnmounted(stopLastPlayedTimer);

function stopAmbientInterval() {
  if (ambientInterval !== null) {
    clearInterval(ambientInterval);
    ambientInterval = null;
  }
}

function startAmbientLoop() {
  stopAmbientInterval();
  drawAmbientFrame();
  ambientInterval = setInterval(() => drawAmbientFrame(), AMBIENT_SAMPLE_MS);
}

// Settles on the exact paused frame rather than leaving a half-blended one.
function stopAmbientLoop() {
  stopAmbientInterval();
  drawAmbientFrame(false);
}

// flush: "post" so a freshly mounted canvas exists before the first draw.
watch(ambientActive, (active) => {
  ambientPrimed = false;
  if (active && isPlaying.value) {
    startAmbientLoop();
  } else {
    stopAmbientLoop();
  }
}, { flush: "post" });

onUnmounted(stopAmbientInterval);

// A media element can have only one source node, shared by its visualizer and fade.
let audioContext: AudioContext | null = null;
let analyserNode: AnalyserNode | null = null;
// Finer than the record ring's analyser, and set up as party mode's bars expect.
const musicAnalyser = shallowRef<AnalyserNode | null>(null);
let sourceNode: MediaElementAudioSourceNode | null = null;
let fadeNode: GainNode | null = null;
let fadeEnvelope: ReturnType<typeof createMediaGain> | null = null;
let graphElement: HTMLMediaElement | null = null;
const failedGraphElements = new WeakSet<HTMLMediaElement>();

function teardownAudioGraph() {
  fadeEnvelope?.stop();
  fadeNode?.disconnect();
  fadeEnvelope = null;
  fadeNode = null;
  graphElement = null;
  sourceNode?.disconnect();
  analyserNode?.disconnect();
  if (audioContext && audioContext.state !== "closed") {
    audioContext.close().catch(() => {});
  }
  audioContext = null;
  analyserNode = null;
  musicAnalyser.value = null;
  sourceNode = null;
}

function setupAudioGraph(el: HTMLMediaElement, ready?: AudioContext): boolean {
  if (graphElement === el && audioContext) return true;
  if (failedGraphElements.has(el) || typeof AudioContext === "undefined") return false;
  teardownAudioGraph();
  let context: AudioContext | null = null;
  let source: MediaElementAudioSourceNode | null = null;
  try {
    context = ready ?? new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 128;
    const gain = context.createGain();
    source = context.createMediaElementSource(el);
    source.connect(analyser);
    const bars = createMusicAnalyser(context);
    source.connect(bars);
    analyser.connect(gain);
    gain.connect(context.destination);
    audioContext = context;
    analyserNode = analyser;
    musicAnalyser.value = bars;
    sourceNode = source;
    graphElement = el;
    fadeNode = gain;
    fadeEnvelope = createMediaGain(gain.gain, () => context!.currentTime);
    return true;
  } catch {
    failedGraphElements.add(el);
    // Once a source exists, keep a direct output path if graph setup fails.
    if (source && context) {
      source.disconnect();
      source.connect(context.destination);
      audioContext = context;
      sourceNode = source;
      graphElement = el;
    } else void context?.close().catch(() => {});
    return false;
  }
}

// Listens in on a video's sound for the music player. Only a running context
// may take the sound over, since a blocked one would mute the clip; without one
// the bars play their stand-in motion.
async function tapForMusicPlayer() {
  const el = activeEl.value;
  if (!props.musicPlayer || !el || !isPlaying.value || disposed || failedGraphElements.has(el) || typeof AudioContext === "undefined") return;
  if (graphElement === el) {
    if (audioContext?.state === "suspended") void audioContext.resume().catch(() => {});
    return;
  }
  const context = new AudioContext();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    context.resume().catch(() => {}),
    new Promise<void>((resolve) => { timeout = setTimeout(resolve, 1000); }),
  ]);
  clearTimeout(timeout);
  const wanted = context.state === "running" && !disposed && activeEl.value === el && graphElement !== el;
  if (!wanted || !setupAudioGraph(el, context)) {
    if (audioContext !== context) void context.close().catch(() => {});
  }
}
watch(() => props.musicPlayer, () => void tapForMusicPlayer());

async function prepareGain(): Promise<boolean> {
  if (!props.managed || disposed || managedStopped.value || !activeEl.value) return false;
  const element = activeEl.value;
  if (!setupAudioGraph(element) || !fadeEnvelope || !audioContext) return false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    // Some autoplay policies leave resume pending until another user gesture.
    await Promise.race([
      audioContext.resume(),
      new Promise<void>((resolve) => { timeout = setTimeout(resolve, 1000); }),
    ]);
    return !disposed && !managedStopped.value && graphElement === element
      && audioContext?.state === "running";
  } catch { return false; }
  finally { clearTimeout(timeout); }
}

function rampGain(value: number, seconds: number, curve?: GainCurve): boolean {
  if (!fadeEnvelope || audioContext?.state !== "running" || managedStopped.value) return false;
  fadeEnvelope.ramp(value, seconds, curve);
  return true;
}

watch(activeEl, (newEl) => {
  teardownAudioGraph();
  if (newEl && (props.managed || mediaKind.value === "audio")) setupAudioGraph(newEl);
});

const visualizerCanvasRef = ref<HTMLCanvasElement | null>(null);
const visualizerActive = computed(() => foreground.value && showCoverArt.value && isPlaying.value && !props.musicPlayer);
let visualizerRafId: number | null = null;
let visualizerFrequencyData: Uint8Array | null = null;
let visualizerMaskColor = "";

// A single smooth closed loop around .record-disk's edge, not discrete bars -
// the record is centered in the frame (flexbox) and the canvas matches the
// frame's exact 16:9 aspect ratio (320x180), so canvas-space center (160, 90)
// lines up with the disk's own center with no extra measurement needed. The
// disk is 45% of frame width, so its radius in canvas units is
// 0.225 * 320 = 72; the loop's resting radius sits a few px outside that.
const VISUALIZER_BASE_RADIUS = 78;
const VISUALIZER_MAX_DEFORM = 10;
const VISUALIZER_LINE_WIDTH = 3;
// Averaging each sample with its circular neighbors keeps the loop reading
// as one continuous, evenly-moving circle with a few soft bulges - real
// audio energy concentrates in a handful of frequency bins, and without
// this a bar-by-bar reading of raw data looked like a spiky, uneven ring
// (or, worse, most of it flat since the loud bins cluster together).
const VISUALIZER_SMOOTHING_WINDOW = 4;

// Circular moving average (wraps around, since this is a closed loop, not a
// linear row) - smooths raw per-bin amplitude into a gentler shape.
function smoothedAmplitudes(data: Uint8Array): number[] {
  const n = data.length;
  const result = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let o = -VISUALIZER_SMOOTHING_WINDOW; o <= VISUALIZER_SMOOTHING_WINDOW; o++) {
      sum += data[(i + o + n) % n];
    }
    result[i] = sum / (VISUALIZER_SMOOTHING_WINDOW * 2 + 1) / 255;
  }
  return result;
}

function drawVisualizerFrame() {
  const canvas = visualizerCanvasRef.value;
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx || !analyserNode) return;
  if (!visualizerFrequencyData || visualizerFrequencyData.length !== analyserNode.frequencyBinCount) {
    visualizerFrequencyData = new Uint8Array(analyserNode.frequencyBinCount);
  }
  analyserNode.getByteFrequencyData(visualizerFrequencyData);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;

  const amplitudes = smoothedAmplitudes(visualizerFrequencyData);
  const n = amplitudes.length;
  const points: [number, number][] = amplitudes.map((amplitude, i) => {
    const angle = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const radius = VISUALIZER_BASE_RADIUS + amplitude * VISUALIZER_MAX_DEFORM;
    return [centerX + radius * Math.cos(angle), centerY + radius * Math.sin(angle)];
  });

  // Smooth closed loop through every point: start at the midpoint before the
  // first point, then quadratic-curve through each point toward the next
  // midpoint. This keeps the ring continuous and rounded (not a jagged
  // polygon) without needing a full spline library for what's ultimately a
  // ~64-point circle.
  ctx.beginPath();
  const last = points[n - 1];
  const first = points[0];
  ctx.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
  for (let i = 0; i < n; i++) {
    const current = points[i];
    const next = points[(i + 1) % n];
    ctx.quadraticCurveTo(current[0], current[1], (current[0] + next[0]) / 2, (current[1] + next[1]) / 2);
  }
  ctx.closePath();

  // Stroke the loop as an opaque mask, then stamp the cover image into it
  // via "source-in" - the actual cover's color ends up in the ring instead
  // of a derived/fallback color. Drawing/compositing onto a canvas is
  // always allowed regardless of CORS (only *reading* pixels back out via
  // getImageData is restricted), so this never needs the visible
  // record-label <img> to grant anything - it works or falls back to this
  // solid mask color (--accent) exactly the same way either way. The heavy
  // CSS blur on .visualizer-canvas is what keeps this from reading as a tiny
  // window into the art - the point is a wash of the cover's color, not the
  // image.
  ctx.strokeStyle = visualizerMaskColor;
  ctx.lineWidth = VISUALIZER_LINE_WIDTH;
  ctx.lineJoin = "round";
  ctx.stroke();

  const cover = coverImageRef.value;
  if (cover && cover.complete && cover.naturalWidth > 0) {
    ctx.globalCompositeOperation = "source-in";
    ctx.drawImage(cover, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
  }
}

function visualizerTick() {
  drawVisualizerFrame();
  visualizerRafId = requestAnimationFrame(visualizerTick);
}

function startVisualizerLoop() {
  stopVisualizerLoop();
  const canvas = visualizerCanvasRef.value;
  if (canvas) visualizerMaskColor = getComputedStyle(canvas).getPropertyValue("--accent").trim();
  visualizerTick();
}

function stopVisualizerLoop() {
  if (visualizerRafId !== null) {
    cancelAnimationFrame(visualizerRafId);
    visualizerRafId = null;
  }
  const canvas = visualizerCanvasRef.value;
  const ctx = canvas?.getContext("2d");
  if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
}

// Placeholder styling - Step 2 replaces the bar row with a ring around the
// record disk. The active/inactive lifecycle (this watcher plus the
// onPlay/onPause hooks below) is already final.
watch(visualizerActive, (active) => {
  if (active) startVisualizerLoop();
  else stopVisualizerLoop();
});

onUnmounted(() => {
  stopVisualizerLoop();
  teardownAudioGraph();
});

function onPlay() {
  isPlaying.value = true;
  if (ambientActive.value) startAmbientLoop();
  if (visualizerActive.value) startVisualizerLoop();
}

// "play" fires as soon as playback is requested, even while a remote clip is
// still buffering; "playing" fires once frames/audio are actually rendering.
// Unlike its name suggests, "playing" fires on every resume from a pause too
// (not just a card's first start), which is exactly what the auto-reveal
// timer's own resume logic in study/index.vue relies on.
function onPlaying() {
  if (disposed || managedStopped.value || props.playbackHeld) { activeEl.value?.pause(); return; }
  isPlaying.value = true;
  hasStarted.value = true;
  quietPlay = false;
  markPlayable();
  void tapForMusicPlayer();
  if (foreground.value) {
    startLastPlayedTimer();
    emit("playback-started", playbackEventKey);
  }
}

function onPause() {
  if (activeEl.value && !activeEl.value.paused) return;
  isPlaying.value = false;
  playWanted = false;
  stopAmbientLoop();
  stopVisualizerLoop();
  stopLastPlayedTimer();
  if (foreground.value && !disposed) emit("playback-paused", playbackEventKey);
}

function onEnded() {
  if (foreground.value && !disposed) emit("playback-ended", playbackEventKey);
}

watch(foreground, (active) => {
  if (!active) {
    stopAmbientInterval();
    stopVisualizerLoop();
    stopLastPlayedTimer();
    stopDrag?.();
  } else if (managedSnapshot.value?.state === "playing") {
    startLastPlayedTimer();
    emit("playback-started", playbackEventKey);
  }
}, { flush: "post" });

function onSeeked() {
  if (ambientActive.value) drawAmbientFrame(false);
}

function onLoadedData() {
  markPlayable();
  retryAmbientPreload(4);
}

// readyState reaching HAVE_CURRENT_DATA (the loadeddata event) doesn't
// guarantee the frame is actually blittable to canvas yet - empirically,
// drawImage can still read back fully transparent immediately at that
// event, with no fixed delay before it starts working (varies by
// codec/source). Draw, then check whether it actually produced content
// (any non-zero alpha) rather than trusting the event alone; if not,
// retry briefly. Harmless if it never succeeds before playback starts -
// onPlay's own draw takes over as before.
function retryAmbientPreload(retriesLeft: number) {
  if (!ambientActive.value) return;
  drawAmbientFrame(false);
  if (retriesLeft <= 0) return;
  const canvas = ambientCanvasRef.value;
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return;
  // In CardPreviewModal, this canvas persists across a card change (no
  // remount there, unlike /study). If an earlier card drew the cross-origin
  // cover image onto it (showCoverArt), the canvas is now "tainted" and any
  // getImageData call throws a SecurityError - for the canvas's whole
  // lifetime, not just that one draw. Harmless to just stop retrying here
  // (same as any other reason this optimization can't run): onPlay's own
  // draw still takes over once real playback starts.
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch {
    return;
  }
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 0) return;
  }
  setTimeout(() => retryAmbientPreload(retriesLeft - 1), 150);
}

const { isTypingTarget } = useHotkeyGuard();
const { actionFor, claimSpace, hint: hotkeyHint } = useHotkeys();

function onKeydown(event: KeyboardEvent) {
  if (!foreground.value || disposed || props.playbackHeld || props.keyboardBlocked) return;
  if (isTypingTarget(event)) return;
  const action = actionFor(props.hotkeyScope ?? "preview", event);
  if (action === "playPause") {
    if (event.repeat) return;
    claimSpace(event);
    togglePlay();
  } else if (action === "expand" && props.allowExpand) {
    emit("update:immersive", !props.immersive);
  } else if (event.key === "Escape" && props.immersive) {
    emit("update:immersive", false);
  }
}

onMounted(() => { if (foreground.value) window.addEventListener("keydown", onKeydown); });
watch(foreground, (active) => {
  if (active) window.addEventListener("keydown", onKeydown);
  else window.removeEventListener("keydown", onKeydown);
});
onUnmounted(() => window.removeEventListener("keydown", onKeydown));

function seekToClientX(clientX: number, rect: DOMRect) {
  const el = activeEl.value;
  if (!el || !Number.isFinite(duration.value) || !duration.value) return;
  const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
  const time = ratio * duration.value;
  el.currentTime = time;
  currentTime.value = time;
}

let stopDrag: (() => void) | null = null;

// Pointer events rather than mouse events, so a finger can drag the bar as a
// mouse does: touch screens only fake a mousedown after the finger lifts.
function onScrubPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  isDragging.value = true;
  seekToClientX(event.clientX, rect);

  function onPointerMove(e: PointerEvent) {
    if (e.pointerId === event.pointerId) seekToClientX(e.clientX, rect);
  }
  function onPointerUp(e?: PointerEvent) {
    if (e && e.pointerId !== event.pointerId) return;
    isDragging.value = false;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    stopDrag = null;
  }

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  stopDrag = onPointerUp;
}

// A touch screen has no hover to bring resting controls back, so a tap does:
// it wakes them for a few seconds, and only a tap while they show pauses, as
// in most phone video players.
const controlsAwake = ref(false);
let controlsSleepTimer: ReturnType<typeof setTimeout> | null = null;
let tapWokeControls = false;

function onFramePointerDown(event: PointerEvent) {
  if (event.pointerType === "mouse") return;
  tapWokeControls = isPlaying.value && !controlsAwake.value;
  controlsAwake.value = true;
  if (controlsSleepTimer) clearTimeout(controlsSleepTimer);
  controlsSleepTimer = setTimeout(() => (controlsAwake.value = false), 3000);
}

function onVideoClick() {
  if (tapWokeControls) {
    tapWokeControls = false;
    return;
  }
  togglePlay();
}

onUnmounted(() => {
  if (controlsSleepTimer) clearTimeout(controlsSleepTimer);
});

// iPhones leave volume to the hardware buttons: the property reads 1 whatever
// a page sets, so a slider there would move and change nothing.
const volumeAdjustable = ref(true);
onMounted(() => {
  const probe = document.createElement("audio");
  probe.volume = 0.5;
  volumeAdjustable.value = probe.volume !== 1;
});

onUnmounted(() => stopDrag?.());
</script>

<template>
  <Teleport to="body">
    <canvas v-if="ambientActive" ref="ambientCanvasRef" width="96" height="54" class="ambient-glow" aria-hidden="true" />
  </Teleport>
  <div
    class="player-card"
    :hidden="!foreground && !ghost"
    :inert="!foreground"
    :aria-hidden="!foreground || undefined"
    :class="{ expanded: immersive, 'ambient-glass': ambient, ghost: ghost && !foreground }"
    @click.self="emit('update:immersive', false)"
  >
    <div
      class="player-frame"
      :class="{ 'ambient-glass': ambient, 'controls-rest': isPlaying && !isDragging, 'controls-awake': controlsAwake }"
      @pointerdown="onFramePointerDown"
      @mousemove="onPlayerPointerMove"
      @mouseleave="resetPlayerParallax"
    >
      <span v-if="!hideThemeBadge" class="theme-badge">{{ formatThemeSlotLabel(card.themeSlot) }}</span>
      <button
        v-if="allowExpand"
        type="button"
        class="expand-btn"
        :aria-label="immersive ? 'Collapse' : 'Expand'"
        @click="emit('update:immersive', !immersive)"
      >
        {{ immersive ? "⤡" : "⤢" }}
        <span v-if="hotkeyHint('expand')" class="tooltip">Hotkey: {{ hotkeyHint("expand") }}</span>
      </button>

      <!-- playsinline: without it an iPhone takes any playing video
           fullscreen, out of the page and away from the answer controls. -->
      <video
        v-if="mediaKind === 'video' && src"
        ref="videoRef"
        class="media-el"
        playsinline
        webkit-playsinline
        :class="{ 'obscure-blur': obscureActive === 'blur', 'obscure-under-canvas': obscureActive === 'pixelate' }"
        :style="videoObscureStyle"
        :src="src"
        :volume="effectiveVolume"
        @play="onPlay"
        @playing="onPlaying"
        @pause="onPause"
        @ended="onEnded"
        @timeupdate="onTimeUpdate"
        @loadedmetadata="onLoadedMetadata"
        @loadeddata="onLoadedData"
        @loadstart="onLoadStart"
        @waiting="markBuffering"
        @stalled="markBuffering"
        @canplay="markPlayable"
        @suspend="settleBuffering"
        @seeked="onSeeked"
        @error="onError"
        @click="onVideoClick"
      />
      <!-- The <audio> must follow the <video> directly so its v-else-if pairs
           with it: chained to the canvas instead, it mounted beside every
           video card too and loaded the same clip a second time. -->
      <audio
        v-else-if="src"
        ref="audioRef"
        class="hidden-audio"
        :src="src"
        :volume="effectiveVolume"
        @play="onPlay"
        @playing="onPlaying"
        @pause="onPause"
        @ended="onEnded"
        @timeupdate="onTimeUpdate"
        @loadedmetadata="onLoadedMetadata"
        @loadeddata="onLoadedData"
        @loadstart="onLoadStart"
        @waiting="markBuffering"
        @stalled="markBuffering"
        @canplay="markPlayable"
        @suspend="settleBuffering"
        @error="onError"
      />
      <StudyPixelCanvas v-if="obscureActive === 'pixelate'" :source="videoRef" />

      <div
        v-if="showCoverArt"
        class="record"
        :style="{ transform: `perspective(700px) rotateX(${recordTiltY}deg) rotateY(${recordTiltX}deg)` }"
      >
        <div class="record-disk" :class="{ spinning: isPlaying && !isBuffering }">
          <img
            ref="coverImageRef"
            :src="coverSource"
            alt=""
            class="record-label"
            @error="coverImageFailed = true"
          />
          <span class="record-hole" />
        </div>
      </div>
      <canvas
        v-if="showCoverArt"
        ref="visualizerCanvasRef"
        width="320"
        height="180"
        class="visualizer-canvas"
        aria-hidden="true"
        :style="{ transform: `translate(${visualizerParallaxX}px, ${visualizerParallaxY}px)` }"
      />

      <PartyMusicVisual v-if="musicPlayer" class="music-player" :playing="isPlaying && !isBuffering" :analyser="musicAnalyser" />

      <div v-if="errorMessage" class="veil error-veil">
        <StudyPlayerKai v-if="!guessing" mood="error" />
        <p>{{ errorMessage }}</p>
        <div class="failure-actions">
          <button type="button" class="download-btn" @click="retryLoad">Try again</button>
          <button
            v-if="failedKind === 'video' && hasAudioSource"
            type="button"
            class="download-btn"
            @click="useAudio"
          >
            Audio only
          </button>
          <button v-if="canSwitch" type="button" class="download-btn" :disabled="switchingSource" @click="switchSource">
            {{ switchingSource ? "Switching..." : "Switch source" }}
          </button>
        </div>
        <p v-if="switchError" class="download-error" role="alert">{{ switchError }}</p>
        <!-- Only the kind that actually failed is offered here. Rendering both
             is what put "Download audio" under a video failure whose audio was
             never the problem. -->
        <div v-if="writableCard && failedKind && !failedKindBlocked && !failedOffline && hasAnyDownloadableSource(card)" class="download-section">
          <div v-if="hasDefaultDownloadFolder" class="download-actions">
            <template v-if="canDownload(card, failedKind)">
              <DownloadProgress
                v-if="downloading[downloadKey(card.id, failedKind)]"
                :label="`Downloading ${failedKind}`"
                :request-key="downloadKey(card.id, failedKind)"
                :progress="downloadProgress[downloadKey(card.id, failedKind)]"
              />
              <button v-else type="button" class="download-btn" @click="retryDownload(failedKind)">
                Download {{ failedKind }}
              </button>
            </template>
            <template v-else-if="canRetryDownload(card, failedKind)">
              <DownloadProgress
                v-if="downloading[downloadKey(card.id, failedKind)]"
                :label="`Downloading ${failedKind}`"
                :request-key="downloadKey(card.id, failedKind)"
                :progress="downloadProgress[downloadKey(card.id, failedKind)]"
              />
              <button v-else type="button" class="download-btn" @click="redownload(failedKind)">
                Redownload {{ failedKind }}
              </button>
            </template>
          </div>
          <p v-else class="download-hint">
            Set a <NuxtLink to="/settings">default download folder</NuxtLink> to enable downloads.
          </p>
          <p v-if="downloadError[card.id]" class="download-error">{{ downloadError[card.id] }}</p>
        </div>
        <div v-else-if="failedOffline" class="download-section">
          <p class="clip-blocked-hint">
            Turn off <NuxtLink to="/settings?section=library">Offline mode</NuxtLink> to stream it<span v-if="writableCard">, or download this card's clips while online</span>.
          </p>
        </div>
        <div v-else-if="failedKindBlocked" class="download-section">
          <p class="clip-blocked-hint">
            Blocked by your <NuxtLink to="/settings?section=playback">Clip source setting</NuxtLink>. <template v-if="writableCard">Try
            <NuxtLink to="/settings?section=library">re-sourcing this card's clips</NuxtLink>, or widen the setting to include this host.</template>
            <template v-else>Widen the setting to include this host.</template>
          </p>
        </div>
        <slot name="error-actions" />
      </div>
      <div
        v-else-if="showVeil"
        class="veil"
        :class="quizType === 'audio' || musicPlayer ? ['audio-veil', { 'has-cover': showCoverArt || musicPlayer }] : 'paused-veil'"
        @click="togglePlay"
      >
        <StudyPlayerKai v-if="savingForAutoplay" mood="loading">
          <DownloadProgress
            :label="`Downloading ${savingForAutoplay}`"
            :request-key="downloadKey(card.id, savingForAutoplay)"
            :progress="downloadProgress[downloadKey(card.id, savingForAutoplay)]"
          />
        </StudyPlayerKai>
        <template v-else-if="showLoadingMessage">
          <StudyPlayerKai mood="loading">
            <ActivityStatus :label="loadingLabel" :request-key="loadAttempt" />
          </StudyPlayerKai>
        </template>
        <StudyPlayerKai
          v-else-if="!hideListeningLabel && (musicPlayer ? !isPlaying : !showCoverArt)"
          :mood="idleMood"
          :text="IDLE_TEXT[idleMood]"
        />
        <template v-if="savingForAutoplay || showLoadingMessage">
          <div v-if="loadIsSlow || (loadsRemotely && (canUseAudio || canSwitch))" class="failure-actions">
            <button v-if="loadIsSlow && !savingForAutoplay" type="button" class="download-btn" @click.stop="retryLoad">Try again</button>
            <button v-if="canUseAudio && (loadsRemotely || loadIsSlow)" type="button" class="download-btn" @click.stop="useAudio">Audio only</button>
            <button v-if="canSwitch" type="button" class="download-btn" :disabled="switchingSource" @click.stop="switchSource">
              {{ switchingSource ? "Switching..." : "Switch source" }}
            </button>
          </div>
          <p v-if="switchError" class="download-error" role="alert">{{ switchError }}</p>
          <p v-else-if="switchNote" class="download-hint" role="status">{{ switchNote }}</p>
        </template>
      </div>

      <!-- Keeps the caret in an answer box being typed in. -->
      <div v-if="audioQuestion && foreground" class="audio-question" role="group" aria-label="Play as audio" @mousedown.prevent>
        <span>{{ audioQuestion === "failed" ? "Couldn't save that. Try again?" : "Always play this song as audio?" }}</span>
        <button type="button" class="download-btn" :disabled="audioQuestion === 'saving'" @click.stop="alwaysPlayAsAudio">Yes, always</button>
        <button type="button" class="download-btn" :disabled="audioQuestion === 'saving'" @click.stop="audioQuestion = null">No, just for now</button>
      </div>

      <div class="mini-progress" aria-hidden="true">
        <span :style="{ width: progressPercent + '%' }" />
      </div>

      <div class="player-controls">
        <button type="button" class="play-btn" :aria-label="isPlaying ? 'Pause' : 'Play'" @click="togglePlay">
          <svg v-if="isPlaying" class="play-icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="6" y="5" width="4" height="14" rx="1.5" />
            <rect x="14" y="5" width="4" height="14" rx="1.5" />
          </svg>
          <svg v-else class="play-icon play-icon-play" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 5.5v13a1 1 0 0 0 1.5.87l10.4-6.5a1 1 0 0 0 0-1.74L9.5 4.63A1 1 0 0 0 8 5.5z" />
          </svg>
          <span v-if="hotkeyHint('playPause')" class="tooltip">Hotkey: {{ hotkeyHint("playPause") }}</span>
        </button>
        <div class="scrub" :class="{ dragging: isDragging }" @pointerdown="onScrubPointerDown">
          <span :style="{ width: progressPercent + '%' }" />
        </div>
        <span class="time">{{ formatTime(currentTime) }} / {{ formatTime(duration) }}</span>
        <div v-if="volumeAdjustable" class="volume-control">
          <svg class="volume-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path class="volume-body" d="M4 9.5h3.2L12 5.5v13l-4.8-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z" />
            <path class="volume-wave" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
          </svg>
          <input :value="effectiveVolume" @input="changeVolume" type="range" class="volume-slider" min="0" max="1" step="0.01" aria-label="Volume" />
        </div>
      </div>

      <slot name="overlay" />
      <slot v-if="immersive" name="immersive" />
    </div>
  </div>
</template>

<style scoped>
:global(.ambient-glow) {
  position: fixed;
  inset: 0;
  /* .ambient-glow is a <canvas> - a replaced element, unlike a plain div.
     A fixed/absolute replaced element with width/height auto falls back to
     its intrinsic size (this canvas's 40x22 attributes) instead of
     stretching to the inset box, so it needs an explicit size here. 100%
     (not the original 100vw/100vh) resolves against the same
     viewport-sized containing block without vw's scrollbar-inclusive
     overflow bug in Safari. */
  width: 100%;
  height: 100%;
  z-index: -1;
  filter: var(--ambient-wash-filter);
  opacity: var(--ambient-wash-opacity);
  pointer-events: none;
  animation: ambient-fade-in 0.8s ease-out;
}

@keyframes ambient-fade-in {
  from { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  :global(.ambient-glow) {
    animation: none;
  }
}

.player-card {
  position: relative;
  padding: 24px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: calc(var(--radius) + 8px);
  box-shadow: var(--shadow-soft);
}

/* No slab or border in ambient mode: the picture sits straight on the glow. */
.player-card.ghost {
  pointer-events: none;
}

.player-card.ghost .player-controls,
.player-card.ghost .theme-badge,
.player-card.ghost .expand-btn {
  display: none;
}

.player-card.ambient-glass {
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}

.player-frame.ambient-glass {
  border-color: transparent;
  box-shadow: none;
}

/* Insets past the rail rather than covering it, keeping the pre-50a intent
   that /study's persistent navigation stays reachable while expanded - it
   just reserves horizontally now that the nav is a left rail instead of a
   top bar. CardPreviewModal resets this to 0: it is a modal whose backdrop
   already covers the rail before immersive starts. */
.player-card.expanded {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: var(--rail-width);
  z-index: var(--z-immersive);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
  border-radius: 0;
  padding: 0;
}

/* 90% of the card, not 90vw: the card no longer spans the viewport now that
   it starts at the rail's right edge. */
.player-card.expanded .player-frame {
  width: min(90%, calc(100vh * 0.9 * 16 / 9));
  height: auto;
}

.expand-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--outline);
  background: var(--surface);
  color: var(--accent);
  font-size: 16px;
  box-shadow: var(--shadow-soft);
  cursor: pointer;
  z-index: 3;
}

/* Opens downward, not upward like .play-btn's tooltip - .expand-btn sits at
   the very top of .player-frame, so an upward tooltip has nowhere to go
   before hitting the frame's overflow: hidden. */
.expand-btn .tooltip {
  top: calc(100% + 8px);
  bottom: auto;
}

.expand-btn:hover .tooltip,
.expand-btn:focus-visible .tooltip {
  opacity: 1;
  visibility: visible;
}

/* Expanded-only: the base rules above stay fixed-px for the normal card
   (Preview, non-immersive /study), where the frame's size doesn't vary
   enough to need it. In expanded mode the frame can range from a small
   phone width to a wide desktop, so these scale in cqw against
   .player-frame's own rendered width instead, matching the rest of the
   immersive overlay (StudyInfoPanel's .info-card.overlay, study/index.vue's
   .answer-slot) - otherwise a fixed-size badge/button can visually overlap
   the proportionally-scaled info card beneath them on a narrow frame.
   Multipliers are calibrated against the same ~1450px reference frame those
   rules use, so today's default look is unchanged. */
.player-card.expanded .expand-btn {
  top: clamp(10px, 1.1cqw, 26px);
  right: clamp(10px, 1.1cqw, 26px);
  width: clamp(23px, 2.48cqw, 58px);
  height: clamp(23px, 2.48cqw, 58px);
  font-size: clamp(10px, 1.1cqw, 26px);
}

.player-card.expanded .expand-btn .tooltip {
  top: calc(100% + clamp(5px, 0.55cqw, 13px));
  padding: clamp(3px, 0.28cqw, 6px) clamp(6px, 0.69cqw, 16px);
  font-size: clamp(8px, 0.83cqw, 19px);
}

/* width stays unset on purpose. As a block box with an aspect ratio and an
   auto width, a binding max-height is transferred back into the width, so
   the frame shrinks whole and stays 16:9. Declaring width: 100% would pin
   the width while the height clamps, stretching the box past 16:9 and
   pillarboxing the video. Auto width still fills the pane whenever height
   is not the binding constraint, and margin-inline centres it when it is. */
.player-frame {
  position: relative;
  aspect-ratio: 16 / 9;
  max-height: 100%;
  margin-inline: auto;
  border: 1px solid var(--outline);
  border-radius: var(--radius);
  overflow: hidden;
  /* Lets immersive-overlay content (info card, language toggles, Pass/Fail
     buttons) size itself in cqw against this frame's actual rendered width
     rather than the raw viewport - the frame's width already accounts for
     both the 90vw cap and the height-derived cap (see .player-card.expanded
     .player-frame above), so cqw tracks whichever constraint is active. */
  container-type: inline-size;
  background:
    radial-gradient(120% 120% at 30% 20%, var(--accent-glow), transparent 55%),
    radial-gradient(120% 120% at 80% 80%, var(--accent-secondary-glow), transparent 55%),
    var(--surface-sunken);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* The ambient glow canvas lives behind the whole page (Teleport to body,
   z-index: -1), but this frame's own opaque gradient - solid --surface-sunken as its
   last background layer - normally blocks it from showing through anywhere
   inside the player itself (letterboxing around a non-16:9 video, or the
   space around the record in audio mode). Dropping it while ambient mode
   is on lets that glow fill the frame too instead of stopping at its edges;
   .player-card's own translucent glass background (feature 24) already
   does the same for the space around the frame. Non-ambient mode is
   unaffected - the gradient stays exactly as it's always been. */
.player-frame.ambient-glass {
  background: transparent;
}

.media-el {
  width: 100%;
  height: 100%;
  object-fit: contain;
  cursor: pointer;
}

/* Scaled past the frame so the blur's soft, see-through edges are clipped off. */
.media-el.obscure-blur {
  filter: blur(28px);
  transform: scale(1.15);
}

/* Keeps decoding for StudyPixelCanvas, which draws over it. */
.media-el.obscure-under-canvas {
  opacity: 0;
}

.hidden-audio {
  display: none;
}

.record {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.2s ease-out;
}

.record-disk {
  position: relative;
  width: 45%;
  aspect-ratio: 1 / 1;
  border-radius: 50%;
  background:
    repeating-radial-gradient(circle, var(--record-groove) 0, var(--record-groove) 1px, transparent 1px, transparent 6px),
    var(--bg);
  box-shadow: var(--record-shadow);
  animation: record-spin 3.6s linear infinite;
  animation-play-state: paused;
}

.record-disk.spinning {
  animation-play-state: running;
}

.record-label {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 64%;
  height: 64%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  object-fit: cover;
}

.record-hole {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 8%;
  height: 8%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: var(--surface-sunken);
  box-shadow: 0 0 0 2px var(--record-hole-ring);
}

@keyframes record-spin {
  to {
    transform: rotate(360deg);
  }
}

/* Sits above .record in paint order (later in the template) but never
   intercepts clicks meant for the veil beneath it. The blur here is doing
   real work, not just softening edges: drawVisualizerFrame() stamps the
   actual cover image into the loop (see its "source-in" comment), and a
   heavy blur is what turns that into an unrecognizable wash of the cover's
   color instead of a thin window showing real image detail. cqw-relative
   like the rest of .player-frame's proportional overrides. */
.visualizer-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  filter: blur(clamp(8px, 1.4cqw, 26px));
  transition: transform 0.2s ease-out;
}

/* Clicks go to the picture underneath, which plays and pauses. */
.music-player {
  pointer-events: none;
}

.theme-badge {
  position: absolute;
  top: 14px;
  left: 14px;
  padding: 4px 14px;
  border-radius: var(--radius-pill);
  background: var(--surface);
  border: 1px solid var(--outline);
  font-family: var(--font-display);
  font-size: 12px;
  letter-spacing: 1px;
  color: var(--accent);
  box-shadow: var(--shadow-soft);
  z-index: 2;
}

/* Expanded-only proportional override - see the comment on
   .player-card.expanded .expand-btn above for why. */
.player-card.expanded .theme-badge {
  top: clamp(10px, 1.1cqw, 26px);
  left: clamp(10px, 1.1cqw, 26px);
  padding: clamp(4px, 0.41cqw, 10px) clamp(9px, 0.97cqw, 23px);
  font-size: clamp(8px, 0.9cqw, 21px);
}

.veil {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  /* Kai sinks a fifth of her height into the bar, so a small Preview frame
     does not bury her. The bar's top edge sits 72px up (12px offset, 6px
     padding, the 44px play button, 6px padding, 4px of border). */
  --kai-height: clamp(52px, 12cqw, 160px);
  --kai-sink: calc(var(--kai-height) / 5);
  --bar-top: 72px;
  --kai-bottom: calc(var(--bar-top) - var(--kai-sink));
}

.player-card.expanded .veil {
  --bar-top: calc(clamp(8px, 0.83cqw, 19px) + 2 * clamp(4px, 0.41cqw, 10px) + clamp(31px, 3.31cqw, 77px) + 4px);
}

.paused-veil {
  backdrop-filter: blur(18px);
  background: var(--veil-paused);
  cursor: pointer;
}

.audio-veil {
  /* Solid, not a theme surface token: those are translucent now, and Hide
     Video must fully block the clip underneath. */
  background:
    radial-gradient(120% 120% at 30% 20%, var(--accent-glow), transparent 55%),
    radial-gradient(120% 120% at 80% 80%, var(--accent-secondary-glow), transparent 55%),
    var(--surface-veil);
  cursor: pointer;
}

/* The record sits behind this veil (see the template's DOM order), and the
   veil's own gradient background is fully opaque (its last background
   layer is a solid color) - without this override the record would be
   completely hidden behind it, not just lacking contrast. Transparent
   here reveals .player-frame's own background gradient instead - the same
   look today's cover-less audio veil already uses, just with the record
   and text floating on top of it. */
.audio-veil.has-cover {
  background: transparent;
}

.error-veil {
  background: var(--veil-error);
}

.error-veil p {
  color: var(--fail);
  padding: 0 24px;
  text-align: center;
}

.download-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.download-actions,
.failure-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.audio-question {
  position: absolute;
  top: 12px;
  left: 50%;
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: max-content;
  max-width: calc(100% - 24px);
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
  transform: translateX(-50%);
}

@media (max-width: 820px) {
  .audio-question {
    gap: 6px;
    padding: 6px 10px;
    font-size: 12px;
  }

  .audio-question .download-btn {
    font-size: 12px;
  }
}

.download-btn {
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent-secondary);
  background: transparent;
  color: var(--accent-secondary);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.download-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}

.download-hint a {
  color: var(--accent);
}

.clip-blocked-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}

.clip-blocked-hint a {
  color: var(--accent);
}

.download-error {
  margin: 0;
  color: var(--fail);
  font-size: 13px;
  text-align: center;
}

.veil p {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
  letter-spacing: 0.3px;
}

/* A floating outlined pill, like the sheet's player icon row, rather than a
   gradient scrim across the whole bottom edge. */
.player-controls {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 6px 16px 6px 6px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--control-surface);
  box-shadow: var(--shadow-soft);
}

.player-card.ambient-glass .player-controls {
  background: var(--glass-surface);
  border-color: var(--glass-border);
  backdrop-filter: var(--glass-blur);
  box-shadow: none;
}

/* Expanded-only proportional override - same rationale as the badge/expand
   button above (see that comment): .player-controls stays fixed-px height
   at every frame size, but study/index.vue's .answer-slot (Pass/Fail bar)
   sits above it at a proportional bottom offset, so a fixed controls bar
   can grow taller than that offset's shrinking clearance on a small frame
   and visually overlap it. Scales the whole bar (and its children below)
   in lockstep with the rest of the immersive overlay instead. */
.player-card.expanded .player-controls {
  left: clamp(8px, 0.83cqw, 19px);
  right: clamp(8px, 0.83cqw, 19px);
  bottom: clamp(8px, 0.83cqw, 19px);
  gap: clamp(9px, 0.97cqw, 22px);
  padding: clamp(4px, 0.41cqw, 10px) clamp(10px, 1.1cqw, 26px) clamp(4px, 0.41cqw, 10px) clamp(4px, 0.41cqw, 10px);
}

.player-controls {
  transition: opacity 0.15s ease;
}

/* The thin line that stands in for the controls while a clip plays: how far
   through it is, nothing to click. */
.mini-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 4;
  height: 3px;
  background: rgba(0, 0, 0, 0.4);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.15s ease;
}

.mini-progress > span {
  display: block;
  height: 100%;
  background: var(--accent-fill, var(--accent));
}

.player-card.expanded .mini-progress {
  height: clamp(3px, 0.3cqw, 6px);
}

/* While a clip plays the controls rest and a thin progress line stands in.
   With a pointer they stay up while it is over the frame, while keyboard focus
   is inside, and while the volume slider is held (a scrub drag already lifts
   .controls-rest). A touch screen has no hover, so a tap on the frame wakes
   them for a few seconds instead (.controls-awake). */
@media (hover: hover) {
  .player-frame.controls-rest:not(:hover, :has(:focus-visible), :has(.volume-slider:active)) .player-controls {
    opacity: 0;
    pointer-events: none;
  }

  .player-frame.controls-rest:not(:hover, :has(:focus-visible), :has(.volume-slider:active)) .mini-progress {
    opacity: 1;
  }
}

@media (hover: none) {
  .player-frame.controls-rest:not(.controls-awake, :has(:focus-visible)) .player-controls {
    opacity: 0;
    pointer-events: none;
  }

  .player-frame.controls-rest:not(.controls-awake, :has(:focus-visible)) .mini-progress {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .player-controls,
  .mini-progress {
    transition: none;
  }
}

.play-btn {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: none;
  background: var(--accent-fill, var(--accent));
  color: var(--accent-ink);
  font-size: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex: none;
}

.play-icon {
  width: 50%;
  height: 50%;
  fill: currentColor;
}

/* the triangle's visual centre sits left of its box centre */
.play-icon-play {
  margin-left: 6%;
}

.play-btn:hover {
  background: var(--accent-fill-strong, var(--accent-strong));
}

.play-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.player-card.expanded .play-btn {
  width: clamp(31px, 3.31cqw, 77px);
  height: clamp(31px, 3.31cqw, 77px);
  font-size: clamp(11px, 1.24cqw, 29px);
}

.player-card.expanded .play-btn .tooltip {
  bottom: calc(100% + clamp(5px, 0.55cqw, 13px));
  padding: clamp(3px, 0.28cqw, 6px) clamp(6px, 0.69cqw, 16px);
  font-size: clamp(8px, 0.83cqw, 19px);
}

.tooltip {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.15s ease;
  z-index: 5;
}

.play-btn:hover .tooltip,
.play-btn:focus-visible .tooltip {
  opacity: 1;
  visibility: visible;
}

/* The fill rounds its own ends, so the track needs no overflow clip, which
   leaves room for a taller invisible hit area: a 6px bar is a hard target for
   a finger. touch-action: none keeps a sideways drag on the bar from
   scrolling the page. */
.scrub {
  position: relative;
  flex: 1;
  height: 6px;
  border-radius: var(--radius-pill);
  background: rgba(var(--lift-rgb), 0.14);
  cursor: pointer;
  touch-action: none;
  transition: height 0.15s ease;
}

.scrub::before {
  content: "";
  position: absolute;
  inset: -12px 0;
}

.scrub:hover,
.scrub.dragging {
  height: 10px;
}

.player-card.expanded .scrub {
  height: clamp(5px, 0.48cqw, 11px);
}

.player-card.expanded .scrub:hover,
.player-card.expanded .scrub.dragging {
  height: clamp(8px, 0.83cqw, 19px);
}

.scrub > span {
  display: block;
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--accent-fill, var(--accent));
}

.time {
  font-size: 13px;
  color: var(--text);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  min-width: 76px;
  text-align: right;
}

.player-card.expanded .time {
  font-size: clamp(9px, 0.97cqw, 22px);
  min-width: clamp(49px, 5.24cqw, 122px);
}

.volume-control {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.volume-icon {
  width: 20px;
  height: 20px;
}

.volume-body {
  fill: var(--accent);
}

.volume-wave {
  fill: none;
  stroke: var(--accent);
  stroke-width: 2;
  stroke-linecap: round;
}

.player-card.expanded .volume-icon {
  width: clamp(14px, 1.38cqw, 32px);
  height: clamp(14px, 1.38cqw, 32px);
}

.volume-slider {
  width: 90px;
  accent-color: var(--accent);
  cursor: pointer;
}

.player-card.expanded .volume-slider {
  width: clamp(58px, 6.21cqw, 144px);
}
.player-card[hidden] {
  display: none;
}

/* Phones: a tighter control pill and a short volume slider, so the seek bar
   keeps most of the width. Last in the file so it wins over the rules above
   at equal specificity. */
@media (max-width: 640px) {
  .player-controls {
    left: 8px;
    right: 8px;
    bottom: 8px;
    gap: 10px;
    padding: 4px 14px 4px 4px;
  }

  .play-btn {
    width: 40px;
    height: 40px;
  }

  .time {
    min-width: 0;
    font-size: 12px;
  }

  .volume-control {
    gap: 6px;
  }

  .volume-slider {
    width: 56px;
  }

  /* A failed clip has nothing to play, and on a phone's short frame its
     message and actions need all of it, so the bar steps aside and Kai
     sits on the frame's edge instead of on the bar. A clip slow to start
     gets the same while it offers Try again: the tap that woke the bar
     would otherwise land on the bar instead of the button under it. */
  .player-frame:has(.error-veil, .failure-actions) .player-controls,
  .player-frame:has(.error-veil, .failure-actions) .mini-progress {
    display: none;
  }

  .error-veil,
  .veil:has(.failure-actions) {
    justify-content: safe center;
    gap: 8px;
    padding: 12px;
    overflow-y: auto;
  }

  .error-veil {
    --bar-top: calc(var(--kai-sink) + 8px);
  }

  .error-veil > p {
    padding: 0 8px;
    font-size: 14px;
  }
}
</style>
