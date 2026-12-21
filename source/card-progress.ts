/**
 * In-progress indicators (plugin 0.166.0, `progressIndicators`): what a card shows while it waits for an answer. A
 * business picks one on the Look tab. An indicator is data only: a small drawing of circles, rectangles, arcs and
 * lines in the card's own colours, each with one named motion. It carries no code, no CSS, no text and no picture, so
 * one from the public repository (`progress/<id>.json`, card-progress-remote.ts) can put nothing else into a card.
 *
 * No indicator says how far along something is, because the card does not know: it only says that it is working.
 *
 * No imports: the public repository publishes this file as source/card-progress.ts, and its check runs it.
 */
export const PROGRESS_SHAPES = ["circle", "rect", "arc", "line"] as const;
export const PROGRESS_COLORS = ["a1", "a2", "text", "muted", "line"] as const;
export const PROGRESS_MOTIONS = ["spin", "orbit", "pulse", "fade", "bounce", "slide", "travel", "grow", "ripple", "trace"] as const;
/** What each motion does, for the guides. */
export const PROGRESS_MOTION_TEXT: Record<(typeof PROGRESS_MOTIONS)[number], string> = {
  spin: "turns around its own centre",
  orbit: "turns around the centre of the drawing",
  pulse: "shrinks and grows",
  fade: "dims and lights up",
  bounce: "jumps up by `by` and comes down",
  slide: "moves sideways by `by` and back",
  travel: "moves sideways by `by`, fading in and out, then starts again",
  grow: "stretches from a third of its height to its full height",
  ripple: "grows from its centre and fades away",
  trace: "a light runs along the outline (for `line`)",
};
export type ProgressMotion = { kind: (typeof PROGRESS_MOTIONS)[number]; /** One round, in milliseconds. */ ms: number; /** How far behind the others it runs, in milliseconds. */ delay?: number; /** How far it moves, for bounce, slide and travel. */ by?: number };
export type ProgressPart = {
  shape: (typeof PROGRESS_SHAPES)[number];
  color: (typeof PROGRESS_COLORS)[number];
  /** The centre of a circle or an arc; the top left corner of a rectangle. */
  x?: number;
  y?: number;
  r?: number;
  w?: number;
  h?: number;
  /** A rectangle's corner radius. */
  round?: number;
  /** An arc's start and length, in degrees from the right, clockwise. */
  from?: number;
  sweep?: number;
  /** A line's points: x1, y1, x2, y2 and so on. */
  points?: number[];
  /** The thickness of an outline. Needed for an arc and a line; a circle or a rectangle without it is filled. */
  stroke?: number;
  motion?: ProgressMotion;
};
export type ProgressIndicator = {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  authorUrl?: string;
  github?: string;
  width: number;
  height: number;
  /** Also the thin moving line along the top of the card. */
  bar?: boolean;
  parts: ProgressPart[];
};

export const PROGRESS_URL = "https://github.com/msg2ai/bizplug-plugins/blob/main/PROGRESS.md";
/** The card's standard indicator: what a business has until it picks another. */
export const DEFAULT_PROGRESS = "dots";
export const PROGRESS_ID = /^[a-z][a-z-]{1,23}$/;
export const PROGRESS_LIMITS = { width: [16, 160], height: [12, 48], parts: 16, points: 24, ms: [500, 6000] } as const;

const own = { version: "1.0.0", author: "BizPlug" };
const around = (n: number, f: (i: number) => ProgressPart) => Array.from({ length: n }, (_, i) => f(i));

export const PROGRESS_INDICATORS: ProgressIndicator[] = [
  { id: DEFAULT_PROGRESS, name: "Dots", ...own, description: "Three dots that hop one after another, with a thin line along the top. The card's standard.", width: 33, height: 18, bar: true, parts: around(3, (i) => ({ shape: "circle", color: i === 2 ? "a2" : "a1", x: 4 + i * 12.5, y: 12, r: 3.5, motion: { kind: "bounce", ms: 1000, delay: i * 150, by: 6 } })) },
  { id: "ring", name: "Ring", ...own, description: "A quarter turn of light going round a ring. Quiet and familiar: it suits any business.", width: 28, height: 28, parts: [
    { shape: "arc", color: "line", x: 14, y: 14, r: 11, from: 0, sweep: 360, stroke: 4 },
    { shape: "arc", color: "a1", x: 14, y: 14, r: 11, from: 270, sweep: 100, stroke: 4, motion: { kind: "spin", ms: 900 } },
  ] },
  { id: "track", name: "Track", ...own, description: "A bar that slides from side to side in its track. For people who expect a progress bar.", width: 112, height: 12, parts: [
    { shape: "rect", color: "line", x: 0, y: 3, w: 112, h: 6, round: 3 },
    { shape: "rect", color: "a1", x: 0, y: 3, w: 38, h: 6, round: 3, motion: { kind: "slide", ms: 1700, by: 74 } },
  ] },
  { id: "equaliser", name: "Equaliser", ...own, description: "Five bars that rise and fall like music. Lively: events, venues, studios and radio.", width: 44, height: 26, parts: around(5, (i) => ({ shape: "rect", color: i % 2 ? "a2" : "a1", x: 1 + i * 9, y: 2, w: 6, h: 22, round: 3, motion: { kind: "grow", ms: 1000, delay: [0, 300, 600, 150, 450][i] } })) },
  { id: "orbit", name: "Orbit", ...own, description: "Two small moons around a centre, at their own pace. For science, technology and startups.", width: 36, height: 36, parts: [
    { shape: "arc", color: "line", x: 18, y: 18, r: 14, from: 0, sweep: 360, stroke: 1.5 },
    { shape: "circle", color: "a1", x: 18, y: 18, r: 5 },
    { shape: "circle", color: "a2", x: 32, y: 18, r: 3, motion: { kind: "orbit", ms: 1400 } },
    { shape: "circle", color: "text", x: 18, y: 8, r: 2, motion: { kind: "orbit", ms: 2400 } },
  ] },
  { id: "ripple", name: "Ripple", ...own, description: "Rings that spread from a point and fade, like a drop in water. Calm: spas, clinics and stays.", width: 36, height: 36, parts: [
    { shape: "circle", color: "a1", x: 18, y: 18, r: 3.5 },
    { shape: "circle", color: "a1", x: 18, y: 18, r: 16, stroke: 2, motion: { kind: "ripple", ms: 2000 } },
    { shape: "circle", color: "a2", x: 18, y: 18, r: 16, stroke: 2, motion: { kind: "ripple", ms: 2000, delay: 1000 } },
  ] },
  { id: "heartbeat", name: "Heartbeat", ...own, description: "A light that runs along a pulse line. For health, fitness and live services.", width: 96, height: 28, parts: [
    { shape: "line", color: "line", points: [2, 14, 28, 14, 35, 5, 45, 24, 54, 9, 60, 14, 94, 14], stroke: 2.5 },
    { shape: "line", color: "a1", points: [2, 14, 28, 14, 35, 5, 45, 24, 54, 9, 60, 14, 94, 14], stroke: 2.5, motion: { kind: "trace", ms: 1600 } },
  ] },
  { id: "tiles", name: "Tiles", ...own, description: "Four tiles that light up in turn, round the clock. Tidy: shops, property and offices.", width: 28, height: 28, parts: around(4, (i) => ({ shape: "rect", color: i % 2 ? "a2" : "a1", x: i === 1 || i === 2 ? 15 : 1, y: i > 1 ? 15 : 1, w: 12, h: 12, round: 3, motion: { kind: "fade", ms: 1200, delay: i * 300 } })) },
  { id: "convoy", name: "Convoy", ...own, description: "Small bars that pass by one after another. For delivery, travel, transport and trades.", width: 104, height: 16, parts: [
    { shape: "rect", color: "line", x: 0, y: 13, w: 104, h: 2, round: 1 },
    ...around(3, (i): ProgressPart => ({ shape: "rect", color: i === 1 ? "a2" : "a1", x: 0, y: 3, w: 16, h: 8, round: 2.5, motion: { kind: "travel", ms: 2400, delay: i * 800, by: 88 } })),
  ] },
  { id: "skeleton", name: "Skeleton", ...own, description: "Grey shapes of a picture and three lines of text, dimming in turn. For cards that mostly show lists.", width: 112, height: 36, parts: [
    { shape: "rect", color: "muted", x: 0, y: 0, w: 36, h: 36, round: 7, motion: { kind: "fade", ms: 1800 } },
    ...[64, 64, 40].map((w, i): ProgressPart => ({ shape: "rect", color: "muted", x: 46, y: 2 + i * 12, w, h: 7, round: 3.5, motion: { kind: "fade", ms: 1800, delay: 150 + i * 150 } })),
  ] },
];

const num = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const KEYS = {
  top: ["id", "name", "version", "description", "author", "authorUrl", "github", "width", "height", "bar", "parts"],
  circle: ["x", "y", "r", "stroke"],
  rect: ["x", "y", "w", "h", "round", "stroke"],
  arc: ["x", "y", "r", "from", "sweep", "stroke"],
  line: ["points", "stroke"],
  motion: ["kind", "ms", "delay", "by"],
};

/** What is wrong with an indicator, or an empty list. */
export function progressProblems(value: unknown): string[] {
  const out: string[] = [];
  const p = value as ProgressIndicator;
  if (!p || typeof p !== "object" || Array.isArray(p)) return ["An indicator is one JSON object."];
  for (const k of Object.keys(p)) if (!KEYS.top.includes(k)) out.push(`"${k}" is not a field of an indicator.`);
  if (!PROGRESS_ID.test(String(p.id ?? ""))) out.push("id: 2 to 24 lower-case letters or hyphens, starting with a letter.");
  const text = (k: "name" | "description" | "author", max: number) => {
    if (typeof p[k] !== "string" || !p[k].trim() || p[k].length > max) out.push(`${k}: needed, up to ${max} characters.`);
  };
  text("name", 24);
  text("description", 160);
  text("author", 60);
  if (!/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/.test(String(p.version ?? ""))) out.push("version: three numbers with dots, such as 1.0.0.");
  if (p.authorUrl !== undefined && !/^https:\/\/[^\s"'<>]{1,200}$/.test(String(p.authorUrl))) out.push("authorUrl: an https address.");
  if (p.github !== undefined && !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(String(p.github))) out.push("github: a GitHub username, without @ or a link.");
  const L = PROGRESS_LIMITS;
  if (!num(p.width, L.width[0], L.width[1])) out.push(`width: ${L.width[0]} to ${L.width[1]}.`);
  if (!num(p.height, L.height[0], L.height[1])) out.push(`height: ${L.height[0]} to ${L.height[1]}.`);
  if (p.bar !== undefined && typeof p.bar !== "boolean") out.push("bar: true or false.");
  if (!Array.isArray(p.parts) || !p.parts.length || p.parts.length > L.parts) return [...out, `parts: 1 to ${L.parts} shapes.`];
  if (out.some((x) => /^(width|height):/.test(x))) return out;
  p.parts.forEach((q, i) => {
    const at = `parts[${i}]`;
    if (!q || typeof q !== "object" || !PROGRESS_SHAPES.includes(q.shape)) return out.push(`${at}: shape is one of ${PROGRESS_SHAPES.join(", ")}.`);
    for (const k of Object.keys(q)) if (!["shape", "color", "motion", ...KEYS[q.shape]].includes(k)) out.push(`${at}: "${k}" is not a field of a ${q.shape}.`);
    if (!PROGRESS_COLORS.includes(q.color)) out.push(`${at}: color is one of ${PROGRESS_COLORS.join(", ")}.`);
    if (q.stroke !== undefined || q.shape === "arc" || q.shape === "line") if (!num(q.stroke, 0.5, 12)) out.push(`${at}: stroke: .5 to 12${q.shape === "arc" || q.shape === "line" ? ", needed for this shape" : ""}.`);
    // Everything is drawn inside the canvas, so an indicator never covers the card around it.
    const inside = (x1: number, y1: number, x2: number, y2: number) => {
      if (x1 < -0.01 || y1 < -0.01 || x2 > p.width + 0.01 || y2 > p.height + 0.01) out.push(`${at}: goes outside the ${p.width} by ${p.height} drawing.`);
    };
    const half = num(q.stroke, 0.5, 12) ? q.stroke / 2 : 0;
    if (q.shape === "circle" || q.shape === "arc") {
      if (!num(q.x, 0, 160) || !num(q.y, 0, 48) || !num(q.r, 0.5, 80)) out.push(`${at}: needs numbers x, y and r.`);
      else inside(q.x - q.r - half, q.y - q.r - half, q.x + q.r + half, q.y + q.r + half);
      if (q.shape === "arc" && (!num(q.from, 0, 360) || !num(q.sweep, 5, 360))) out.push(`${at}: from is 0 to 360 and sweep is 5 to 360 degrees.`);
    } else if (q.shape === "rect") {
      if (!num(q.x, 0, 160) || !num(q.y, 0, 48) || !num(q.w, 0.5, 160) || !num(q.h, 0.5, 48)) out.push(`${at}: needs numbers x, y, w and h.`);
      else inside(q.x - half, q.y - half, q.x + q.w + half, q.y + q.h + half);
      if (q.round !== undefined && !num(q.round, 0, 24)) out.push(`${at}: round: 0 to 24.`);
    } else if (!Array.isArray(q.points) || q.points.length < 4 || q.points.length > L.points || q.points.length % 2 || !q.points.every((n) => num(n, 0, 160))) out.push(`${at}: points: 2 to ${L.points / 2} pairs of x and y.`);
    else {
      const xs = q.points.filter((_, k) => k % 2 === 0), ys = q.points.filter((_, k) => k % 2 === 1);
      inside(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    }
    const m = q.motion;
    if (m === undefined) return;
    if (!m || typeof m !== "object" || !PROGRESS_MOTIONS.includes(m.kind)) return out.push(`${at}: motion.kind is one of ${PROGRESS_MOTIONS.join(", ")}.`);
    for (const k of Object.keys(m)) if (!KEYS.motion.includes(k)) out.push(`${at}: "${k}" is not a field of a motion.`);
    // Half a second a round at the least: nothing in a card may flash more than three times a second (WCAG 2.3.1).
    if (!num(m.ms, L.ms[0], L.ms[1])) out.push(`${at}: motion.ms: ${L.ms[0]} to ${L.ms[1]}.`);
    if (m.delay !== undefined && !num(m.delay, 0, L.ms[1])) out.push(`${at}: motion.delay: 0 to ${L.ms[1]}.`);
    const moves = m.kind === "bounce" || m.kind === "slide" || m.kind === "travel";
    if (moves && !num(m.by, 1, 160)) out.push(`${at}: ${m.kind} needs motion.by, how far it moves.`);
    if (!moves && m.by !== undefined) out.push(`${at}: motion.by is only for bounce, slide and travel.`);
    if (moves && num(m.by, 1, 160)) {
      if (m.kind === "bounce") {
        const top = q.shape === "rect" ? (q.y ?? 0) : q.shape === "line" ? Math.min(...(q.points ?? [0]).filter((_, k) => k % 2 === 1)) : (q.y ?? 0) - (q.r ?? 0);
        if (top - half - m.by < -0.01) out.push(`${at}: jumps out of the top of the drawing.`);
      } else {
        const right = q.shape === "rect" ? (q.x ?? 0) + (q.w ?? 0) : q.shape === "line" ? Math.max(...(q.points ?? [0]).filter((_, k) => k % 2 === 0)) : (q.x ?? 0) + (q.r ?? 0);
        if (right + half + m.by > p.width + 0.01) out.push(`${at}: moves out of the right of the drawing.`);
      }
    }
    if (m.kind === "trace" && q.shape !== "line") out.push(`${at}: trace is for a line.`);
  });
  if (!p.parts.some((q) => q?.motion)) out.push("parts: at least one shape must move, or nobody sees that the card is working.");
  return out;
}

/** The problems of a list, each with its indicator's id, with an id used twice. */
export function progressListProblems(list: ProgressIndicator[] = PROGRESS_INDICATORS): string[] {
  const seen = new Set<string>();
  return list.flatMap((p) => {
    const twice = seen.has(p.id) ? [`${p.id}: this id is used twice.`] : [];
    seen.add(p.id);
    return [...twice, ...progressProblems(p).map((x) => `${p.id}: ${x}`)];
  });
}

/** One shape as it is drawn: an SVG element's name, its attributes and its motion. Only numbers and fixed words. */
export type ProgressShape = { t: "circle" | "rect" | "polyline"; c: ProgressPart["color"]; s?: number; a: Record<string, number | string>; m?: [kind: string, ms: number, delay: number, by: number] };
export type ProgressDrawing = { id: string; w: number; h: number; bar: boolean; parts: ProgressShape[] };

/** An indicator (one that passed progressProblems) as the card and the previews draw it. */
export function progressDrawing(p: ProgressIndicator): ProgressDrawing {
  return {
    id: p.id,
    w: p.width,
    h: p.height,
    bar: p.bar === true,
    parts: p.parts.map((q): ProgressShape => {
      const a: Record<string, number | string> =
        q.shape === "rect"
          ? { x: q.x!, y: q.y!, width: q.w!, height: q.h!, rx: q.round ?? 0 }
          : q.shape === "line"
            ? { points: q.points!.map(Number).join(" "), ...(q.motion?.kind === "trace" ? { pathLength: 100, "stroke-dasharray": "28 72" } : {}) }
            : { cx: q.x!, cy: q.y!, r: q.r!, ...(q.shape === "arc" ? { pathLength: 360, "stroke-dasharray": `${q.sweep} ${360 - q.sweep!}`, "stroke-dashoffset": -q.from! } : {}) };
      return { t: q.shape === "rect" ? "rect" : q.shape === "line" ? "polyline" : "circle", c: q.color, ...(q.stroke ? { s: q.stroke } : {}), a, ...(q.motion ? { m: [q.motion.kind, q.motion.ms, (q.motion.delay ?? 0) % q.motion.ms, q.motion.by ?? 0] } : {}) };
    }),
  };
}

/** The motions, for the card (widgets/plugin-widget.ts), the portal and the repository's preview page. */
export const PROGRESS_CSS = [
  ".prg{display:block;overflow:visible}.prg *{transform-box:fill-box;transform-origin:center;animation:0s linear infinite}",
  ...PROGRESS_MOTIONS.map((m) => `.prg .prg-${m}{animation-name:prg-${m}${["pulse", "fade", "bounce", "slide", "grow"].includes(m) ? ";animation-timing-function:ease-in-out" : m === "ripple" ? ";animation-timing-function:ease-out" : ""}}`),
  ".prg .prg-orbit{transform-box:view-box}",
  "@keyframes prg-spin{to{transform:rotate(360deg)}}@keyframes prg-orbit{to{transform:rotate(360deg)}}",
  "@keyframes prg-pulse{0%,100%{transform:scale(.55);opacity:.5}50%{transform:none;opacity:1}}@keyframes prg-fade{0%,100%{opacity:1}50%{opacity:.18}}",
  "@keyframes prg-bounce{0%,70%,100%{transform:none}35%{transform:translateY(calc(var(--pb)*-1))}}@keyframes prg-slide{0%,100%{transform:none}50%{transform:translateX(var(--pb))}}",
  "@keyframes prg-travel{0%{transform:none;opacity:0}18%,82%{opacity:1}100%{transform:translateX(var(--pb));opacity:0}}@keyframes prg-grow{0%,100%{transform:scaleY(.33)}50%{transform:none}}",
  "@keyframes prg-ripple{0%{transform:scale(.15);opacity:1}100%{transform:none;opacity:0}}@keyframes prg-trace{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}",
  "@media (prefers-reduced-motion:reduce){.prg *{animation:none!important}}",
].join("");

const COLOR_VAR: Record<ProgressPart["color"], string> = { a1: "var(--a1)", a2: "var(--a2)", text: "var(--fg)", muted: "var(--muted)", line: "var(--line)" };

/** The drawing as SVG text, for the portal and the preview page. The card builds the same elements itself (`progressMark`). */
export function progressSvg(p: ProgressIndicator): string {
  const d = progressDrawing(p);
  const parts = d.parts.map((s) => {
    const paint = s.s ? `fill="none" stroke="${COLOR_VAR[s.c]}" stroke-width="${s.s}" stroke-linecap="round" stroke-linejoin="round"` : `fill="${COLOR_VAR[s.c]}"`;
    // A delay is a head start taken away, so every part moves from the first moment.
    const move = s.m ? ` class="prg-${s.m[0]}" style="animation-duration:${s.m[1]}ms;animation-delay:${s.m[2] - s.m[1]}ms;--pb:${s.m[3]}px"` : "";
    return `<${s.t} ${Object.entries(s.a).map(([k, v]) => `${k}="${v}"`).join(" ")} ${paint}${move}/>`;
  });
  return `<svg class="prg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}" aria-hidden="true">${parts.join("")}</svg>`;
}
