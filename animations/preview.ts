// Makes the two pictures a contribution needs, from animation.json alone. From the repository's root:
//
//   npm install --no-save playwright gifenc pngjs && npx playwright install chromium
//   npx tsx animations/preview.ts community/animations/<your-animation>
//
// preview.png is the still moment, 680 px wide in dark mode. preview.gif is the whole animation, so it moves on GitHub.
// Another theme or text for a GIF of your own:  --theme sunset --out my.gif --headline "Open late"
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { engine, read, tokens } from "./files";

const folder = process.argv[2];
const a = folder ? read(folder) : null;
if (!a) {
  console.error("usage: npx tsx animations/preview.ts <animation folder> [--theme <id>] [--light] [--out <file.gif>] [--name <business>] [--<text> <words>]");
  process.exit(1);
}
const arg = (n: string) => (process.argv.includes("--" + n) ? process.argv[process.argv.indexOf("--" + n) + 1] : undefined);

type Tab = { setContent(h: string): Promise<void>; evaluate(f: string): Promise<unknown>; screenshot(o?: unknown): Promise<Buffer> };
type Browser = { newPage(o: unknown): Promise<Tab>; close(): Promise<void> };
type Gif = { writeFrame(i: Uint8Array, w: number, h: number, o: unknown): void; finish(): void; bytes(): Uint8Array };

(async () => {
  // Looked for where you run the command, as these tools are yours, not the repository's.
  const need = createRequire(join(process.cwd(), "package.json"));
  let chromium: { launch(o?: unknown): Promise<Browser> }, gif: { GIFEncoder(): Gif; quantize(d: Uint8Array, n: number): number[][]; applyPalette(d: Uint8Array, p: number[][]): Uint8Array }, PNG: { sync: { read(b: Buffer): { data: Buffer; width: number; height: number } } };
  try {
    chromium = need("playwright").chromium;
    gif = need("gifenc");
    PNG = need("pngjs").PNG;
  } catch {
    throw new Error("Install the picture tools first: npm install --no-save playwright gifenc pngjs && npx playwright install chromium");
  }
  const E = engine(), mode = process.argv.includes("--light") ? "light" : "dark";
  const theme = arg("theme"), file = theme && join("themes", theme + ".json");
  if (file && !existsSync(file)) throw new Error("There is no theme " + theme + ".");
  const colors = file ? JSON.parse(readFileSync(file, "utf8")).colors : undefined;
  const texts = Object.fromEntries(Object.keys(a.texts ?? {}).flatMap((k) => (arg(k) ? [[k, arg(k)!]] : [])));
  const at = (t: number) => E.svg(a, t, { texts, name: arg("name") });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const open = async (width: number, scale: number) => {
    const tab = await browser.newPage({ viewport: { width, height: Math.round((width * a.height) / a.width) }, deviceScaleFactor: scale });
    await tab.setContent(`<!doctype html><style>${tokens(mode, colors)}</style><div id="s"></div>`);
    return async (t: number) => {
      await tab.evaluate(`document.getElementById("s").innerHTML = ${JSON.stringify(at(t))}`);
      return tab.screenshot();
    };
  };
  const out = arg("out");
  if (!out) writeFileSync(join(folder, "preview.png"), await (await open(680, 2))(a.still));
  const shot = await open(480, 1), fps = 20, n = Math.round(a.seconds * fps), enc = gif.GIFEncoder();
  // A GIF cannot hold a still picture at the end, so one that plays once rests on its last frame before it repeats.
  for (let i = 0; i < n + (a.loop ? 0 : 1); i++) {
    const p = PNG.sync.read(await shot(i / fps)), data = new Uint8Array(p.data), palette = gif.quantize(data, 128);
    enc.writeFrame(gif.applyPalette(data, palette), p.width, p.height, { palette, delay: !a.loop && i === n ? 1500 : 1000 / fps });
  }
  enc.finish();
  const to = out ? resolve(out) : join(folder, "preview.gif");
  writeFileSync(to, enc.bytes());
  await browser.close();
  console.log(`wrote ${out ? "" : join(folder, "preview.png") + " and "}${to} (${Math.round(enc.bytes().length / 1024)} KB)`);
})().catch((e) => {
  console.error(String(e.message || e));
  process.exit(1);
});
