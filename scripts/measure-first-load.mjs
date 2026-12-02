/** Measure first-load transfer and capture loading/loaded screenshots.
 *   STUDIO_URL=http://127.0.0.1:4173/tesla-studio/ node scripts/measure-first-load.mjs
 * Optional: SOFTWARE_GL=1 HEADED=1 STILL_DIR=/tmp/first-load
 */
import { chromium } from "playwright";
import fs from "node:fs/promises";

const base = process.env.STUDIO_URL ?? "http://127.0.0.1:4173/tesla-studio/";
const outDir = process.env.STILL_DIR ?? "/opt/cursor/artifacts/first-load";
await fs.mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
  headless: process.env.HEADED === "1" ? false : true,
  args: [
    "--ignore-gpu-blocklist",
    "--enable-webgl",
    "--disable-dev-shm-usage",
    ...(process.env.SOFTWARE_GL === "1"
      ? ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"]
      : []),
  ],
});

const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
});
const transfers = [];
const t0 = Date.now();
page.on("response", async (response) => {
  let bytes = Number(response.headers()["content-length"] || 0);
  if (!bytes) {
    try {
      bytes = (await response.body()).length;
    } catch {
      // Closed or opaque response.
    }
  }
  transfers.push({
    url: response.url(),
    status: response.status(),
    bytes,
    resourceType: response.request().resourceType(),
    ms: Date.now() - t0,
  });
});

await page.goto(base, { waitUntil: "domcontentloaded", timeout: 60000 });

const samples = [];
let loadingShot = false;
let resolved = false;
let timedOutUi = false;

for (let i = 0; i < 480; i++) {
  const info = await page.evaluate(() => {
    const loading = document.querySelector(".scene-loading");
    return {
      loading: loading?.textContent?.trim() || null,
      isError: !!loading?.classList.contains("scene-loading-error"),
      renderError: document.querySelector(".render-error")?.textContent?.trim() || null,
      canvas: !!document.querySelector("canvas"),
    };
  });

  if (info.loading) {
    if (!samples.length || samples.at(-1).loading !== info.loading) {
      samples.push({ ms: Date.now() - t0, ...info });
      console.log("progress", samples.at(-1));
    }
    if (!loadingShot) {
      loadingShot = true;
      await page.locator(".scene-loading").screenshot({
        path: `${outDir}/overlay-loading.png`,
        timeout: 30000,
      });
      await page.screenshot({
        path: `${outDir}/page-loading.jpg`,
        type: "jpeg",
        quality: 55,
        timeout: 90000,
      });
    }
    if (info.isError) {
      timedOutUi = true;
      await page.screenshot({
        path: `${outDir}/page-timeout.jpg`,
        type: "jpeg",
        quality: 55,
        timeout: 90000,
      });
      break;
    }
  } else if (loadingShot && info.canvas && !info.renderError) {
    resolved = true;
    break;
  } else if (info.renderError && i > 20) {
    await page.screenshot({
      path: `${outDir}/page-fallback.jpg`,
      type: "jpeg",
      quality: 55,
      timeout: 90000,
    });
    break;
  }
  await page.waitForTimeout(250);
}

if (resolved) {
  await page.waitForTimeout(2000);
  await page.screenshot({
    path: `${outDir}/page-loaded.jpg`,
    type: "jpeg",
    quality: 65,
    timeout: 120000,
  });
}

const models = transfers.filter((t) => /\/models\//.test(t.url));
const scripts = transfers.filter(
  (t) => t.resourceType === "script" || /\.js(\?|$)/.test(t.url),
);
const sum = (rows) => rows.reduce((n, row) => n + (row.bytes || 0), 0);
const report = {
  url: base,
  resolved,
  timedOutUi,
  timeToFirstVehicleMs: resolved ? Date.now() - t0 : null,
  elapsedMs: Date.now() - t0,
  samples,
  bytes: {
    all: sum(transfers),
    models: sum(models),
    scripts: sum(scripts),
  },
  models: models.map((m) => ({
    path: m.url.replace(/^https?:\/\/[^/]+/, ""),
    bytes: m.bytes,
    ms: m.ms,
    status: m.status,
  })),
  scripts: scripts.map((s) => ({
    path: s.url.replace(/^https?:\/\/[^/]+/, ""),
    bytes: s.bytes,
  })),
  headerWordmark: await page.locator(".wordmark").innerText().catch(() => null),
};

await fs.writeFile(`${outDir}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
