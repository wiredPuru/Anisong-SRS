import { homedir } from "node:os";
import { join } from "node:path";
import { mapLand, type LootGround } from "../shared/lootTerrain.ts";
import { type CookieJar, createCookieJar } from "./cookieJar.ts";
import { type BotBox, type BotMemory, type BotSettings, type BotTask, type BotTrip, type BotTruth, type BotView, botAnswer, botPick, botTurn, botWalk } from "./labBot.ts";
import { copyLabData, randomCardIds } from "./labData.ts";
import { DOOR_HOME, type Door } from "./partyDoors.ts";
import { pickPartyDataDir } from "./partyDataDir.ts";
import { serveDoor } from "./serveDoor.ts";
import { applyServerEnv, openBrowser, realDir, startBuiltServer, waitForServer } from "./serverEnv.ts";
import { resolveUserDataDir } from "./userDataDir.ts";

// A test party on one screen: the display, the host panel and any number of
// phones or bots, all on this computer and on a copy of the library.
const LOCAL = "127.0.0.1";
const labPort = Number(process.env.GAQ_PARTY_LAB_PORT || 4200);
const [displayPort, hostPort, appPort, firstPhonePort] = [labPort + 1, labPort + 2, labPort + 3, labPort + 10];
const appOrigin = `http://${LOCAL}:${appPort}`;
const MAX_PLAYERS = 20;
const GAME_SONGS = 15;
const BOT_TICK_MS = 500;
const BOT_STEP_MS = 150;

const sourceDir = process.env.GAQ_SRS_DATA_DIR || pickPartyDataDir(resolveUserDataDir(process.platform, process.env, homedir()), join(realDir, "..", ".data"));
const labDir = copyLabData(sourceDir);
process.env.GAQ_SRS_DATA_DIR = labDir;
applyServerEnv();
Object.assign(process.env, {
  GAQ_PARTY: "1",
  GAQ_PARTY_DISPLAY_URL: `http://${LOCAL}:${displayPort}${DOOR_HOME.display}`,
  GAQ_PARTY_CONTROL_URLS: `http://${LOCAL}:${hostPort}${DOOR_HOME.control}`,
  GAQ_PARTY_PLAYER_URLS: `http://${LOCAL}:${firstPhonePort}`,
  PORT: String(appPort),
  NITRO_PORT: String(appPort),
  NITRO_HOST: LOCAL,
  HOST: LOCAL,
});

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => process.exit(0));

await startBuiltServer();
if (!(await waitForServer(`${appOrigin}/`))) {
  console.error(`The lab's party server did not start on ${appOrigin} in time.`);
  process.exit(1);
}

class LabError extends Error {}

async function callApp<T>(door: Door, jar: CookieJar, path: string, body?: unknown, clientIp = LOCAL): Promise<T> {
  const headers = new Headers({ "x-gaq-party-door": door, "x-gaq-party-client-ip": clientIp, "content-type": "application/json" });
  jar.applyTo(headers);
  const response = jar.takeFrom(await fetch(`${appOrigin}/api/party/${path}`, { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) }));
  const reply = (await response.json().catch(() => null)) as (T & { statusMessage?: string }) | null;
  if (!response.ok) throw new LabError(reply?.statusMessage ?? `${path} answered ${response.status}`);
  return reply as T;
}

// Signs the lab's host panel in. Only the copy's password changes.
const hostJar = createCookieJar();
await callApp("control", hostJar, "password", { password: crypto.randomUUID() });
const host = <T>(path: string, body?: unknown) => callApp<T>("control", hostJar, `host/${path}`, body);

interface HostView {
  phase: string;
  index: number;
  queue: { answer: { animeTitleEnglish: string; animeTitleRomaji: string; themeSlot: string; songTitle: string; artistName: string } }[];
  choices: { correct: number } | null;
}

async function readTruth(): Promise<BotTruth | null> {
  const state = await host<HostView>("state");
  const answer = state.queue[state.index]?.answer;
  if (!answer) return null;
  return {
    anime: answer.animeTitleEnglish || answer.animeTitleRomaji,
    slot: answer.themeSlot,
    song: answer.songTitle,
    artist: answer.artistName,
    choice: state.choices?.correct ?? null,
  };
}

interface Dummy {
  seat: number;
  name: string;
  port: number;
  bot: boolean;
  jar: CookieJar;
  door: ReturnType<typeof serveDoor>;
  playerId: number | null;
  memory: BotMemory | null;
  /** Set while the looting box is open: where the bot is, and where it is heading. */
  walk: { box: BotBox | null; trip: BotTrip | null } | null;
}

const settings: BotSettings = { accuracy: 60, delay: 4, skips: false };
const dummies: Dummy[] = [];

// Its own address each, so a ban in the lab removes one phone and not all of them.
const seatIp = (seat: number) => `10.0.0.${seat + 1}`;
const callPhone = <T>(dummy: Dummy, path: string, body?: unknown) => callApp<T>("player", dummy.jar, `player/${path}`, body, seatIp(dummy.seat));

async function joinGame(dummy: Dummy) {
  dummy.jar.clear();
  const { player } = await callPhone<{ player: { id: number } }>(dummy, "join", { name: dummy.name });
  dummy.playerId = player.id;
  dummy.memory = null;
}

async function addDummy(bot: boolean) {
  const seat = Array.from({ length: MAX_PLAYERS }, (_, n) => n).find((n) => !dummies.some((dummy) => dummy.seat === n));
  if (seat === undefined) throw new LabError(`A game holds ${MAX_PLAYERS} players.`);
  const jar = createCookieJar();
  const port = firstPhonePort + seat;
  const door = serveDoor({ door: "player", hostname: LOCAL, port, internalOrigin: appOrigin, jar, clientIp: seatIp(seat) });
  const dummy: Dummy = { seat, name: `${bot ? "Bot" : "Phone"} ${seat + 1}`, port, bot, jar, door, playerId: null, memory: null, walk: null };
  try {
    await joinGame(dummy);
  } catch (err) {
    void door.stop(true);
    throw err;
  }
  dummies.push(dummy);
}

async function removeDummy(dummy: Dummy) {
  dummies.splice(dummies.indexOf(dummy), 1);
  void dummy.door.stop(true);
  // The host may have removed them already.
  if (dummy.playerId !== null) await host("kick", { id: dummy.playerId }).catch(() => {});
}

async function perform(dummy: Dummy, view: BotView, task: BotTask, isRight: () => boolean) {
  if (task === "buzz") return callPhone(dummy, "buzz", {});
  if (task === "skip") return callPhone(dummy, "skip", { song: view.song!.number, on: true });
  const truth = await readTruth();
  if (!truth) return;
  if (task === "answer" && view.typing) {
    return callPhone(dummy, "answer", { song: view.song!.number, answer: botAnswer(view.typing.fields, truth, isRight), ready: true });
  }
  if (task === "choice" && view.choices && truth.choice !== null) return callPhone(dummy, "choice", { pick: botPick(view.choices, truth.choice, isRight()) });
}

async function playBot(dummy: Dummy) {
  const view = await callPhone<BotView>(dummy, "state");
  const { memory, act } = botTurn(view, dummy.memory, settings, Date.now());
  dummy.memory = memory;
  dummy.walk = view.loot ? (dummy.walk ?? { box: null, trip: null }) : null;
  if (act) await perform(dummy, view, act, () => Math.random() * 100 < settings.accuracy);
}

async function runBots() {
  // A removed bot is refused until it rejoins, which its card on the page shows.
  await Promise.allSettled(dummies.filter((dummy) => dummy.bot).map(playBot));
  setTimeout(() => void runBots(), BOT_TICK_MS);
}

let ground: LootGround | null = null;
/** Worked out once for all bots, which share one map. */
function groundOf({ terrain }: BotBox): LootGround {
  if (ground?.terrain.id !== terrain.id) ground = mapLand(terrain);
  return ground;
}

async function walkBot(dummy: Dummy, seconds: number) {
  const { walk } = dummy;
  if (!walk) return;
  if (walk.box && ground && walk.box.terrain.id !== ground.terrain.id) walk.trip = null;
  const step = walk.box && botWalk(walk.box, groundOf(walk.box), walk.trip, seconds);
  walk.trip = step?.trip ?? null;
  walk.box = (await callPhone<{ box: BotBox | null }>(dummy, "loot", step ? { ...step.to, take: step.take } : {})).box;
}

let steppedAt = Date.now();
async function walkBots() {
  const now = Date.now();
  const seconds = (now - steppedAt) / 1000;
  steppedAt = now;
  await Promise.allSettled(dummies.filter((dummy) => dummy.bot).map((dummy) => walkBot(dummy, seconds)));
  setTimeout(() => void walkBots(), BOT_STEP_MS);
}

type Act = "race" | "buzz" | "right" | "wrong" | "skip";
const isAct = (value: unknown): value is Act => ["race", "buzz", "right", "wrong", "skip"].includes(value as string);

/** One press for everyone, phones and bots alike. */
async function actAll(act: Act) {
  if (!dummies.length) throw new LabError("Add some phones or bots first.");
  if (act === "race") return void (await Promise.allSettled(dummies.map((dummy) => callPhone(dummy, "buzz", {}))));
  if (act === "buzz") return void (await callPhone(dummies[Math.floor(Math.random() * dummies.length)]!, "buzz", {}));
  let asked = 0;
  await Promise.allSettled(dummies.map(async (dummy) => {
    const view = await callPhone<BotView>(dummy, "state");
    const task = act === "skip" ? (view.skipVote ? "skip" : null) : view.phase !== "guessing" ? null : view.choices ? "choice" : view.typing ? "answer" : null;
    if (!task) return;
    asked += 1;
    await perform(dummy, view, task, () => act === "right");
  }));
  if (!asked) throw new LabError(act === "skip" ? "Turn on Vote to skip and start a song first." : "Turn on AMQ mode or a multiple choice question first.");
}

const seated = (seat: unknown) => {
  const dummy = dummies.find((entry) => entry.seat === seat);
  if (!dummy) throw new LabError("That player is gone.");
  return dummy;
};
const within = (value: unknown, low: number, high: number, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback);

const actions: Record<string, (body: Record<string, unknown>) => Promise<unknown> | unknown> = {
  async add({ count, bot }) {
    for (let n = within(count, 1, MAX_PLAYERS, 1); n > 0; n -= 1) await addDummy(bot === true);
  },
  remove: ({ seat }) => removeDummy(seated(seat)),
  clear: () => Promise.all([...dummies].map(removeDummy)),
  rejoin: ({ seat }) => joinGame(seated(seat)),
  bot({ seat, on }) {
    const dummy = seated(seat);
    dummy.bot = on === true;
    dummy.memory = null;
  },
  settings({ accuracy, delay, skips }) {
    settings.accuracy = within(accuracy, 0, 100, settings.accuracy);
    settings.delay = within(delay, 0, 30, settings.delay);
    if (typeof skips === "boolean") settings.skips = skips;
  },
  act({ act }) {
    if (isAct(act)) return actAll(act);
  },
  async loot() {
    const { loot } = await host<{ loot: unknown }>("state");
    await host("loot", { op: loot ? "end" : "open" });
  },
  async lootStart() {
    await host("loot", { op: "start" });
  },
  async game() {
    const cardIds = randomCardIds(labDir, GAME_SONGS);
    if (!cardIds.length) throw new LabError("The library has no cards to play.");
    await host("command", { type: "load", cardIds });
    await host("command", { type: "play" });
  },
};

async function labState() {
  const { scoreboard } = await host<{ scoreboard: { players: { id: number; score: number; connected: boolean }[] } }>("state");
  // A removed phone may have joined again from its own screen, as a new player.
  await Promise.all(dummies.filter(({ playerId }) => !scoreboard.players.some(({ id }) => id === playerId)).map(async (dummy) => {
    dummy.playerId = (await callPhone<{ player: { id: number } }>(dummy, "me").catch(() => null))?.player.id ?? null;
  }));
  return {
    settings,
    players: dummies.map(({ seat, name, port, bot, playerId }) => {
      const player = scoreboard.players.find(({ id }) => id === playerId);
      return { seat, name, port, bot, inGame: Boolean(player), score: player?.score ?? 0, connected: player?.connected ?? false };
    }).sort((a, b) => a.seat - b.seat),
  };
}

const page = Bun.file(join(realDir, "lab.html"));
const layoutScript = new Bun.Transpiler({ loader: "ts" }).transformSync(await Bun.file(join(realDir, "labLayout.ts")).text());
serveDoor({ door: "display", hostname: LOCAL, port: displayPort, internalOrigin: appOrigin });
serveDoor({ door: "control", hostname: LOCAL, port: hostPort, internalOrigin: appOrigin, jar: hostJar });
Bun.serve({
  hostname: LOCAL,
  port: labPort,
  development: false,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/") return new Response(page, { headers: { "cache-control": "no-store" } });
    if (pathname === "/layout.js") return new Response(layoutScript, { headers: { "content-type": "text/javascript", "cache-control": "no-store" } });
    try {
      if (pathname === "/lab/state") return Response.json(await labState());
      const action = request.method === "POST" && pathname.startsWith("/lab/") ? actions[pathname.slice(5)] : undefined;
      if (!action) return new Response("Not Found", { status: 404 });
      await action((await request.json().catch(() => ({}))) as Record<string, unknown>);
      return Response.json(await labState());
    } catch (err) {
      if (!(err instanceof LabError)) console.error(err);
      return Response.json({ error: err instanceof LabError ? err.message : "The lab could not do that." }, { status: 400 });
    }
  },
});
void runBots();
void walkBots();

const labUrl = `http://${LOCAL}:${labPort}`;
console.log("GAQ Party lab is running.");
console.log(`  Open:             ${labUrl}`);
console.log(`  Copied data from: ${sourceDir}`);
if (process.env.GAQ_SRS_SKIP_BROWSER !== "1") openBrowser(labUrl);
