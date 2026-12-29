#!/usr/bin/env node
// Heavy commands (a build, a type check, a full test run), one at a time on this machine, each watched while it runs.
//   coffee-job run <name> [--minutes N] [--small] -- <command…>   waits its turn, keeps a log, stops it when it is
//                                                        stuck, over time, sure to be (its log says how long it still
//                                                        needs), or the machine is out of memory or disk.
//                                                        --small (10 minutes, 3 GB at most): beside the big one, when
//                                                        there is memory for it
//   coffee-job check                                     is the watchdog working, is what runs now watched, what failed
//   coffee-job watch                                     watches the running job again when its own watchdog has died
// No daemon: the runner is the watchdog, so nothing runs heavy without one. Plain Node, for any agent or person.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, closeSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, statfsSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "../checks/git.mjs";
import { latest, update } from "./coffee-update.mjs";

export const DIR = process.env.COFFEE_JOBS_DIR || path.join(os.homedir(), ".cache", "coffee-shop-cto", "jobs");
const TICK_MS = Number(process.env.COFFEE_JOB_TICK_MS) || 10_000;
/** The note of the job on now: one big, one small. */
const noteOf = (small) => path.join(DIR, small ? "small.json" : "current.json");
const HISTORY = path.join(DIR, "history.jsonl");
const RUNS = path.join(DIR, "runs.json");
/** Jobs between two looks for a newer Coffee Shop CTO. */
const LOOK_EVERY = 10;
const KEEP = 100;
const MIN = 60_000;
const GRACE_MS = 30_000;
/** A small job makes way before the big one beside it is stopped for the same lack of memory. */
const SMALL_GRACE_MS = 5000;
/** A hook has 5 seconds, and may go through the door twice. */
export const HOOK_WAIT_MS = 1000;
const LONGEST_WAIT_MS = 6 * 60 * MIN;
/** A small job: this much memory and time at most. */
const SMALL_GB = 3;
const SMALL_MINUTES = 10;
/** This long on course to miss its time by a quarter, and a job is stopped: first guesses are wild, and hours spent on a run that can't finish are lost. */
const LATE_MS = 90 * TICK_MS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (words) => console.log(`coffee-job: ${words}`);

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const readJson = (file) => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };

/**
 * The process a note names, still the same one: ids are given out again, and after a crash or a restart the note's may be
 * a stranger's. One that started after the note was last written is.
 */
function same(pid, beat) {
  if (!pid || !alive(pid)) return false;
  const started = Date.parse(spawnSync("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", timeout: 5000, env: { ...process.env, LC_ALL: "C" } }).stdout);
  return !(started > beat);
}
/** The big job on now (or the small one), or null. `watched`: its watchdog looked at it lately. */
function current(small = false) {
  const job = readJson(noteOf(small));
  if (!job) return null;
  const runner = same(job.runner, job.beat);
  if (!runner && !same(job.pid, job.beat)) return null;
  return { ...job, watched: runner && Date.now() - job.beat < Math.max(TICK_MS * 6, MIN) };
}
/** What runs now: the big job, the small one, both or none. */
export const running = () => [current(), current(true)].filter(Boolean);
export const history = () => { try { return readFileSync(HISTORY, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
export const within = (cwd, folder) => cwd === folder || !!cwd?.startsWith(folder + path.sep);
/** What failed in this folder, or in one under it, and nobody has been told about yet. */
export const unseen = (cwd) => history().filter((j) => j.why && !j.seen && within(j.cwd, cwd));
export const markSeen = (cwd) => behindDoor(() => writeFileSync(HISTORY, history().map((j) => JSON.stringify(within(j.cwd, cwd) ? { ...j, seen: true } : j)).join("\n") + "\n"), HOOK_WAIT_MS);

const UNIT_MS = { d: 24 * 60 * MIN, h: 60 * MIN, m: MIN, s: 1000 };
/**
 * How long the job itself says it still needs, from the last line of its log ("remaining: ~7h 13m", "ETA: 40s"); null when
 * that line doesn't say. cto: days, hours, minutes and seconds in letters only; add 0:10:00 when a tool we run writes it.
 */
export function timeLeft(log) {
  const last = log.trimEnd().split(/[\r\n]/).at(-1);
  const words = last.match(/\b(?:remaining|eta):?\s*[~<]?\s*((?:\d+\s*[dhms](?![a-z])\s*)+)/i)?.[1];
  return words ? [...words.matchAll(/(\d+)\s*([dhms])/gi)].reduce((sum, [, n, unit]) => sum + n * UNIT_MS[unit.toLowerCase()], 0) : null;
}

/**
 * Since when a job has been on course to miss its time by over a quarter, and when it last said so; null when it isn't.
 * Another line coming last is no news for a minute; after that the slow step is over.
 */
export function late(before, { ranMs, restMs, leftMs }) {
  if (leftMs === null) return before && ranMs - before.seen <= 6 * TICK_MS ? before : null;
  return leftMs > 1.25 * restMs ? { from: before?.from ?? ranMs, seen: ranMs } : null;
}

/** Why a job must stop now, or null. Low memory has to last three looks: a build's peak is not a fault. A small job beside a big one makes way at the first. */
export function verdict({ ranMs, ceilingMs, silentMs, cpu, lowLooks, diskGb, small = false, beside = false, gb = 0, leftMs = null, lateMs = 0 }) {
  if (ranMs >= ceilingMs) return `over its ${Math.round(ceilingMs / MIN)} minutes`;
  if (lateMs >= LATE_MS) return `too slow: ${Math.round(leftMs / MIN)} minutes to go and ${Math.round((ceilingMs - ranMs) / MIN)} left of its ${Math.round(ceilingMs / MIN)}. Make it smaller, or give it more time`;
  if (small && beside && lowLooks >= 1) return "memory ran low, and a small job goes first";
  if (small && gb > SMALL_GB) return `over ${SMALL_GB} GB of memory, so not a small job: run it without --small`;
  if (lowLooks >= 3) return "the machine ran out of memory";
  if (diskGb < 3) return "under 3 GB of disk left";
  if (silentMs >= 5 * MIN && cpu < 2) return "stuck: 5 minutes with no output and no work";
  if (silentMs >= 15 * MIN) return "stuck: 15 minutes with no output";
  return null;
}

/** How much memory is free, in percent; null where it can't be read. macOS counts what it can reclaim, as the system does. */
export function freeMemory() {
  // The tests say how much there is.
  if (process.env.COFFEE_JOB_FREE) return Number(process.env.COFFEE_JOB_FREE);
  if (process.platform === "darwin") {
    const said = spawnSync("memory_pressure", ["-Q"], { encoding: "utf8", timeout: 5000 }).stdout?.match(/(\d+)%/);
    return said ? Number(said[1]) : null;
  }
  try {
    const kb = (key) => Number(readFileSync("/proc/meminfo", "utf8").match(new RegExp(`${key}:\\s+(\\d+)`))[1]);
    return Math.round((100 * kb("MemAvailable")) / kb("MemTotal"));
  } catch {
    return null;
  }
}

/** Room for a small job beside a big one: what it may take, and 15% of the machine left. */
export const fits = (freePercent, totalGb) => freePercent !== null && (freePercent / 100) * totalGb - SMALL_GB >= 0.15 * totalGb;

/** A process and everything it started, with the CPU and memory they use together. */
function family(pid) {
  const rows = (spawnSync("ps", ["axo", "pid=,ppid=,pcpu=,rss="], { encoding: "utf8", timeout: 5000 }).stdout ?? "").trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
  const pids = new Set([pid]);
  for (let before = 0; before !== pids.size;) {
    before = pids.size;
    for (const [child, parent] of rows) if (pids.has(parent)) pids.add(child);
  }
  const ours = rows.filter(([p]) => pids.has(p));
  return { pids: [...pids], cpu: ours.reduce((sum, [, , cpu]) => sum + cpu, 0), gb: ours.reduce((sum, [, , , kb]) => sum + kb, 0) / 2 ** 20 };
}
const signal = (pids, name) => { for (const p of pids) try { process.kill(p, name); } catch { /* gone already */ } };
/** Asks nicely, then not, only what the job itself started. */
async function stop(pid, graceMs = GRACE_MS) {
  const { pids } = family(pid);
  signal(pids, "SIGINT");
  for (let waited = 0; waited < graceMs && pids.some(alive); waited += 200) await sleep(200);
  signal(pids, "SIGKILL");
}

/** Swapped in whole: half a note read by a waiting job would look like no job. */
const save = (job) => {
  const note = noteOf(job.small);
  writeFileSync(`${note}.${process.pid}`, JSON.stringify({ ...job, runner: process.pid, beat: Date.now() }));
  renameSync(`${note}.${process.pid}`, note);
};
/** The end of a log, however big it is. */
function lastWords(log) {
  try {
    const file = openSync(log, "r");
    try {
      const end = Buffer.alloc(2000);
      return end.toString("utf8", 0, readSync(file, end, 0, end.length, Math.max(0, fstatSync(file).size - end.length)));
    } finally {
      closeSync(file);
    }
  } catch {
    return "";
  }
}
/** Looks every tick until the job ends; the reason it was stopped, or null when it ended by itself. */
async function guard(job) {
  let tooSlow = null, lowLooks = 0, looked = Date.now(), slept = 0, woke = 0;
  while (alive(job.pid)) {
    // Looks this far apart: the machine slept (a closed lid), and the job with it. That time is nobody's.
    const now = Date.now();
    if (now - looked > TICK_MS * 6) (slept += now - looked), (woke = now);
    looked = now;
    save(job);
    const free = freeMemory();
    lowLooks = free !== null && free < 10 ? lowLooks + 1 : 0;
    const disk = statfsSync(DIR);
    // From this look's own time: asleep halfway through a look is counted at the next.
    const ranMs = now - job.startedAt - slept, ceilingMs = job.minutes * MIN,
      // cto: a job's own clock counts the sleep, so after one its estimate is not used; the time limit still holds.
      leftMs = slept ? null : timeLeft(lastWords(job.log));
    tooSlow = late(tooSlow, { ranMs, restMs: ceilingMs - ranMs, leftMs });
    const why = verdict({
      ranMs, ceilingMs, leftMs, lateMs: tooSlow && leftMs !== null ? ranMs - tooSlow.from : 0, silentMs: now - Math.max(woke, statSync(job.log, { throwIfNoEntry: false })?.mtimeMs ?? now),
      ...family(job.pid), small: job.small, beside: !!job.small && !!current(), lowLooks, diskGb: (disk.bavail * disk.bsize) / 1e9,
    });
    if (why) {
      await stop(job.pid, job.small ? SMALL_GRACE_MS : GRACE_MS);
      return why;
    }
    for (let waited = 0; waited < TICK_MS && alive(job.pid); waited += 100) await sleep(100);
  }
  return null;
}

/** Two jobs can end at once, nine agents can be asked for at once: whoever changes a shared note does it behind a folder only one can make. */
const door = path.join(DIR, "turn");
const doorNow = (at = door) => { const d = statSync(at, { throwIfNoEntry: false }); return d && { id: `${d.ino} ${d.mtimeMs}`, age: Math.abs(Date.now() - d.mtimeMs) }; };
/** Held for milliseconds: 10 s old, or dated ahead (the clock was set back), its holder has died. */
const LEFT_MS = 10_000;
const clearing = path.join(DIR, "clearing");
const make = (at) => { try { mkdirSync(at); return true; } catch (e) { if (e.code === "EEXIST") return false; throw e; } };
const leftBehind = (at) => doorNow(at)?.age > LEFT_MS;
/** The door's own mark when it is ours now, or null. */
function enter() {
  if (make(door)) return doorNow()?.id ?? null;
  if (!leftBehind(door)) return null;
  if (make(clearing)) {
    // Only one clears at a time, and looks again first: what it saw may be gone and the door now somebody's.
    if (leftBehind(door)) rmSync(door, { recursive: true, force: true });
    rmSync(clearing, { recursive: true, force: true });
  } else if (leftBehind(clearing)) {
    // cto: two who see this at once could both clear. It takes a second death, in the microseconds of clearing up after a first.
    rmSync(clearing, { recursive: true, force: true });
  }
  return null;
}
/** Only our own: one held too long has been given to somebody else. */
const leave = (mark) => { if (doorNow()?.id === mark) rmSync(door, { recursive: true, force: true }); };
/** `waitMs`: a hook has 5 seconds; after that the change is made without the door rather than not at all. */
export function behindDoor(change, waitMs = 3 * LEFT_MS) {
  mkdirSync(DIR, { recursive: true });
  let mark = null;
  for (const from = Date.now(); !(mark = enter()) && Date.now() - from < waitMs;) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  try {
    return change();
  } finally {
    if (mark) leave(mark);
  }
}

/** Looks and takes in one go: a waiting job must never clear away a note that has become another's. */
function tryTurn(name, small) {
  const room = small && fits(freeMemory(), os.totalmem() / 2 ** 30);
  const mark = enter();
  if (!mark) return false;
  try {
    if (current(small) || (small && !room && current())) return false;
    save({ name, small });
    return true;
  } finally {
    leave(mark);
  }
}

/** Ours once nobody else's job runs; a small one's once no other small one does, and there is memory or no big one. */
async function takeTurn(name, small) {
  let told = false;
  for (const from = Date.now(); Date.now() - from < LONGEST_WAIT_MS; await sleep(told ? 1000 : 100)) {
    if (tryTurn(name, small)) return true;
    const other = small && current(true);
    const job = other || current();
    if (job && !told) (say(`${name} waits for ${job.name} to finish${small && !other ? ", or for memory" : ""}`), (told = true));
  }
  return false;
}

/** Node's own memory limit is about 4 GB; a big type check needs more. Six tenths of the machine, 2 GB for a small job, unless one is set. */
function withMemory(env, small) {
  if (/max-old-space-size/.test(env.NODE_OPTIONS ?? "")) return env;
  return { ...env, NODE_OPTIONS: `${env.NODE_OPTIONS ?? ""} --max-old-space-size=${small ? 2048 : Math.round((os.totalmem() / 2 ** 20) * 0.6)}`.trim() };
}

const record = (job, code, why) => behindDoor(() => {
  const kept = [...history(), { name: job.name, cwd: job.cwd, log: job.log, code, why, minutes: +((Date.now() - job.startedAt) / MIN).toFixed(1), at: new Date().toISOString() }].slice(-KEEP);
  writeFileSync(HISTORY, kept.map((j) => JSON.stringify(j)).join("\n") + "\n");
  // A long job's log is the oldest of all: never one still being written.
  const written = [noteOf(false), noteOf(true)].map((note) => path.basename(readJson(note)?.log ?? ""));
  for (const old of readdirSync(DIR).filter((f) => f.endsWith(".log")).sort().slice(0, -KEEP)) if (!written.includes(old)) rmSync(path.join(DIR, old), { force: true });
  rmSync(noteOf(job.small), { force: true });
});

/** One more job done; true every 10th. */
const countRun = () => behindDoor(() => {
  const runs = (Number(readJson(RUNS)) || 0) + 1;
  writeFileSync(RUNS, String(runs));
  return runs % LOOK_EVERY === 0;
});

const said = (log) => { try { return readFileSync(log, "utf8"); } catch { return "(its log is gone)"; } };
const ranOut = (code, log) => code === 134 || /heap out of memory/.test(said(log).slice(-20_000));

export async function run(name, asked, small, command) {
  const minutes = small ? Math.min(asked, SMALL_MINUTES) : asked;
  mkdirSync(DIR, { recursive: true });
  if (!(await takeTurn(name, small))) return say(`${name} never got its turn in 6 hours`), 1;
  const startedAt = Date.now();
  const log = path.join(DIR, `${startedAt}-${name.replace(/[^\w.-]/g, "_")}.log`);
  const out = openSync(log, "a");
  const child = spawn(command[0], command.slice(1), { stdio: ["ignore", out, out], env: withMemory(process.env, small) });
  const ended = new Promise((r) => child.on("error", (e) => (appendFileSync(log, `${e.message}\n`), r(127))).on("exit", (code, sig) => r(code ?? 128 + (os.constants.signals[sig] ?? 0))));
  const job = { name, small, minutes, cwd: process.cwd(), log, pid: child.pid ?? process.pid, startedAt };
  say(`${name} started, at most ${minutes} minutes, log ${log}`);
  let cancelled = null;
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(sig, () => ((cancelled = sig), void stop(job.pid)));
  // The machine doesn't sleep under a night's run.
  if (process.platform === "darwin" && child.pid) spawn("caffeinate", ["-i", "-w", String(child.pid)], { stdio: "ignore" }).on("error", () => {}).unref();
  const stopped = child.pid ? await guard(job) : null;
  const code = await ended;
  const why = stopped ?? (cancelled ? `cancelled (${cancelled})` : code === 0 ? null : ranOut(code, log) ? "ran out of memory" : `exit ${code}`);
  const look = countRun();
  record(job, code, why);
  say(why ? `✘ ${name} FAILED: ${why}. The end of its log:\n${said(log).trim().split("\n").slice(-15).join("\n")}` : `✔ ${name} passed in ${((Date.now() - startedAt) / MIN).toFixed(1)} min`);
  const now = look && (await latest());
  const moved = now && update(now);
  if (moved) say(moved);
  return why ? code || 1 : 0;
}

/** Picks up what runs without a watchdog; when it ends, how it went can't be known, so it counts as failed. */
export async function watch() {
  const jobs = running();
  if (!jobs.length) return say("nothing is running, so nothing to watch"), 0;
  return Math.max(...(await Promise.all(jobs.map(watchOne))));
}
async function watchOne(job) {
  if (job.watched) return say(`${job.name} is watched already`), 0;
  say(`watching ${job.name} again`);
  const why = (await guard(job)) ?? "its watchdog died, so how it ended is unknown: read its log or run it again";
  record(job, null, why);
  return say(`✘ ${job.name}: ${why}`), 1;
}

/** Proves the watchdog on two tiny jobs in a folder of their own: one that fails is told, one that overruns is stopped. */
function proves() {
  const dir = path.join(os.tmpdir(), `coffee-job-check-${process.pid}`);
  const tiny = (minutes, script) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), "run", "check", "--minutes", String(minutes), "--", process.execPath, "-e", script], { env: { ...process.env, COFFEE_JOBS_DIR: dir, COFFEE_JOB_TICK_MS: "200" }, encoding: "utf8", timeout: 20_000 });
  const fails = tiny(1, "process.exit(3)");
  const overruns = tiny(0.01, "setInterval(() => {}, 1000)");
  rmSync(dir, { recursive: true, force: true });
  return fails.status === 3 && overruns.status !== 0 && /over its/.test(overruns.stdout);
}

export function check() {
  const problems = [];
  const line = (ok, words, fix) => { console.log(`${ok ? "✔" : "✘"} ${words}${ok ? "" : `. ${fix}`}`); if (!ok) problems.push(words); };
  line(proves(), "the watchdog tells a failure and stops a job that overruns", "Reinstall coffee-shop-cto");
  const free = freeMemory();
  line(free !== null, `memory can be read (${free}% free)`, "Jobs run, but low memory won't stop them");
  const jobs = running();
  if (!jobs.length) line(true, "nothing is running now");
  for (const job of jobs) line(job.watched, `${job.name} is running and watched`, "Run `coffee-job watch`");
  const missed = unseen(process.cwd());
  line(!missed.length, missed.length ? `failed and not looked at: ${missed.map((j) => `${j.name} (${j.why}, ${j.log})`).join("; ")}` : "no failure waiting to be looked at", "Read the log and fix the cause, then run it again");
  if (missed.length) markSeen(process.cwd());
  return problems.length ? 1 : 0;
}

const USAGE = "coffee-job run <name> [--minutes N] [--small] -- <command…> | coffee-job check | coffee-job watch";
if (isMain(import.meta.url)) {
  const [verb, name, ...rest] = process.argv.slice(2);
  const cut = rest.indexOf("--");
  let minutes = 60, small = false, unknown = null;
  const options = rest.slice(0, Math.max(cut, 0));
  while (options.length) {
    const option = options.shift();
    if (option === "--minutes") minutes = Number(options.shift());
    else if (option === "--small") small = true;
    else unknown ??= option;
  }
  if (verb === "check") process.exitCode = check();
  else if (verb === "watch") process.exitCode = await watch();
  else if (verb === "run" && name && !name.startsWith("--") && cut >= 0 && rest[cut + 1] && minutes > 0 && !unknown) process.exitCode = await run(name, minutes, small, rest.slice(cut + 1));
  else { console.error(unknown ? `coffee-job doesn't know ${unknown}. ${USAGE}` : USAGE); process.exitCode = 2; }
}
