/** Reading an animation folder, and the page the playground and the pictures show it in. */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

export type Track = [number, number | string, string?][] | { spring: [number, number]; at?: number; stiffness?: number; damping?: number } | { wave: [number, number]; every: number; phase?: number };
export type Layer = {
  shape: string;
  layers?: Layer[];
  move?: Record<string, Track>;
  repeat?: { count: number; every?: number; dx?: number; dy?: number; seed?: number; wrap?: boolean; spread?: Record<string, [number, number]>; colors?: string[] };
  [k: string]: unknown;
};
export type Animation = {
  id: string;
  name: string;
  version: string;
  author: { name: string; url?: string; github?: string };
  summary: string;
  suits: string;
  fits: string[];
  alt: string;
  width: number;
  height: number;
  seconds: number;
  loop: boolean;
  still: number;
  texts?: Record<string, { label: string; value: string; max: number }>;
  layers: Layer[];
};
export type Node = { key: string; shape: string; v: Record<string, number | string | string[] | boolean | undefined>; text?: string; layers?: Node[] };
export type Options = { texts?: Record<string, string>; name?: string; id?: string; mark?: (n: Node) => string };
export type Engine = {
  svg(a: Animation, t: number, o?: Options): string;
  frame(a: Animation, t: number, o?: Options): Node[];
  parsePath(d: string): (string | number)[][];
  samePath(a: unknown, b: unknown): boolean;
  EASE: string[];
  TOKENS: string[];
  MAX_NODES: number;
};

const here = dirname(fileURLToPath(import.meta.url));
export const ENGINE_JS = readFileSync(join(here, "engine.js"), "utf8");

/** The engine, run in a context of its own: it needs nothing of the page to draw. */
export function engine(): Engine {
  const box: { BizPlugAnimation?: Engine } = {};
  vm.runInNewContext(ENGINE_JS, box);
  return box.BizPlugAnimation!;
}

export function read(folder: string): Animation | null {
  const f = join(folder, "animation.json");
  try {
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as Animation) : null;
  } catch {
    return null;
  }
}

/** JSON for a <script>: no "<" that could close the tag. */
export const js = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

export type Colors = { a1: string; a2: string; ink: string; bg: string };
const STANDARD: Colors = { a1: "#67e8f9", a2: "#60a5fa", ink: "#0f1320", bg: "#0f1320" };
/** The card's colour tokens for a theme, dark or light (the same names as in the card). */
export function tokens(mode: "dark" | "light", c: Colors = STANDARD): string {
  const light = mode === "light";
  return `:root{--a1:${c.a1};--a2:${c.a2};--ink:${c.ink};--bg:${light ? "#ffffff" : c.bg};--fg:${light ? "#0f1320" : "#f3f5fb"};--muted:${light ? "#5b6275" : "#a3aabd"};--card:${light ? "#f5f7fb" : "rgba(255,255,255,.05)"};--card2:${light ? "#eaedf5" : "rgba(255,255,255,.09)"};--line:${light ? "rgba(15,19,32,.1)" : "rgba(255,255,255,.1)"}}
*{box-sizing:border-box;margin:0}body{background:var(--bg);color:var(--fg);font:15px/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}`;
}
