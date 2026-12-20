/**
 * The rules an animation must follow (ANIMATIONS.md).
 *
 *   npx tsx animations/check-animation.ts community/animations/<your-animation>
 *
 * It reads animation.json, then draws every frame of it, and says in plain words what to change: a shape or a track
 * that does not exist, a loop that jumps, a flash that could harm someone, a text too small to read on a phone.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { engine, type Animation, type Layer, type Node } from "./files";

/** One engine for the whole check. */
const drawer = engine();
export const LIMITS = { bytes: 40_000, layers: 60, depth: 4, copies: 80, keys: 24, texts: 3, gif: 1_500_000, picture: 600_000 };
export const FITS = ["opening", "banner", "waiting", "success", "empty"];
const NUMBERS: Record<string, string[]> = {
  all: ["x", "y", "scale", "scaleX", "scaleY", "rotate", "opacity", "along"],
  rect: ["w", "h", "radius", "width", "draw"],
  circle: ["r", "width", "draw"],
  path: ["width", "draw"],
  text: ["size"],
  group: [],
};
const ONLY_MOVE: Record<string, string[]> = { text: ["type", "count"], path: ["d"] };
const OTHER: Record<string, string[]> = { all: ["shape", "move", "repeat", "follow", "turn", "note"], rect: ["fill", "stroke"], circle: ["fill", "stroke"], path: ["fill", "stroke", "d"], text: ["fill", "text", "align", "bold"], group: ["layers"] };
const TOP = ["$schema", "id", "name", "version", "author", "summary", "suits", "fits", "alt", "width", "height", "seconds", "loop", "still", "texts", "layers"];
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 10_000;
const PATH = /^M[MLCQZ0-9 ,.\-]*$/;
const PAIRS: Record<string, number> = { M: 2, L: 2, C: 6, Q: 4, Z: 0 };

/** Every problem with the file and what it draws, or an empty list. */
export function animationProblems(dir: string, raw: string): string[] {
  const out: string[] = [];
  const say = (m: string) => void (out.length < 40 && out.push("animation.json: " + m));
  let a: Animation;
  try {
    a = JSON.parse(raw) as Animation;
  } catch (e) {
    return ["animation.json is not valid JSON: " + String((e as Error).message)];
  }
  if (!a || typeof a !== "object" || Array.isArray(a)) return ["animation.json must be an object."];
  const E = engine();
  if (Buffer.byteLength(raw) > LIMITS.bytes) say(`is ${Buffer.byteLength(raw)} bytes; at most ${LIMITS.bytes}.`);
  for (const k of Object.keys(a)) if (!TOP.includes(k)) say(`"${k}" is not a field. There are: ${TOP.slice(1).join(", ")}.`);
  if (!/^[a-z][a-z0-9-]{1,30}$/.test(a.id ?? "")) say("id must be lower-case letters, digits and hyphens, 2 to 31 characters, starting with a letter.");
  if (a.id !== dir && dir !== "_template") say(`id "${a.id}" must be the folder's name, "${dir}".`);
  for (const [k, max] of [["name", 30], ["summary", 200], ["suits", 160], ["alt", 160]] as const) {
    if (!text(a[k])) say(`${k} is required${k === "alt" ? ": what the animation shows, for people who cannot see it" : ""}.`);
    else if (a[k].length > max) say(`${k} is ${a[k].length} characters; at most ${max}.`);
  }
  if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(a.version ?? "")) say("version must be three numbers with dots, such as 1.0.0.");
  if (!text(a.author?.name)) say("author.name is required.");
  if (a.author?.url !== undefined && !/^https:\/\/[^\s"<>]+$/.test(String(a.author.url))) say("author.url must be an https address.");
  if (a.author?.github !== undefined && !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(String(a.author.github))) say("author.github must be a GitHub username, without @ or a link.");
  if (!Array.isArray(a.fits) || !a.fits.length || a.fits.some((f) => !FITS.includes(f))) say(`fits must list where it belongs: ${FITS.join(", ")}.`);
  if (!isNum(a.width) || a.width < 120 || a.width > 800) say("width must be 120 to 800.");
  if (!isNum(a.height) || a.height < 40 || a.height > 600) say("height must be 40 to 600.");
  if (!isNum(a.seconds) || a.seconds < 0.3 || a.seconds > 12) say("seconds must be 0.3 to 12.");
  if (typeof a.loop !== "boolean") say("loop must be true or false.");
  if (!isNum(a.still) || a.still < 0 || a.still > a.seconds) say("still must be a moment of the animation, in seconds: the picture people see who turned motion off.");
  if (a.fits?.includes("opening") && (a.loop || a.seconds > 3)) say("an opening plays once and is over in 3 seconds: the customer is waiting for the card.");

  const names = new Set(["name"]);
  const texts = a.texts ?? {};
  if (typeof texts !== "object" || Array.isArray(texts)) say("texts must be an object.");
  else {
    if (Object.keys(texts).length > LIMITS.texts) say(`${Object.keys(texts).length} texts; at most ${LIMITS.texts}.`);
    for (const [k, v] of Object.entries(texts)) {
      names.add(k);
      if (!/^[a-z][a-z0-9_]{0,20}$/.test(k) || k === "name") say(`text "${k}" needs a lower-case name other than "name", which is the business's.`);
      if (!text(v?.label) || typeof v.value !== "string" || !isNum(v.max) || v.max < 1 || v.max > 80) say(`text ${k} needs a label, a value and a max of 1 to 80 characters.`);
      else if (v.value.length > v.max) say(`text ${k}: its value is longer than its max of ${v.max}.`);
    }
  }

  const color = (c: unknown) => typeof c === "string" && (E.TOKENS.includes(c) || c === "none" || /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/.test(c));
  const path = (at: string, d: unknown) => {
    if (typeof d !== "string" || !PATH.test(d)) return say(`${at} must be a path of absolute M, L, C, Q and Z commands.`);
    for (const c of E.parsePath(d)) {
      const n = c.length - 1, need = PAIRS[String(c[0])];
      if (n !== need) return say(`${at}: ${c[0]} takes ${need} numbers, not ${n}. Write the letter again for every point.`);
    }
  };
  let total = 0;
  const layer = (l: Layer, at: string, depth: number) => {
    total++;
    if (!l || typeof l !== "object" || Array.isArray(l)) return say(`${at} must be an object.`);
    if (!Object.hasOwn(NUMBERS, String(l.shape)) || l.shape === "all") return say(`${at}: shape "${l.shape}" does not exist. There are: rect, circle, path, text, group.`);
    for (const k of ["move", "repeat"] as const) if (l[k] !== undefined && (!l[k] || typeof l[k] !== "object" || Array.isArray(l[k]))) return say(`${at}: ${k} must be an object.`);
    const numbers = [...NUMBERS.all, ...NUMBERS[l.shape]], others = [...OTHER.all, ...OTHER[l.shape]], moves = [...numbers, ...(ONLY_MOVE[l.shape] ?? [])];
    for (const [k, v] of Object.entries(l)) {
      if (numbers.includes(k)) {
        if (!isNum(v)) say(`${at}: ${k} must be a number.`);
      } else if (!others.includes(k)) say(`${at}: a ${l.shape} has no "${k}". It has: ${[...numbers, ...others].join(", ")}.`);
    }
    if (l.fill !== undefined && !(color(l.fill) || (Array.isArray(l.fill) && l.fill.length === 2 && l.fill.every((c) => c !== "none" && color(c))))) say(`${at}: fill must be a card colour (${E.TOKENS.join(", ")}), a hex colour such as #ffcf5a, "none", or two of them for a gradient.`);
    if (l.stroke !== undefined && !color(l.stroke)) say(`${at}: stroke must be one card colour or hex colour.`);
    if (l.move?.draw !== undefined && l.stroke === undefined) say(`${at}: draw draws a line, so the layer needs a stroke.`);
    if (l.shape === "path" && l.move?.d === undefined) path(`${at}: d`, l.d);
    if (l.follow !== undefined) path(`${at}: follow`, l.follow);
    if (l.shape === "text") {
      if (!text(l.text) || l.text.length > 80) say(`${at}: text is required, at most 80 characters.`);
      else for (const m of l.text.matchAll(/\{([^}]*)\}/g)) if (!names.has(m[1])) say(`${at}: {${m[1]}} is not one of the animation's texts, or {name}.`);
      const size = Number(l.size ?? 20);
      if (size * (390 - 36) < 9 * a.width) say(`${at}: text of size ${size} is smaller than 9 pixels on a phone. Make it at least ${Math.ceil((9 * a.width) / 354)}.`);
    }
    for (const [k, t] of Object.entries(l.move ?? {})) {
      const where = `${at}: move.${k}`;
      if (!moves.includes(k)) { say(`${at}: a ${l.shape} cannot move "${k}". It can: ${moves.join(", ")}.`); continue; }
      if (Array.isArray(t)) {
        if (t.length < 2 || t.length > LIMITS.keys) say(`${where} needs 2 to ${LIMITS.keys} moments.`);
        t.forEach((x, i) => {
          if (!Array.isArray(x) || !isNum(x[0]) || x[0] < 0 || x[0] > a.seconds) return say(`${where}: moment ${i + 1} must be [seconds, value, easing?], with seconds from 0 to ${a.seconds}.`);
          if (i && x[0] <= t[i - 1][0]) say(`${where}: the moments must be in order of time.`);
          if (k === "d") path(`${where} moment ${i + 1}`, x[1]);
          else if (!isNum(x[1])) say(`${where}: moment ${i + 1} needs a number.`);
          if (x[2] !== undefined && !E.EASE.includes(x[2])) say(`${where}: easing "${x[2]}" does not exist. There are: ${E.EASE.join(", ")}.`);
        });
        if (k === "d" && t.some((x) => !E.samePath(E.parsePath(String(t[0]?.[1])), E.parsePath(String(x?.[1]))))) say(`${where}: every path must have the same commands in the same order, so one can turn into the next.`);
      } else {
        const s = t as { spring?: unknown; wave?: unknown; every?: unknown; stiffness?: unknown; damping?: unknown; at?: unknown; phase?: unknown };
        const pair = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every(isNum);
        if (k === "d" || !t || typeof t !== "object" || !(pair(s.spring) || pair(s.wave))) say(`${where} must be a list of moments, {"spring": [from, to]} or {"wave": [low, high], "every": seconds}.`);
        else if (s.wave && (!isNum(s.every) || s.every < 0.4)) say(`${where}: a wave needs "every", at least 0.4 seconds.`);
        else if (s.wave && a.loop && Math.abs(a.seconds / Number(s.every) - Math.round(a.seconds / Number(s.every))) > 0.001) say(`${where}: the loop is ${a.seconds} seconds, so "every" must fit into it a whole number of times, or the wave jumps.`);
        else if ((s.stiffness !== undefined && !(isNum(s.stiffness) && s.stiffness >= 20 && s.stiffness <= 600)) || (s.damping !== undefined && !(isNum(s.damping) && s.damping >= 3 && s.damping <= 60))) say(`${where}: stiffness must be 20 to 600 and damping 3 to 60.`);
      }
    }
    if (l.repeat !== undefined) {
      const r = l.repeat;
      if (!Number.isInteger(r.count) || r.count < 2 || r.count > LIMITS.copies) say(`${at}: repeat.count must be 2 to ${LIMITS.copies}.`);
      for (const k of Object.keys(r)) if (!["count", "every", "dx", "dy", "seed", "wrap", "spread", "colors"].includes(k)) say(`${at}: repeat has no "${k}".`);
      for (const [k, v] of Object.entries(r.spread ?? {})) if ((k !== "delay" && !numbers.includes(k)) || !Array.isArray(v) || v.length !== 2 || !v.every(isNum)) say(`${at}: repeat.spread.${k} must be [least, most], for delay or a number the shape has.`);
      if (r.colors !== undefined && (!Array.isArray(r.colors) || !r.colors.every(color))) say(`${at}: repeat.colors must be a list of colours.`);
    }
    if (l.shape === "group") {
      if (!Array.isArray(l.layers) || !l.layers.length) say(`${at}: a group needs layers.`);
      else if (depth >= LIMITS.depth) say(`${at}: groups go at most ${LIMITS.depth} deep.`);
      else l.layers.forEach((x, i) => layer(x, `${at}.${i + 1}`, depth + 1));
    }
  };
  if (!Array.isArray(a.layers) || !a.layers.length) say("layers is required: the shapes, from back to front.");
  else a.layers.forEach((l, i) => layer(l, `layer ${i + 1}`, 1));
  if (total > LIMITS.layers) say(`${total} layers; at most ${LIMITS.layers}.`);
  return out.length ? out : drawnProblems(a);
}

const flat = (nodes: Node[], up = 1): { n: Node; seen: number }[] =>
  nodes.flatMap((n) => {
    const seen = up * Math.min(1, Math.max(0, Number(n.v.opacity ?? 1)));
    return n.shape === "group" ? flat(n.layers ?? [], seen) : [{ n, seen }];
  });

const every = (nodes: Node[]): number => nodes.reduce((n, x) => n + 1 + every(x.layers ?? []), 0);

type Seen = { look: string; seen: number; at: number[] };
/** The shapes in view, each with its look and where its points are in the whole picture, through every group it is in. */
function inView(a: Animation, nodes: Node[], m = [1, 0, 0, 1, 0, 0], up = 1): Seen[] {
  return nodes.flatMap((n) => {
    const v = n.v, r = (Number(v.rotate) * Math.PI) / 180, s = Number(v.scale ?? 1), sx = s * Number(v.scaleX ?? 1), sy = s * Number(v.scaleY ?? 1);
    const l = [Math.cos(r) * sx, Math.sin(r) * sx, -Math.sin(r) * sy, Math.cos(r) * sy, Number(v.x), Number(v.y)];
    const w = [m[0] * l[0] + m[2] * l[1], m[1] * l[0] + m[3] * l[1], m[0] * l[2] + m[2] * l[3], m[1] * l[2] + m[3] * l[3], m[0] * l[4] + m[2] * l[5] + m[4], m[1] * l[4] + m[3] * l[5] + m[5]];
    const seen = up * Math.min(1, Math.max(0, Number(v.opacity ?? 1)));
    if (n.shape === "group") return inView(a, n.layers ?? [], w, seen);
    const half = n.shape === "circle" ? [Number(v.r), Number(v.r)] : n.shape === "rect" ? [Number(v.w) / 2, Number(v.h) / 2] : [20, 10];
    const points = n.shape === "path" ? pathPoints(String(v.d)) : n.shape === "circle" ? [[0, 0], half] : [[-half[0], -half[1]], half];
    const at = points.flatMap(([x, y]) => [w[0] * x + w[2] * y + w[4], w[1] * x + w[3] * y + w[5]]);
    // A circle looks the same however it is turned: its middle and its size say where it is.
    if (n.shape === "circle") at.splice(2, 2, Math.hypot(w[0], w[1]) * half[0], Math.hypot(w[2], w[3]) * half[1]);
    const xs = n.shape === "circle" ? [at[0] - at[2], at[0] + at[2]] : at.filter((_, i) => i % 2 === 0), ys = n.shape === "circle" ? [at[1] - at[3], at[1] + at[3]] : at.filter((_, i) => i % 2 === 1);
    const out = n.shape !== "text" && (Math.max(...xs) <= 1 || Math.min(...xs) >= a.width - 1 || Math.max(...ys) <= 1 || Math.min(...ys) >= a.height - 1);
    if (out || seen < 0.05) return [];
    return [{ look: [n.shape, String(v.fill), String(v.stroke), n.text ?? "", Number(v.draw ?? 1).toFixed(1)].join("|"), seen, at }];
  });
}
const pathPoints = (d: string) => drawer.parsePath(d).flatMap((c) => Array.from({ length: (c.length - 1) / 2 }, (_, i) => [Number(c[1 + i * 2]), Number(c[2 + i * 2])]));

/** What only shows when it is drawn: too many shapes, a broken value, a jump in the loop, or flashing. */
function drawnProblems(a: Animation): string[] {
  const E = engine();
  const out: string[] = [];
  const fps = 30, frames = Math.round(a.seconds * fps), stage = a.width * a.height;
  const light = new Map<string, number[]>();
  let most = 0;
  const begun = Date.now();
  for (let f = 0; f <= frames; f++) {
    const t = f / fps, tree = E.frame(a, t), list = flat(tree);
    most = Math.max(most, every(tree));
    if (/NaN|undefined|Infinity/.test(E.svg(a, t))) return [`The picture at ${t.toFixed(2)} seconds has a broken value (NaN).`];
    for (const { n, seen } of list) {
      const s = Math.abs(Number(n.v.scale ?? 1));
      const area = n.shape === "rect" ? Number(n.v.w) * Number(n.v.h) * s * s : n.shape === "circle" ? Math.PI * (Number(n.v.r) * s) ** 2 : 0;
      // A small shape still counts when its copies blink together, so they are added up by layer.
      const layer = n.key.replace(/_\d+/g, "");
      const row = light.get(layer) ?? light.set(layer, new Array(frames + 1).fill(0)).get(layer)!;
      row[f] += (seen * Math.min(area, stage)) / stage;
    }
  }
  const ms = (Date.now() - begun) / (frames + 1);
  if (most >= E.MAX_NODES) out.push(`It draws ${E.MAX_NODES} shapes at once or more, counting groups and copies; keep it under that. Lower a repeat.count.`);
  if (ms > 12) out.push(`A frame takes ${ms.toFixed(0)} ms to draw here: too slow for a phone. Use fewer shapes.`);
  // WCAG 2.3.1: nothing large may flash more than three times in a second. A flash is a rise and a fall.
  for (const [key, row] of light) {
    const turns: number[] = [];
    let low = row[0], high = row[0], dir = 0;
    row.forEach((v, f) => {
      if (dir >= 0 && v > high) high = v;
      if (dir <= 0 && v < low) low = v;
      if (dir !== -1 && high - v > 0.1) { turns.push(f); dir = -1; low = v; }
      else if (dir !== 1 && v - low > 0.1) { turns.push(f); dir = 1; high = v; }
    });
    if (turns.some((f, i) => i >= 6 && f - turns[i - 6] <= fps)) {
      out.push(`Layer ${Number(/\d+/.exec(key)?.[0] ?? 0) + 1} flashes more than three times in a second over a large part of the picture, which can cause seizures. Slow it down.`);
      break;
    }
  }
  // A loop must end on the picture it began with. Copies may have changed places (a skyline that scrolls by one tile),
  // so what counts is that each shape in view at the start has its like at the end, and the other way round.
  if (a.loop) {
    const first = inView(a, E.frame(a, 0)), last = inView(a, E.frame(a, a.seconds));
    const like = (x: Seen, y: Seen) => x.look === y.look && Math.abs(x.seen - y.seen) < 0.05 && x.at.every((v, i) => Math.abs(v - y.at[i]) < 1.5);
    if (first.some((x) => !last.some((y) => like(x, y))) || last.some((y) => !first.some((x) => like(x, y)))) out.push("The loop jumps: the picture at the end is not the one it started with. End every track on the value it began with, move a repeated shape by exactly one step, fade a shape out before it starts over, or set loop to false.");
  }
  const still = flat(E.frame(a, a.still));
  if (!still.some((x) => x.seen > 0.3)) out.push(`still (${a.still} seconds) shows an empty picture. Pick a moment that tells the story: people who turned motion off see only that.`);
  return out;
}

/** Everything, for one folder. */
export function folderProblems(folder: string, pictures = true): string[] {
  const file = join(folder, "animation.json");
  if (!existsSync(file)) return ["animation.json is missing."];
  const problems = animationProblems(basename(resolve(folder)), readFileSync(file, "utf8"));
  for (const f of readdirSync(folder)) if (!["animation.json", "preview.png", "preview.gif"].includes(f)) problems.push(`${f} does not belong here. An animation is animation.json, preview.png and preview.gif: no code and no other files.`);
  if (pictures) for (const [f, max] of [["preview.png", LIMITS.picture], ["preview.gif", LIMITS.gif]] as const) {
    if (!existsSync(join(folder, f))) problems.push(`${f} is missing (make it with: npx tsx animations/preview.ts ${folder}).`);
    else if (statSync(join(folder, f)).size > max) problems.push(`${f} is ${statSync(join(folder, f)).size} bytes; at most ${max}.`);
  }
  return problems;
}

// ---- Run it: npx tsx animations/check-animation.ts <folder> [--no-pictures] ----
const target = process.argv[2];
if (target && /check-animation\.ts$/.test(process.argv[1] || "")) {
  const problems = folderProblems(target, !process.argv.includes("--no-pictures"));
  if (problems.length) {
    console.error(problems.map((p) => "✗ " + p).join("\n"));
    process.exit(1);
  }
  console.log("✓ " + basename(resolve(target)) + " follows the animation rules, and every frame of it draws.");
}
