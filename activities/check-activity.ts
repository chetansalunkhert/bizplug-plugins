/**
 * The rules an activity must follow (ACTIVITIES.md), and a walk-through that proves it works.
 *
 *   npx tsx activities/check-activity.ts community/activities/<your-activity>
 *
 * It checks the files (activity.json, sample.json, and screen.js, screen.css and game.js when there are any), then
 * runs sample.json's walk through the kit as one customer and draws every screen from the results. A game is
 * played for a minute of game time with made-up key presses, and must not stop, stall or draw something else. An activity
 * that passes here runs in the playground and on its pull request's preview address.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import vm from "node:vm";
import { basename, join, resolve, sep } from "node:path";
import { CAPABILITIES, Kit, RESTRICTED_RUNNERS, type Activity, type Sample, type Screen } from "./kit";
import { customScreen, GAME_3D_FROM, GAME_KIT_3D_JS, GAME_KIT_JS, type GameFiles, gameScript, load, needs3d, runtime } from "./card";

// `game` is the most a game's own code (game.js) may have, in characters: it rose from 32,000 to 200,000 on 19 December 2026 for games only. Every other limit is unchanged.
export const LIMITS = { tools: 6, screens: 8, datasets: 2, columns: 10, fields: 10, buttons: 4, steps: 8, js: 24_000, css: 16_000, game: 200_000, summary: 160, menuTitle: 30 };
const ID = /^[a-z][a-z0-9-]{1,30}$/;
const TOOL = /^[a-z][a-z0-9_]{2,39}$/;
const KEY = /^[a-z][a-z0-9_]{0,39}$/;
/** Tools every plugin already has: an activity may not take their names. */
const TAKEN = ["show_menu", "get_business_info", "get_contact", "open_form", "my_registration"];
/** Data files every plugin already has. */
const TAKEN_FILES = ["business.csv", "services.csv", "faqs.csv", "social.csv"];
const KINDS = ["choices", "bars", "questions", "score", "player", "form", "steps-timer", "note", "custom", "game", "microphone"];
/** What no activity may ask for in the chat or the card (CONTRIBUTING.md, Data handling). */
const SENSITIVE = /pass(word|code)|\bcard\b|cvv|cvc|iban|bank|routing|ssn|social.?security|passport|national.?id|\bpin\b/i;
const SECRET = /(sk_live_|sk_test_|ghp_[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY)/;

// The same rules a menu layout's code follows (layouts/check-layout.ts): a pure render(ctx), nothing of the page.
const FORBIDDEN_TEXT: [RegExp, string][] = [
  [/<\s*script/i, "a <script> tag"],
  [/<\s*(iframe|object|embed|form|style|link|meta)\b/i, "a frame, form, style or link tag"],
  [/\son[a-z]+\s*=/i, "an inline event handler (on...=)"],
  [/javascript:/i, "a javascript: address"],
];
const FORBIDDEN_JS: [RegExp, string][] = [
  [/\b(fetch|XMLHttpRequest|WebSocket|EventSource|importScripts|sendBeacon)\b/, "network access"],
  [/\b(eval|Function|import)\s*\(/, "code evaluation or imports"],
  [/\b(document|window|globalThis|self|parent|top|frames|navigator|location|history|localStorage|sessionStorage|indexedDB|caches|cookieStore)\b/, "access to the page or the browser"],
  [/\b(setTimeout|setInterval|requestAnimationFrame|queueMicrotask|addEventListener|postMessage)\b/, "timers or events"],
  [/\b(openai|BizPlugActivity)\b/, "the host's or the card's own API"],
];
/** 0.127.0: a game also takes its randomness and its time from the runtime, so the checker can play it again. */
const FORBIDDEN_GAME: [RegExp, string][] = [
  [/\bMath\.random\b/, "Math.random (use the rand function step and start are given)"],
  [/\b(Date|performance)\b/, "the clock (a step is 1/60 of a second: count steps)"],
];
const FORBIDDEN_CSS: [RegExp, string][] = [
  [/@import/i, "@import"],
  [/url\(\s*(?!['"]?data:)/i, "a url() that is not a data: address"],
  [/expression\s*\(/i, "expression()"],
  [/behavior\s*:/i, "behavior:"],
  [/(^|[;{\s])position\s*:\s*fixed/i, "position: fixed (the card grows with its content; there is no screen to fix to)"],
];
const codeOnly = (js: string) =>
  js
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\n]*/g, " ")
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, '""');
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

/** The problems with activity.json alone. */
export function manifestProblems(dir: string, a: Activity, own: boolean): string[] {
  const out: string[] = [];
  const say = (m: string) => out.push("activity.json: " + m);
  if (!a || typeof a !== "object") return ["activity.json is not valid JSON."];
  if (!ID.test(a.id ?? "")) say("id must be lower-case letters, digits and hyphens, 2 to 31 characters, starting with a letter.");
  if (a.id !== dir && dir !== "_template") say(`id "${a.id}" must be the folder's name, "${dir}".`);
  if (!text(a.name)) say("name is required.");
  if (!text(a.summary)) say("summary is required.");
  else if (a.summary.length > LIMITS.summary) say(`summary is ${a.summary.length} characters; at most ${LIMITS.summary}.`);
  if (!a.author || !text(a.author.name)) say("author.name is required.");
  if (a.author?.url && !/^https:\/\//.test(a.author.url)) say("author.url must be an https address.");
  if (a.author?.github !== undefined && !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(String(a.author.github))) say("author.github must be a GitHub username, without @ or a link.");
  if (!/^\d+\.\d+\.\d+$/.test(a.needs ?? "")) say('needs must be the plugin version the activity needs, such as "0.122.0".');
  if (!a.menu || !text(a.menu.title) || !text(a.menu.ask)) say("menu.title and menu.ask (a question a customer might ask) are required.");
  else if (a.menu.title.length > LIMITS.menuTitle) say(`menu.title is ${a.menu.title.length} characters; at most ${LIMITS.menuTitle}.`);

  // Data files
  const datasets = Array.isArray(a.data) ? a.data : [];
  if (a.data !== undefined && !Array.isArray(a.data)) say("data must be a list of data files.");
  if (datasets.length > LIMITS.datasets) say(`${datasets.length} data files; at most ${LIMITS.datasets}.`);
  const sets = new Set<string>();
  for (const d of datasets) {
    if (!/^[a-z][a-z0-9-]{1,30}\.csv$/.test(d.file ?? "")) say(`data file "${d.file}" must be named like polls.csv.`);
    if (TAKEN_FILES.includes(d.file)) say(`${d.file} is a file every plugin already has; pick another name.`);
    sets.add((d.file || "").replace(/\.csv$/, ""));
    if (!Array.isArray(d.columns) || !d.columns.length) say(`${d.file}: columns are required.`);
    else {
      if (d.columns.length > LIMITS.columns) say(`${d.file}: ${d.columns.length} columns; at most ${LIMITS.columns}.`);
      const keys = d.columns.map((c) => c.key);
      for (const c of d.columns) {
        if (!KEY.test(c.key ?? "")) say(`${d.file}: column key "${c.key}" must be lower-case letters, digits and underscores.`);
        if (!text(c.label)) say(`${d.file}: column ${c.key} needs a label.`);
        if (SENSITIVE.test(c.key + " " + c.label)) say(`${d.file}: column ${c.key} looks like it holds a password, card, bank or ID number, which no plugin may.`);
      }
      if (new Set(keys).size !== keys.length) say(`${d.file}: every column key must be unique.`);
    }
  }

  // Tools
  const tools = Array.isArray(a.tools) ? a.tools : [];
  // A game needs no tool: it runs in the card alone (0.127.0).
  const isGame = Array.isArray(a.screens) && a.screens.some((s) => s && s.kind === "game");
  // Nor does a microphone test (0.146.0): it runs on the person's device, and only BizPlug's own activities may ask for it.
  const hasMic = Array.isArray(a.screens) && a.screens.some((s) => s && s.kind === "microphone");
  if (hasMic && !own) say('a "microphone" screen is for BizPlug\'s own activities for now.');
  if (!tools.length && !isGame && !hasMic) say("at least one tool is required.");
  if (tools.length > LIMITS.tools) say(`${tools.length} tools; at most ${LIMITS.tools}.`);
  const names = new Set<string>();
  const needed = new Set<string>();
  for (const t of tools) {
    const at = `tool ${t.name}: `;
    if (!TOOL.test(t.name ?? "")) say(`tool name "${t.name}" must be lower-case letters, digits and underscores, 3 to 40 characters.`);
    if (TAKEN.includes(t.name)) say(`${t.name} is a tool every plugin already has; pick another name.`);
    if (names.has(t.name)) say(`two tools are named ${t.name}.`);
    names.add(t.name);
    if (!text(t.does) || t.does.length < 20 || t.does.length > 200 || !/[.]$/.test(t.does.trim())) say(at + "does must say in one sentence (20 to 200 characters, ending with a full stop) what the tool does. The assistant chooses tools from it alone.");
    const cap = CAPABILITIES[t.capability];
    const op = cap?.ops[t.op];
    if (!cap) say(at + `capability "${t.capability}" does not exist. There are: ${Object.keys(CAPABILITIES).join(", ")}.`);
    else if (!op) say(at + `${t.capability} has no "${t.op}". It has: ${Object.keys(cap.ops).join(", ")}.`);
    else {
      if (t.capability !== "data") needed.add(t.capability);
      if (op.reads && t.reads !== true) say(at + `${t.capability}.${t.op} only reads, so mark the tool "reads": true.`);
      if (!op.reads && t.reads === true) say(at + `${t.capability}.${t.op} changes or sends something, so it may not be marked "reads": true.`);
      for (const k of op.needs) if (t[k] === undefined) say(at + `${t.capability}.${t.op} needs "${k}".`);
      if (cap.restricted && !own) say(at + `${t.capability} is for BizPlug's own activities for now.`);
    }
    if (t.capability === "mail") {
      if (!(t.input || []).some((f) => f.key === "email" && f.type === "email" && f.required)) say(at + 'mail.send needs a required input "email" of type "email": the person\'s own address.');
      if (t.mail && (!text(t.mail.subject) || t.mail.subject.length > 140 || !Array.isArray(t.mail.lines) || !t.mail.lines.length || t.mail.lines.length > 20 || !t.mail.lines.every((l) => text(l) && l.length <= 600))) say(at + "mail needs a subject (at most 140 characters) and 1 to 20 lines of at most 600 characters.");
    }
    if (t.dataset !== undefined && !sets.has(t.dataset)) say(at + `dataset "${t.dataset}" is not one of the activity's data files (${[...sets].join(", ") || "none"}).`);
    if (t.runner !== undefined) {
      if (!["page-reader", "webhook"].includes(t.runner)) say(at + 'runner must be "webhook" (your own https address does the work) or "page-reader".');
      else if (RESTRICTED_RUNNERS.includes(t.runner) && !own) say(at + `the ${t.runner} runner is for BizPlug's own activities for now. Use "webhook".`);
    }
    if (t.steps !== undefined && (!Array.isArray(t.steps) || !t.steps.length || t.steps.length > LIMITS.steps || !t.steps.every(text))) say(at + `steps must be 1 to ${LIMITS.steps} short texts.`);
    if (t.limitSeconds !== undefined && !(t.limitSeconds > 0 && t.limitSeconds <= 1800)) say(at + "limitSeconds must be between 1 and 1800.");
    if (t.pages !== undefined && !(Number.isInteger(t.pages) && t.pages >= 1 && t.pages <= 5 && t.runner === "page-reader")) say(at + "pages must be a whole number from 1 to 5, on a page-reader job.");
    if (t.scale !== undefined && (!Array.isArray(t.scale) || t.scale.length < 2 || t.scale.length > 7 || !t.scale.every((s) => text(s.label) && Number.isFinite(s.value) && s.value >= 0))) say(at + "scale must be 2 to 7 answers, each with a label and a value of 0 or more.");
    if (t.bands !== undefined && (!Array.isArray(t.bands) || !t.bands.length || !t.bands.some((b) => b.min === 0) || !t.bands.every((b) => text(b.label) && text(b.text) && b.min >= 0 && b.min <= 100))) say(at + "bands must each have min (0 to 100), label and text, and one band must start at 0.");
    if ((t.input || []).length > LIMITS.fields) say(at + `${t.input!.length} inputs; at most ${LIMITS.fields}.`);
    for (const f of t.input || []) {
      if (!KEY.test(f.key ?? "")) say(at + `input key "${f.key}" must be lower-case letters, digits and underscores.`);
      if (SENSITIVE.test(f.key + " " + (f.label || ""))) say(at + `input ${f.key} looks like a password, card, bank or ID number, which no plugin may ask for.`);
    }
  }
  for (const t of tools) if (t.of !== undefined && !names.has(t.of)) say(`tool ${t.name}: of "${t.of}" is not one of the activity's tools.`);
  const uses = Array.isArray(a.uses) ? a.uses : [];
  if (!Array.isArray(a.uses)) say("uses must list the capabilities the activity uses.");
  for (const u of uses) if (!CAPABILITIES[u]) say(`uses names "${u}", which is not a capability.`);
  for (const n of needed) if (!uses.includes(n)) say(`a tool uses ${n}; add it to uses.`);
  for (const u of uses) if (u !== "data" && !needed.has(u)) say(`uses lists ${u}, but no tool uses it.`);

  // Screens
  const screens = Array.isArray(a.screens) ? a.screens : [];
  if (!screens.length) say("at least one screen is required.");
  if (screens.length > LIMITS.screens) say(`${screens.length} screens; at most ${LIMITS.screens}.`);
  const ids = new Set(screens.map((s) => s.id));
  if (ids.size !== screens.length) say("every screen id must be unique.");
  if (!ids.has(a.start)) say(`start "${a.start}" is not one of the screens.`);
  if (a.cover !== undefined && !ids.has(a.cover)) say(`cover "${a.cover}" is not one of the screens.`);
  const tool = (s: Screen, k: "load" | "pick" | "submit" | "status" | "start", must = false) => {
    if (s[k] === undefined) return must ? say(`screen ${s.id}: a ${s.kind} screen needs "${k}".`) : undefined;
    if (!names.has(s[k]!)) say(`screen ${s.id}: ${k} "${s[k]}" is not one of the activity's tools.`);
  };
  const go = (s: Screen, id: string | undefined, what: string) => {
    if (id !== undefined && !ids.has(id)) say(`screen ${s.id}: ${what} "${id}" is not one of the screens.`);
  };
  for (const s of screens) {
    if (!KEY.test((s.id ?? "").replace(/-/g, "_"))) say(`screen id "${s.id}" must be lower-case letters, digits and hyphens.`);
    if (!KINDS.includes(s.kind)) {
      say(`screen ${s.id}: kind "${s.kind}" does not exist. There are: ${KINDS.join(", ")}.`);
      continue;
    }
    for (const k of ["load", "pick", "submit", "status", "start"] as const) tool(s, k);
    for (const u of ([] as string[]).concat(s.use || [])) if (!names.has(u)) say(`screen ${s.id}: use "${u}" is not one of the activity's tools.`);
    go(s, s.then, "then");
    go(s, s.fail, "fail");
    const fed = s.use !== undefined || s.load !== undefined;
    if (["choices", "bars", "questions", "score", "player"].includes(s.kind) && !fed) say(`screen ${s.id}: a ${s.kind} screen needs "load" (a tool to call when it opens) or "use" (a tool that has already answered).`);
    if (s.kind === "choices") tool(s, "pick", true);
    if (s.kind === "questions") tool(s, "submit", true);
    if (s.kind === "form") {
      tool(s, "submit", true);
      if (!Array.isArray(s.fields) || !s.fields.length || s.fields.length > LIMITS.fields) say(`screen ${s.id}: a form needs 1 to ${LIMITS.fields} fields.`);
      for (const f of s.fields || []) if (SENSITIVE.test(f.key + " " + (f.label || ""))) say(`screen ${s.id}: field ${f.key} looks like a password, card, bank or ID number, which no plugin may ask for.`);
    }
    if (s.kind === "steps-timer") {
      tool(s, "start", true);
      tool(s, "status", true);
      if (!s.then) say(`screen ${s.id}: a steps-timer screen needs "then", the screen to open when the job is ready.`);
    }
    if (s.refresh !== undefined) {
      const t = (a.tools || []).find((x) => x.name === s.refresh!.tool);
      if (!t) say(`screen ${s.id}: refresh names "${s.refresh.tool}", which is not one of the activity's tools.`);
      else if (!CAPABILITIES[t.capability]?.ops[t.op]?.reads) say(`screen ${s.id}: refresh may only name a tool that reads.`);
      if (s.refresh.every !== undefined && !(s.refresh.every >= 15000)) say(`screen ${s.id}: refresh.every is at least 15000 milliseconds.`);
    }
    if (s.badge !== undefined && (!text(s.badge) || s.badge.length > 80)) say(`screen ${s.id}: a badge is a text of at most 80 characters.`);
    if ((s.buttons || []).length > LIMITS.buttons) say(`screen ${s.id}: ${s.buttons!.length} buttons; at most ${LIMITS.buttons}.`);
    for (const b of s.buttons || []) {
      if (!text(b.label)) say(`screen ${s.id}: every button needs a label.`);
      go(s, b.go, "a button's go");
      go(s, b.then, "a button's then");
      if (b.call !== undefined && !names.has(b.call)) say(`screen ${s.id}: a button calls "${b.call}", which is not one of the activity's tools.`);
      if (b.href !== undefined && !/^(https:\/\/|\{[a-z0-9_.]+\}$)/i.test(b.href)) say(`screen ${s.id}: a button's href must be an https address or one {value} from a result.`);
      if (!b.go && !b.call && !b.href && !b.ask) say(`screen ${s.id}: the button "${b.label}" does nothing. Give it go, call, href or ask.`);
    }
  }
  return out;
}

/** The problems with screen.js and screen.css. */
export function screenProblems(a: Activity, js: string, css: string, game = ""): string[] {
  const out: string[] = [];
  out.push(...gameProblems(a, game));
  const hasCustom = (a.screens || []).some((s) => s.kind === "custom");
  if (hasCustom && !js.trim()) out.push("screen.js is missing: the activity has a custom screen.");
  if (!hasCustom && js.trim()) out.push("screen.js is not used: no screen has kind \"custom\".");
  if (js.length > LIMITS.js) out.push(`screen.js is ${js.length} characters; at most ${LIMITS.js}.`);
  if (css.length > LIMITS.css) out.push(`screen.css is ${css.length} characters; at most ${LIMITS.css}.`);
  if (js.trim()) {
    if (!/^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/|\s)*function render\s*\(\s*ctx\s*\)/.test(js)) out.push("screen.js must start with `function render(ctx) {` (comments before it are fine).");
    for (const [re, what] of FORBIDDEN_TEXT) if (re.test(js)) out.push(`screen.js writes ${what}, which a screen may not.`);
    if (/\$\{/.test(js) && /`/.test(js)) out.push("screen.js: use ' or \" strings joined with +, not template literals.");
    const code = codeOnly(js);
    for (const [re, what] of FORBIDDEN_JS) if (re.test(code)) out.push(`screen.js uses ${what}, which a screen may not.`);
  }
  for (const [re, what] of FORBIDDEN_CSS) if (re.test(css)) out.push(`screen.css uses ${what}, which a screen may not.`);
  const scope = `.act-${a.id}`;
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const frames = [...bare.matchAll(/@(?:-webkit-)?keyframes\s+([^\s{]+)\s*\{/g)].map((m) => m[1]).filter((n) => !n.startsWith(`act-${a.id}-`));
  if (frames.length) out.push(`screen.css: every @keyframes name must start with act-${a.id}-; not: ${[...new Set(frames)].slice(0, 5).join(" | ")}`);
  const body = bare.replace(/@(media|supports|container)[^{]*\{/g, "").replace(/@(?:-webkit-)?keyframes\s+[^\s{]+\s*\{/g, "{");
  const loose = [...body.matchAll(/([^{}@]+)\{/g)]
    .flatMap((m) => m[1].split(",").map((x) => x.trim()))
    .filter((x) => x && !x.startsWith(scope) && !/^(from|to|\d+%)$/.test(x));
  if (loose.length) out.push(`screen.css: every selector must start with ${scope}; not: ${[...new Set(loose)].slice(0, 5).join(" | ")}`);
  return out;
}

/** The problems with game.js on its own (0.127.0): there when a screen is a game, the same rules as screen.js, no clock or Math.random. */
export function gameProblems(a: Activity, game: string): string[] {
  const out: string[] = [];
  const hasGame = (a.screens || []).some((s) => s.kind === "game");
  if (hasGame && !game.trim()) out.push('game.js is missing: the activity has a screen of kind "game".');
  if (!hasGame && game.trim()) out.push('game.js is not used: no screen has kind "game".');
  if (!game.trim()) return out;
  if (game.length > LIMITS.game) out.push(`game.js is ${game.length} characters; at most ${LIMITS.game}.`);
  if (!/^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/|\s)*function game\s*\(\s*ctx\s*\)/.test(game)) out.push("game.js must start with `function game(ctx) {` (comments before it are fine).");
  for (const [re, what] of FORBIDDEN_TEXT) if (re.test(game)) out.push(`game.js writes ${what}, which a game may not.`);
  if (/\$\{/.test(game) && /`/.test(game)) out.push("game.js: use ' or \" strings joined with +, not template literals.");
  const code = codeOnly(game);
  for (const [re, what] of [...FORBIDDEN_JS, ...FORBIDDEN_GAME]) if (re.test(code)) out.push(`game.js uses ${what}, which a game may not.`);
  // 0.139.0: GamezPlug's game kit (ctx.kit) is in the card from that version on, so a game that uses it needs it.
  const needs = String(a.needs || "0.0.0").split(".").map(Number);
  const older = needs[0] === 0 && (needs[1] ?? 0) < 139;
  if (/\bctx\s*\.\s*kit\b/.test(code) && older) out.push('game.js uses ctx.kit (GamezPlug\'s game kit), which the card has from plugin 0.139.0: set "needs": "0.139.0" or later.');
  return out;
}

/** The problems with what a 3D game has beside its code (0.163.0): only such a game has any, and all of it together is as small as a game's code may be. */
export function gameFileProblems(a: Activity, game: string, files: GameFiles): string[] {
  const out: string[] = [];
  const names = Object.keys(files.images);
  if (!files.data && !names.length) return out;
  if (!needs3d(a)) out.push(`data.txt and images/ are for a game made with GamezPlug's kit 2.6: set "needs": "${GAME_3D_FROM}" or later.`);
  const bad = names.filter((n) => !/^[a-z0-9-]{1,32}$/.test(n));
  if (bad.length) out.push(`images/: a picture's name is lowercase letters, digits and hyphens, at most 32; not: ${bad.slice(0, 5).join(" | ")}`);
  const all = game.length + files.data.length + names.reduce((n, k) => n + files.images[k].length, 0);
  if (all > LIMITS.game) out.push(`game.js, data.txt and images/ are ${all} characters together, as the card carries them; at most ${LIMITS.game}.`);
  return out;
}

/**
 * Plays game.js with made-up key presses for `steps` steps (3600 is a minute of game time), starting again after each
 * game over, in a sandbox that stops it after 5 seconds. What draw returns must be shapes the runtime knows. `files` is
 * given for a 3D game (0.163.0): it is played with kit 2.6, its data and its pictures, and may draw that kit's shapes.
 */
export function playProblems(game: string, steps = 3600, files: GameFiles | null = null): string[] {
  // GamezPlug's kit is loaded first, as in the card (0.139.0), and the game gets it as ctx.kit.
  const play = `${files ? GAME_KIT_3D_JS : GAME_KIT_JS}
;(function () {
"use strict";
${game}
var rng = (function (seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })(7);
var keys = (function (seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })(11);
var out = [];
var KINDS = { rect: 6, circle: 5, poly: 8, line: 6, text: 6${files ? ", glow: 5, grad: 7, image: 6, three: 6" : ""} };
var pictures = ${JSON.stringify(files ? Object.keys(files.images) : [])};
var g = game({ mode: "dark", kit: globalThis.GamesKit, data: ${JSON.stringify(files?.data ?? "").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")} });
if (!g || typeof g !== "object") return ["game(ctx) must return an object with width, height, start, step and draw."];
["start", "step", "draw"].forEach(function (k) { if (typeof g[k] !== "function") out.push("game(ctx) must return " + k + " as a function."); });
["width", "height"].forEach(function (k) { if (!(Number(g[k]) >= 64 && Number(g[k]) <= (k === "width" ? 480 : 640))) out.push("game(ctx) must return " + k + " as a number from 64 to " + (k === "width" ? 480 : 640) + "."); });
if (g.controls !== undefined && (!Array.isArray(g.controls) || g.controls.some(function (c) { return ["left", "right", "up", "down", "a"].indexOf(c) < 0; }))) out.push('controls must list some of "left", "right", "up", "down" and "a".');
if (out.length) return out;
var held = { left: false, right: false, up: false, down: false, a: false };
var s = g.start(rng);
var games = 1, overs = 0, best = 0;
var look = function (list, at) {
  if (!Array.isArray(list)) return "draw(state) must return a list of shapes (step " + at + ").";
  if (list.length > 4000) return "draw(state) returned " + list.length + " shapes; at most 4000 (step " + at + ").";
  var views = 0;
  for (var i = 0; i < list.length; i++) {
    var c = list[i];
    if (!Array.isArray(c) || !KINDS[c[0]]) return "draw(state): shape " + i + " is not one of " + Object.keys(KINDS).join(", ") + " (step " + at + ").";
    if (c.length < KINDS[c[0]]) return "draw(state): a " + c[0] + " needs at least " + KINDS[c[0]] + " values (step " + at + ").";
    if (c[0] === "image" && pictures.indexOf(c[1]) < 0) return "draw(state): there is no picture called " + JSON.stringify(String(c[1]).slice(0, 40)) + " in images/ (step " + at + ").";
    if (c[0] === "three") {
      var T = globalThis.GamesKit.three;
      if (++views > T.max.views) return "draw(state) returned " + views + " three views; at most " + T.max.views + " (step " + at + ").";
      var wrong = T.problem(c, pictures);
      if (wrong) return "draw(state): " + wrong + " (step " + at + ").";
    }
  }
  return "";
};
var bad = look(g.draw(s), 0);
if (bad) return [bad];
for (var n = 1; n <= ${steps}; n++) {
  var hit = { left: false, right: false, up: false, down: false, a: false };
  if (n % 6 === 0) ["left", "right", "up", "down", "a"].forEach(function (k) { var on = keys() < 0.3; if (on && !held[k]) hit[k] = true; held[k] = on; });
  var next = g.step(s, { left: held.left, right: held.right, up: held.up, down: held.down, a: held.a, back: false, typed: "", pointer: { x: 0, y: 0, down: false, hit: false, up: false, fromX: 0, fromY: 0 }, hit: hit }, rng);
  if (next) s = next;
  if (!s || typeof s !== "object") return ["step must return the state, an object (step " + n + ")."];
  if (s.score !== undefined && !isFinite(Number(s.score))) return ["state.score must be a number (step " + n + ")."];
  if (n % 15 === 0 || s.over) { bad = look(g.draw(s), n); if (bad) return [bad]; }
  if (s.over) { overs++; best = Math.max(best, Number(s.score) || 0); s = g.start(rng); games++; }
}
return { games: games, overs: overs };
})()`;
  try {
    const r = vm.runInNewContext(play, {}, { timeout: 5000 });
    return Array.isArray(r) ? r.map((m: string) => "game.js: " + m) : [];
  } catch (e) {
    const m = String((e as Error).message || e);
    return ["game.js " + (/timed out/i.test(m) ? "took more than 5 seconds for a minute of play: a step is too slow or never ends." : "stopped while it was played: " + m)];
  }
}

/** The problems with sample.json: the made-up business the playground, the pictures and the preview address use. */
export function sampleProblems(folder: string, a: Activity, s: Sample): string[] {
  const out: string[] = [];
  const say = (m: string) => out.push("sample.json: " + m);
  if (!s || typeof s !== "object") return ["sample.json is not valid JSON."];
  if (!s.business || !text(s.business.name)) say("business.name is required (a made-up business).");
  for (const d of a.data || []) {
    const key = d.file.replace(/\.csv$/, "");
    const rows = s.data?.[key];
    if (!Array.isArray(rows) || !rows.length) {
      say(`data.${key} needs at least one row for ${d.file}.`);
      continue;
    }
    if (d.maxRows && rows.length > d.maxRows) say(`data.${key} has ${rows.length} rows; ${d.file} allows ${d.maxRows}.`);
    const known = new Set(d.columns.map((c) => c.key));
    rows.forEach((row, i) => {
      for (const c of d.columns) if (c.required && !text(row[c.key])) say(`data.${key} row ${i + 1}: ${c.key} is required.`);
      for (const k of Object.keys(row)) if (!known.has(k)) say(`data.${key} row ${i + 1}: "${k}" is not a column of ${d.file}.`);
      for (const c of d.columns) {
        const v = row[c.key];
        if (!text(v)) continue;
        if (c.type === "url" && !/^https:\/\//.test(v) && !(v.startsWith("media/") && (existsSync(join(folder, v)) || existsSync(join("assets", "videos", v.slice(6)))))) say(`data.${key} row ${i + 1}: ${c.key} must be an https address, or media/<file> in the activity's own media/ folder (or one of the repository's assets/videos).`);
        if (c.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) say(`data.${key} row ${i + 1}: ${c.key} must be a date as YYYY-MM-DD.`);
      }
    });
  }
  for (const k of Object.keys(s.data || {})) if (!(a.data || []).some((d) => d.file === k + ".csv")) say(`data.${k} has no data file in activity.json.`);
  if (!Array.isArray(s.walk) || (!s.walk.length && (a.tools || []).length)) say("walk is required: the tool calls a customer would make, in order, as [tool, inputs] pairs.");
  for (const step of s.walk || []) if (!Array.isArray(step) || !(a.tools || []).some((t) => t.name === step[0])) say(`walk calls "${Array.isArray(step) ? step[0] : step}", which is not one of the activity's tools.`);
  if ((a.tools || []).some((t) => t.capability === "job") && (!s.job || s.job.result === undefined)) say("job.result is required: what the job returns for the sample business.");
  return out;
}

/** Run the walk and draw every screen: the problems, and the results the pictures are drawn from. */
export async function walkProblems(folder: string, a: Activity, s: Sample, js: string, gameJs = "", files: GameFiles = { data: "", images: {} }): Promise<{ problems: string[]; results: Record<string, unknown> }> {
  const out: string[] = [];
  // Sample jobs finish at once here; the playground keeps the sample's own time.
  const kit = new Kit(a, { ...s, job: s.job ? { ...s.job, ms: 0 } : undefined });
  const { results, problems } = await kit.walk();
  out.push(...problems);
  const three = needs3d(a);
  const rt = runtime(three);
  let custom: ((ctx: unknown) => string) | null = null;
  try {
    custom = customScreen(js);
  } catch (e) {
    out.push("screen.js does not run: " + String((e as Error).message || e));
  }
  let game: ((ctx: unknown) => unknown) | null = null;
  try {
    game = gameScript(gameJs);
  } catch (e) {
    out.push("game.js does not run: " + String((e as Error).message || e));
  }
  if (game) out.push(...playProblems(gameJs, undefined, three ? files : null));
  for (const sc of a.screens) {
    const feeds = ([] as string[]).concat(sc.use || sc.load || []);
    if (feeds.length && !feeds.some((f) => results[f])) out.push(`screen ${sc.id}: the walk never calls ${feeds.join(" or ")}, so the screen cannot be drawn. Add the call to sample.json's walk.`);
    for (const mode of ["dark", "light"]) {
      let html = "";
      try {
        html = rt.render({ activity: a, business: s.business, mode, custom, game, files: three ? files : {}, screen: sc.id, results: { ...results, _card: { seconds: 27, exact: "27.1", won: "27.1" } }, ui: {}, seconds: "0.0" });
      } catch (e) {
        out.push(`screen ${sc.id} (${mode}) does not draw: ${String((e as Error).message || e)}`);
        continue;
      }
      if (/class="act-error"/.test(html)) out.push(`screen ${sc.id} (${mode}) shows an error when drawn from the walk's results.`);
      if (/>undefined<|>null<|>NaN<|\[object Object\]/.test(html)) out.push(`screen ${sc.id} (${mode}) shows "undefined", "null", "NaN" or "[object Object]": a value is missing from the results.`);
    }
  }
  return { problems: out, results };
}

function secretProblems(folder: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/^\.env|\.(pem|key)$/.test(f)) out.push(`${f}: remove secret files (.env, .pem, .key).`);
      else if (/\.(json|js|css|md|csv|txt)$/.test(f) && SECRET.test(readFileSync(p, "utf8"))) out.push(`${f} looks like it holds a secret.`);
    }
  };
  walk(folder);
  return out;
}

/** Everything, for one folder. */
export async function activityProblems(folder: string, opts: { pictures?: boolean } = {}): Promise<string[]> {
  const l = load(folder);
  // BizPlug's own activities live in activities/; contributed ones in community/activities/.
  const own = !resolve(folder).split(sep).includes("community");
  const problems = manifestProblems(basename(resolve(folder)), l.activity, own);
  if (!l.activity || typeof l.activity !== "object") return problems;
  problems.push(...screenProblems(l.activity, l.js, l.css, l.game));
  problems.push(...gameFileProblems(l.activity, l.game, l.files));
  problems.push(...sampleProblems(folder, l.activity, l.sample));
  problems.push(...secretProblems(folder));
  if (!problems.length) problems.push(...(await walkProblems(folder, l.activity, l.sample, l.js, l.game, l.files)).problems);
  if (opts.pictures !== false) for (const size of ["desktop", "mobile"]) if (!existsSync(join(folder, `preview-${size}.png`))) problems.push(`preview-${size}.png is missing (make it with: npx tsx activities/preview.ts ${folder}).`);
  return problems;
}

// ---- Run it: npx tsx activities/check-activity.ts <folder> [--no-pictures] ----
const target = process.argv[2];
if (target && /check-activity\.ts$/.test(process.argv[1] || "")) {
  activityProblems(target, { pictures: !process.argv.includes("--no-pictures") }).then((problems) => {
    if (problems.length) {
      console.error(problems.map((p) => "✗ " + p).join("\n"));
      process.exit(1);
    }
    console.log("✓ " + basename(resolve(target)) + " follows the activity rules, and its walk-through draws every screen.");
  });
}
