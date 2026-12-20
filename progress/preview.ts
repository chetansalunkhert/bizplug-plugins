// Writes one page where your in-progress indicator moves next to the others, in three sets of card colours and on a
// light card. Usage, from the repository's root:
//   npx tsx progress/preview.ts progress/<id>.json     (without a file: the ones in this folder)
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROGRESS_CSS, progressProblems, progressSvg, type ProgressIndicator } from "../source/card-progress";

const read = (f: string) => JSON.parse(readFileSync(f, "utf8")) as ProgressIndicator;
const file = process.argv[2];
const mine = file ? read(file) : null;
const problems = mine ? progressProblems(mine) : [];
if (problems.length) {
  console.error(problems.map((p) => "- " + p).join("\n"));
  process.exit(1);
}
const all = readdirSync("progress").filter((f) => f.endsWith(".json")).map((f) => read(join("progress", f))).filter((p) => !progressProblems(p).length && p.id !== mine?.id);
const text = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
const looks: [string, string][] = [
  ["Standard", "--a1:#e8ebf3;--a2:#b9c2d8;--bg:#0f1320;--fg:#f3f5fb;--muted:#a9b1c6;--line:rgba(255,255,255,.16)"],
  ["Ocean", "--a1:#7dd3fc;--a2:#5eead4;--bg:#0b1a24;--fg:#f3f5fb;--muted:#a9b1c6;--line:rgba(255,255,255,.16)"],
  ["Sunset", "--a1:#fdba74;--a2:#f9a8d4;--bg:#1f1018;--fg:#f3f5fb;--muted:#a9b1c6;--line:rgba(255,255,255,.16)"],
  ["Light card", "--a1:#0369a1;--a2:#0f766e;--bg:#ffffff;--fg:#0f1320;--muted:#5b647a;--line:rgba(15,19,32,.16)"],
];
const row = (p: ProgressIndicator) => "<h2>" + text(p.name) + "</h2><p>" + text(p.description) + "</p><div class=row>" + looks.map(([n, v]) => '<figure style="' + v + '"><span class=pill>' + progressSvg(p) + "</span><figcaption>" + n + "</figcaption></figure>").join("") + "</div>";
const page = '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>In-progress indicators</title><style>body{font:15px/1.5 system-ui;margin:32px auto;max-width:900px;padding:0 16px;background:#fff;color:#0f1320}h2{margin:28px 0 0}p{margin:4px 0 12px}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}figure{margin:0;padding:28px 12px 10px;border-radius:14px;background:var(--bg);color:var(--fg);border:1px solid #d5d9e3;text-align:center}.pill{display:inline-flex;padding:9px 13px;border-radius:999px;border:1px solid var(--line)}figcaption{margin-top:18px;font-size:12px;color:var(--muted)}' + PROGRESS_CSS + "</style><h1>In-progress indicators</h1>" + (mine ? row(mine) + "<hr>" : "") + all.map(row).join("");
const out = join(tmpdir(), "bizplug-progress-preview");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "index.html"), page);
console.log(join(out, "index.html"));
