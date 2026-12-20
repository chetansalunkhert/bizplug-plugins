// The playground: see an animation move on your own computer, in every card theme, dark and light, on a computer and a
// phone, with your own words, at any speed, and as people see it who turned motion off. From the repository's root:
//
//   npx tsx animations/play.ts animations/all-set          then open http://localhost:4174
//
// Save animation.json and the page shows the new version, with what the checker says about it.
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { animationProblems } from "./check-animation";
import { ENGINE_JS, js, read, tokens, type Colors } from "./files";

const folder = process.argv[2];
if (!folder || folder.startsWith("--") || !existsSync(join(folder, "animation.json"))) {
  console.error("usage: npx tsx animations/play.ts <animation folder> [--port 4174]");
  process.exit(1);
}
const port = Number(process.argv.includes("--port") ? process.argv[process.argv.indexOf("--port") + 1] : 4174);
const themes: Record<string, Colors> = {};
if (existsSync("themes")) for (const f of readdirSync("themes").filter((x) => x.endsWith(".json"))) {
  try {
    const t = JSON.parse(readFileSync(join("themes", f), "utf8"));
    if (t.colors) themes[t.name] = t.colors;
  } catch {
    // A theme that does not read is left out of the list.
  }
}
const state = () => ({ doc: read(folder), problems: animationProblems(basename(resolve(folder)), readFileSync(join(folder, "animation.json"), "utf8")) });

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Animation playground</title>
<style id="tokens">${tokens("dark")}</style><style>
main{max-width:720px;margin:0 auto;padding:20px}h1{font-size:18px;margin-bottom:12px}
#card{border:1px solid var(--line);border-radius:18px;padding:18px;margin:0 auto 16px;max-width:680px}
#stage{border-radius:14px;overflow:hidden;background:var(--card)}
.row{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin:10px 0}label{display:flex;gap:6px;align-items:center;font-size:13px;color:var(--muted)}
input,select,button{font:inherit;color:var(--fg);background:var(--card2);border:1px solid var(--line);border-radius:8px;padding:6px 10px}option{color:#000}#time{flex:1;min-width:200px;padding:0}
#says{white-space:pre-wrap;font-size:13px;padding:12px;border-radius:10px;background:var(--card)}</style></head><body><main>
<h1 id="title"></h1><div id="card"><div id="stage"></div></div>
<div class="row"><button id="play">Play again</button><input id="time" type="range" min="0" step="0.01" aria-label="Moment"><span id="now"></span></div>
<div class="row"><label>Theme <select id="theme"><option>Standard</option></select></label><label>Mode <select id="mode"><option>dark</option><option>light</option></select></label><label>Width <select id="width"><option value="680">computer</option><option value="390">phone</option></select></label><label>Speed <select id="speed"><option>1</option><option>0.5</option><option>0.25</option><option>2</option></select></label><label><input id="still" type="checkbox"> Motion turned off</label></div>
<div class="row" id="texts"></div><div id="says"></div></main>
<script>${ENGINE_JS}</script><script>
var THEMES = ${js(Object.fromEntries(["dark", "light"].map((m) => [m, Object.fromEntries([["Standard", tokens(m as "dark")], ...Object.entries(themes).map(([n, c]) => [n, tokens(m as "dark", c)])])])))};
var $ = function (id) { return document.getElementById(id); }, doc = null, seen = "", live = null, texts = {};
Object.keys(THEMES.dark).slice(1).forEach(function (n) { $("theme").add(new Option(n)); });
function look() { $("tokens").textContent = THEMES[$("mode").value][$("theme").value]; $("card").style.maxWidth = $("width").value + "px"; }
function start() { if (live) live.destroy(); if (doc) live = BizPlugAnimation.mount($("stage"), doc, { texts: texts, name: texts.name, speed: Number($("speed").value), still: $("still").checked || undefined }); }
function fields() {
  $("texts").textContent = "";
  [["name", "Business name", "Your business"]].concat(Object.keys(doc.texts || {}).map(function (k) { return [k, doc.texts[k].label, doc.texts[k].value]; })).forEach(function (f) {
    var l = document.createElement("label"), i = document.createElement("input");
    l.textContent = f[1] + " "; i.value = texts[f[0]] || f[2]; i.oninput = function () { texts[f[0]] = i.value; start(); };
    l.appendChild(i); $("texts").appendChild(l);
  });
}
function load() {
  fetch("/state").then(function (r) { return r.text(); }).then(function (t) {
    if (t === seen) return;
    seen = t; var s = JSON.parse(t);
    $("says").textContent = s.problems.length ? s.problems.map(function (p) { return "\\u2717 " + p; }).join("\\n") : "\\u2713 Follows the animation rules.";
    if (!s.doc || s.problems.length) return;
    doc = s.doc; $("title").textContent = doc.name; $("time").max = doc.seconds; fields(); start();
  });
}
["theme", "mode", "width"].forEach(function (k) { $(k).onchange = look; });
["speed", "still"].forEach(function (k) { $(k).onchange = start; });
$("play").onclick = start;
$("time").oninput = function () { if (live) { live.pause(); live.seek(this.value); } };
setInterval(function () { if (live) { $("now").textContent = live.time().toFixed(2) + " s"; if (document.activeElement !== $("time")) $("time").value = live.time(); } }, 60);
setInterval(load, 700); load(); look();
</script></body></html>`;

createServer((req, res) => {
  const send = (status: number, type: string, body: string) => {
    res.writeHead(status, { "content-type": type + "; charset=utf-8", "cache-control": "no-store" });
    res.end(body);
  };
  try {
    if (req.url === "/state") return send(200, "application/json", JSON.stringify(state()));
    if (req.url === "/") return send(200, "text/html", PAGE);
    send(404, "text/plain", "Not found.");
  } catch (e) {
    send(500, "text/plain", String((e as Error).message || e));
  }
}).listen(port, "127.0.0.1", () => console.log(`${read(folder)?.name ?? folder}: http://localhost:${port}   Ctrl+C to stop.`));
