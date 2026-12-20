// Draws your activity's cover screen as the card would, from the results of sample.json's walk, and writes
// the two pictures a contribution needs. Usage, from the repository's root:
//
//   npx tsx activities/preview.ts community/activities/<your-activity>
//   npx tsx activities/preview.ts <folder> --all        every screen, dark and light, in <folder>/preview/
//
// It writes preview-desktop.png (680 px wide) and preview-mobile.png (390 px). The pictures need Playwright
// (npm install playwright, then npx playwright install chromium). Without it, preview.html is written instead:
// open it in a browser and take the two screenshots yourself.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { load, page } from "./card";
import { walkProblems } from "./check-activity";

const folder = process.argv[2];
if (!folder) {
  console.error("usage: npx tsx activities/preview.ts <activity folder> [--all]");
  process.exit(1);
}
const all = process.argv.includes("--all");

(async () => {
  const a = load(folder);
  if (!a.activity || !a.sample) throw new Error("activity.json and sample.json must both be valid JSON. Run check-activity.ts first.");
  const { results, problems } = await walkProblems(folder, a.activity, a.sample, a.js, a.game, a.files);
  if (problems.length) console.error(problems.map((p) => "! " + p).join("\n"));
  const fixed = (screen: string) => ({ screen, results: { ...results, _card: { seconds: 27, exact: "27.1" } } });
  const cover = a.activity.cover || a.activity.start;
  // Media in sample data is addressed as media/<file>: for a picture, read it from the folder itself.
  const html = (screen: string, mode: "dark" | "light") => page(a, { mode, fixed: fixed(screen) });

  type Page = { setContent: (html: string, o?: unknown) => Promise<void>; emulateMedia: (o: unknown) => Promise<void>; screenshot: (o: { path: string; fullPage: boolean }) => Promise<unknown>; close: () => Promise<void> };
  type Browser = { newPage: (o: { viewport: { width: number; height: number }; deviceScaleFactor?: number }) => Promise<Page>; close: () => Promise<void> };
  let chromium: { launch: () => Promise<Browser> } | null = null;
  try {
    chromium = createRequire(import.meta.url)("playwright").chromium;
  } catch {
    chromium = null;
  }
  if (!chromium) {
    writeFileSync(join(folder, "preview.html"), html(cover, "dark"));
    console.log("Playwright is not installed. Wrote " + join(folder, "preview.html") + ": open it, and save screenshots at 680 and 390 px wide as preview-desktop.png and preview-mobile.png.");
    return;
  }
  const browser = await chromium.launch();
  const shot = async (screen: string, mode: "dark" | "light", width: number, out: string) => {
    const tab = await browser.newPage({ viewport: { width, height: 400 }, deviceScaleFactor: 2 });
    await tab.emulateMedia({ reducedMotion: "reduce" });
    await tab.setContent(html(screen, mode), { waitUntil: "load" });
    await tab.screenshot({ path: out, fullPage: true });
    await tab.close();
    console.log("wrote " + out);
  };
  await shot(cover, "dark", 680, join(folder, "preview-desktop.png"));
  await shot(cover, "dark", 390, join(folder, "preview-mobile.png"));
  if (all) {
    mkdirSync(join(folder, "preview"), { recursive: true });
    for (const s of a.activity.screens) for (const mode of ["dark", "light"] as const) await shot(s.id, mode, 680, join(folder, "preview", `${s.id}-${mode}.png`));
  }
  await browser.close();
})().catch((e) => {
  console.error(String(e.message || e));
  process.exit(1);
});
