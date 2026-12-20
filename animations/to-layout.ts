// Puts an animation in a menu layout, so it plays on a real plugin today: the layout's check, review and listing in the
// BizPlug marketplace are the ones every layout has (LAYOUTS.md). From the repository's root:
//
//   npx tsx animations/to-layout.ts animations/lights-on community/layouts/<your-layout> --author "Your name"
//
// A new folder gets a whole working layout: the animation above a menu of the business's options. In a layout you made
// this way, running it again replaces only the animation, between its two marks, and leaves the rest of your work alone.
//
// A layout may not run code, so the animation becomes SVG and CSS keyframes. Those can move, turn, grow, fade and draw
// lines. A path that changes shape, a text that types itself and a number that counts up stand still: it says so.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { animationProblems } from "./check-animation";
import { engine, read, type Animation, type Layer, type Node } from "./files";

type Pose = number[]; // x, y, rotate, scaleX, scaleY, opacity, dash offset, width, height, radius
/** How far off a value may be before it shows: two thirds of a pixel, a degree, a hundredth of its size. */
const CLOSE = [0.7, 0.7, 1, 0.012, 0.012, 0.03, 0.012, 1, 1, 1];
const LIMITS = { css: 16_000, js: 24_000 };
/** A shape that starts over somewhere else (rain, a passing cloud) must be there at once, not slide back. */
const leaps = (p: Pose[], i: number) => i + 1 < p.length && [0, 1].some((k) => {
  const step = (j: number) => (j > 0 && j < p.length ? Math.abs(p[j][k] - p[j - 1][k]) : 0);
  return step(i + 1) > 40 && step(i + 1) > 4 * Math.max(step(i), step(i + 2));
});
const round = (v: number, n = 100) => Math.round(v * n) / n;

const pose = (n: Node): Pose => {
  const v = n.v, s = Number(v.scale ?? 1);
  return [Number(v.x), Number(v.y), Number(v.rotate), s * Number(v.scaleX ?? 1), s * Number(v.scaleY ?? 1), Math.min(1, Math.max(0, Number(v.opacity))), 1 - Math.min(1, Math.max(0, Number(v.draw ?? 1))), Math.max(0, Number(v.w ?? 0)), Math.max(0, Number(v.h ?? 0)), n.shape === "circle" ? Math.max(0, Number(v.r ?? 0)) : 0];
};
/** The fewest moments that still follow the movement, so a layout stays small. */
function thin(p: Pose[], loose: number): number[] {
  const keep = new Set([0, p.length - 1]);
  const cut = (a: number, b: number) => {
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) p[i].forEach((v, k) => {
      const off = Math.abs(v - (p[a][k] + ((p[b][k] - p[a][k]) * (i - a)) / (b - a))) / CLOSE[k];
      if (off > worst) { worst = off; at = i; }
    });
    if (worst > loose) { keep.add(at); cut(a, at); cut(at, b); }
  };
  const ends = [0, ...p.flatMap((_, i) => (leaps(p, i) ? [i, i + 1] : [])), p.length - 1];
  ends.forEach((e, i) => { keep.add(e); if (i) cut(ends[i - 1], e); });
  return [...keep].sort((x, y) => x - y);
}
const all = (nodes: Node[]): Node[] => nodes.flatMap((n) => [n, ...all(n.layers ?? [])]);

/** The animation as a layout's SVG (an expression that gives its HTML) and CSS. */
export function compile(a: Animation, id: string, loose = 1): { js: string; css: string; still: string[] } {
  const E = engine(), frames = 100; // one moment per percent: a layout's keyframes are whole percents
  const tracks = new Map<string, Pose[]>();
  for (let f = 0; f <= frames; f++) for (const n of all(E.frame(a, (f / frames) * a.seconds))) (tracks.get(n.key) ?? tracks.set(n.key, []).get(n.key)!).push(pose(n));
  const scope = `.lay-${id}`, names = new Map<string, string>(), same = new Map<string, string>();
  let css = "";
  for (const [key, p] of tracks) {
    const moves = (from: number, to: number) => p.some((x) => x.slice(from, to).some((v, k) => Math.abs(v - p[0][from + k]) > CLOSE[from + k] / 4));
    const turn = moves(0, 5), fade = moves(5, 6), line = moves(6, 7), wide = moves(7, 8), tall = moves(8, 9), big = moves(9, 10);
    if (!turn && !fade && !line && !wide && !tall && !big) continue;
    const steps = thin(p, loose).map((i) => {
      const [x, y, r, sx, sy, o, d, w, h, c] = p[i];
      const t = turn ? `transform:translate(${round(x, 10)}px,${round(y, 10)}px)${moves(2, 3) || r ? ` rotate(${round(r, 10)}deg)` : ""}${moves(3, 5) || sx !== 1 || sy !== 1 ? ` scale(${round(sx)},${round(sy)})` : ""}` : "";
      return `${i}%{${[t, fade ? `opacity:${round(o)}` : "", line ? `stroke-dashoffset:${round(d)}` : "", wide ? `x:${round(-w / 2, 10)}px;width:${round(w, 10)}px` : "", tall ? `y:${round(-h / 2, 10)}px;height:${round(h, 10)}px` : "", big ? `r:${round(c, 10)}px` : "", leaps(p, i) ? "animation-timing-function:step-end" : ""].filter(Boolean).join(";")}}`;
    }).join("");
    // Copies that move the same way share one set of keyframes.
    const had = same.get(steps);
    if (had) { names.set(key, had); continue; }
    const cls = "ani" + same.size;
    same.set(steps, cls);
    names.set(key, cls);
    css += `@keyframes lay-${id}-${cls}{${steps}}\n${scope} .${cls}{animation-name:lay-${id}-${cls}}\n`;
  }
  css = `${scope} [class^=ani]{animation:${a.seconds}s linear ${a.loop ? "infinite" : "both"}}\n${css}@media (prefers-reduced-motion:reduce){${scope} [class^=ani]{animation:none}}\n`;
  const NAME = "BUSINESSNAME";
  const svg = E.svg(a, a.still, { name: NAME, id, mark: (n) => (names.has(n.key) ? ` class="${names.get(n.key)}"` : "") });
  const still = new Set<string>();
  const look = (l: Layer) => {
    if (l.move?.d) still.add("a path that changes shape");
    if (l.move?.type) still.add("a text that types itself");
    if (l.move?.count) still.add("a number that counts up");
    if (l.move?.size || l.move?.width || l.move?.radius) still.add("the size of a text, or the thickness or roundness of a line or box");
    l.layers?.forEach(look);
  };
  a.layers.forEach(look);
  return { js: svg.split(NAME).map((s) => JSON.stringify(s)).join(" + ctx.h(ctx.business.name) + "), css, still: [...still] };
}

const START = "/* animation: made by to-layout.ts, run it again to change it */", END = "/* animation ends */";
const between = (old: string, part: string) => {
  const s = old.indexOf(START), e = old.indexOf(END);
  return s < 0 || e < s ? null : old.slice(0, s) + part + old.slice(e + END.length);
};

const [from, to] = process.argv.slice(2);
if (/to-layout\.ts$/.test(process.argv[1] || "")) {
  const stop = (m: string): never => { console.error(m); process.exit(1); };
  const a = from ? read(from) : null;
  if (!a || !to || to.startsWith("--")) stop('usage: npx tsx animations/to-layout.ts <animation folder> <layout folder> [--author "Your name"]');
  const doc = a as Animation, id = basename(resolve(to));
  if (!/^[a-z][a-z0-9-]{1,30}$/.test(id)) stop(`The layout's folder name "${id}" is its id: lower-case letters, digits and hyphens.`);
  const bad = animationProblems(basename(resolve(from)), readFileSync(join(from, "animation.json"), "utf8"));
  if (bad.length) stop(bad.map((p) => "✗ " + p).join("\n"));
  const heavy = (m: { css: string; js: string }) => m.css.length > LIMITS.css - 1300 || m.js.length > LIMITS.js - 800;
  // A busy animation is followed a little less closely, until it fits.
  let made = compile(doc, id);
  for (const loose of [2, 3, 5]) if (heavy(made)) made = compile(doc, id, loose);
  if (heavy(made)) stop(`✗ ${doc.name} moves too much for a menu layout: ${made.css.length} characters of CSS and ${made.js.length} of SVG, and a layout may have ${LIMITS.css} and ${LIMITS.js} in all. Use fewer copies (repeat.count) or fewer moments. Nothing was written.`);
  const js = `${START}\n  var animation = ${made.js};\n  ${END}`, css = `${START}\n${made.css}${END}`;
  const file = (f: string) => join(to, f);
  if (existsSync(file("layout.js"))) {
    const j = between(readFileSync(file("layout.js"), "utf8"), js), c = between(readFileSync(file("layout.css"), "utf8"), css);
    if (j === null || c === null) stop(`${to} is a layout that to-layout.ts did not make. Use a new folder, then copy what you want across.`);
    writeFileSync(file("layout.js"), j!);
    writeFileSync(file("layout.css"), c!);
  } else {
    const author = process.argv.includes("--author") ? process.argv[process.argv.indexOf("--author") + 1] : "Your name";
    mkdirSync(to, { recursive: true });
    writeFileSync(file("layout.json"), JSON.stringify({ id, name: doc.name, version: "1.0.0", author: { name: author }, summary: `${doc.summary} Your options are under it.`, suits: doc.suits }, null, 2) + "\n");
    writeFileSync(file("layout.js"), `function render(ctx) {
  ${js}
  var h = ctx.h;
  return '<div class="scene">' + animation + '</div><div class="list">' + ctx.options.map(function (o) {
    return '<button class="' + (o.start ? "opt first" : "opt") + '" data-open="' + o.index + '">' + o.icon + "<span><b>" + h(o.title) + "</b><small>" + h(o.description) + "</small></span></button>";
  }).join("") + "</div>";
}
`);
    writeFileSync(file("layout.css"), [".scene{border-radius:16px;overflow:hidden;background:var(--card);margin-bottom:12px}", ".list{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px}", ".opt{display:flex;gap:12px;align-items:center;min-height:56px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--fg);text-align:left;font:inherit;cursor:pointer}", ".opt:hover{background:var(--card2)}", ".opt:focus-visible{outline:2px solid var(--a2);outline-offset:2px}", ".opt.first{grid-column:1/-1;background:linear-gradient(135deg,var(--a1),var(--a2));color:var(--ink);border:0}", ".opt svg{width:22px;height:22px;flex:none}", ".opt b{display:block}", ".opt small{display:block;opacity:.8}"].map((r) => `.lay-${id} ${r}`).join("\n") + "\n" + css + "\n");
  }
  if (made.still.length) console.log(`! In a layout this stands still: ${made.still.join(", ")}.`);
  console.log(`✓ ${to}: ${readFileSync(file("layout.css"), "utf8").length} characters of CSS (at most 16000), ${readFileSync(file("layout.js"), "utf8").length} of JavaScript (at most 24000).
Next: npx tsx layouts/preview.ts ${to}, take the two pictures, then npx tsx layouts/check-layout.ts ${to}`);
}
