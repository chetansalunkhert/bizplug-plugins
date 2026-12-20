// Checks an in-progress indicator the way BizPlug does. Usage, from the repository's root:
//   npx tsx progress/check-progress.ts progress/<id>.json
import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { PROGRESS_INDICATORS, progressProblems, type ProgressIndicator } from "../source/card-progress";

const file = process.argv[2];
if (!file) {
  console.error("usage: npx tsx progress/check-progress.ts progress/<id>.json");
  process.exit(1);
}
let item: ProgressIndicator;
try {
  item = JSON.parse(readFileSync(file, "utf8")) as ProgressIndicator;
} catch (e) {
  console.error("- " + file + " is not valid JSON: " + (e instanceof Error ? e.message : e));
  process.exit(1);
}
const problems = progressProblems(item);
const builtIn = PROGRESS_INDICATORS.find((p) => p.id === item.id);
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);
if (builtIn && JSON.stringify(sorted(builtIn)) !== JSON.stringify(sorted(item))) problems.push("id: " + item.id + " is one of the built-in indicators; choose another.");
if (basename(dirname(resolve(file))) === "progress" && basename(file) !== item.id + ".json") problems.push("The file must be named " + item.id + ".json, after its id.");
if (problems.length) {
  console.error(problems.map((p) => "- " + p).join("\n"));
  process.exit(1);
}
const moving = item.parts.filter((p) => p.motion).length;
console.log(item.name + " is ok. " + item.width + " by " + item.height + ", " + item.parts.length + (item.parts.length === 1 ? " shape, " : " shapes, ") + moving + " moving.");
