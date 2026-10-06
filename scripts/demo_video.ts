/**
 * Records an end-to-end demo video of Forest Finance for the Raigarh (RAI) division:
 *   login → dashboard → projects tree → PDF extraction (Gemini) → voucher chain
 *   (RFO raise → SDO certify → DFO pass) → CEO CAMPA cross-division exec view → Bastar login.
 *
 * Requires the dev server running at BASE (default http://localhost:3000) and the RAI/BAS
 * demo data seeded (pnpm seed --division=RAI/BAS + pnpm tsx scripts/seed_raigarh_demo.ts).
 *
 *   pnpm tsx scripts/demo_video.ts
 * Output: scratch/demo/forest-finance-raigarh-demo.webm (+ .mp4 if ffmpeg present)
 */
import { chromium, type Page } from "@playwright/test";
import { existsSync, readdirSync, renameSync } from "fs";
import { join } from "path";
import { homedir } from "os";

const BASE = process.env.DEMO_BASE || "http://localhost:3000";
const PW = "Forest@2026";
const OUT_DIR = join(process.cwd(), "scratch", "demo");
const PDF = join(homedir(), "Downloads", "Gap plantation 2.6 hec..pdf");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Floating caption overlay so the video narrates itself. Re-injected after navigations. */
async function caption(page: Page, title: string, sub = "") {
  await page.evaluate(([t, s]) => {
    let el = document.getElementById("demo-caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "demo-caption";
      el.style.cssText =
        "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;" +
        "background:rgba(20,40,25,.92);color:#fff;padding:12px 22px;border-radius:14px;" +
        "font:600 16px/1.35 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35);" +
        "max-width:80vw;text-align:center;pointer-events:none;backdrop-filter:blur(2px)";
      document.body.appendChild(el);
    }
    el.innerHTML = `<div>${t}</div>` + (s ? `<div style="font-weight:400;font-size:13px;opacity:.8;margin-top:3px">${s}</div>` : "");
  }, [title, sub] as [string, string]);
  await sleep(1400);
}

async function login(page: Page, identifier: string, landing = "/finance/dashboard") {
  await page.goto(`${BASE}/login`);
  await page.fill('input[name="identifier"]', identifier);
  await page.fill('input[name="password"]', PW);
  await sleep(600);
  await page.click('button[type="submit"]');
  await page.waitForURL(`**${landing}`, { timeout: 30000 }).catch(() => {});
  await sleep(1500);
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: /sign out/i }).click().catch(() => {});
  await page.waitForURL("**/login", { timeout: 15000 }).catch(() => {});
  await sleep(800);
}

async function nav(page: Page, label: RegExp) {
  await page.getByRole("link", { name: label }).first().click().catch(() => {});
  await sleep(2200);
}

async function step(name: string, fn: () => Promise<void>) {
  try { await fn(); } catch (e: any) { console.warn(`  ⚠ segment "${name}" partial: ${e.message}`); }
}

(async () => {
  if (!existsSync(PDF)) console.warn(`⚠ demo PDF not found at ${PDF} — extraction segment will be skipped.`);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    recordVideo: { dir: OUT_DIR, size: { width: 1366, height: 768 } },
  });
  const page = await context.newPage();

  // 1) Intro + DFO login
  await step("intro+login", async () => {
    await login(page, "dfo.raigarh@forestfinance.in");
    await caption(page, "Forest Finance — Raigarh Division", "Logged in as DFO · custom multi-division auth");
    await sleep(1500);
  });

  // 2) Projects tree
  await step("projects", async () => {
    await nav(page, /Projects/);
    await caption(page, "Projects imported for Raigarh", "Coupe → year → works, with live budget rollups");
    await sleep(1500);
    // expand the first project row if it's a toggle
    await page.getByText(/Gap Plantation/i).first().click().catch(() => {});
    await sleep(2500);
  });

  // 3) PDF extraction with Gemini (the hero feature)
  await step("extraction", async () => {
    await nav(page, /Upload PDF/);
    await caption(page, "Extract a project from a PDF", "Gemini AI reads the coupe report server-side");
    if (existsSync(PDF)) {
      await page.setInputFiles('input[type="file"]', PDF);
      await sleep(1200);
      await page.getByRole("button", { name: /Extract with Gemini/i }).click();
      await caption(page, "Extracting…", "Splitting pages · calling Gemini per batch");
      // wait for the preview (Import all button) — extraction can take a while
      await page.getByRole("button", { name: /Import all/i }).waitFor({ timeout: 180000 });
      await caption(page, "Extraction complete", "Projects, subprojects & works parsed — review before import");
      await sleep(3000);
      await page.getByRole("button", { name: /Import all/i }).click();
      await page.waitForURL("**/finance/projects", { timeout: 30000 }).catch(() => {});
      await caption(page, "Imported into Raigarh", "The extracted coupe is now a live project");
      await sleep(2500);
    }
  });

  // 4) Voucher chain: RFO raises
  await step("voucher-raise", async () => {
    await signOut(page);
    await login(page, "rfo.raigarh@forestfinance.in");
    await nav(page, /Vouchers/);
    await caption(page, "Voucher (IX-59) — Range Maker (RFO)", "Raise → certify → pass & disburse");
    await page.getByRole("button", { name: /New Voucher/i }).click();
    await sleep(1200);
    await page.getByPlaceholder(/Kuwar Singh/i).fill("Ramesh Kumar (Labour Mate)");
    // project select is the first <select> in the builder for a range-scoped maker
    const projSelect = page.locator("select").first();
    const opts = await projSelect.locator("option").allTextContents();
    const target = opts.find((o) => /Plantation|ANR|रोपण/.test(o)) || opts.find((o) => o.trim() && !/select|unmapped|—/.test(o));
    if (target) await projSelect.selectOption({ label: target });
    await sleep(800);
    await page.getByPlaceholder(/Description/i).first().fill("Pit digging & planting labour — 2600 pits");
    await page.getByPlaceholder(/^Amount$/i).first().fill("50000");
    await sleep(1000);
    await caption(page, "Filling the IX-59 voucher", "Payee, project linkage & particulars");
    await page.getByRole("button", { name: /Raise Voucher/i }).click();
    await sleep(3000);
    await caption(page, "Voucher raised", "Status: RAISED — awaiting SDO certification");
    await sleep(1500);
  });

  // 5) SDO certifies
  await step("voucher-certify", async () => {
    await signOut(page);
    await login(page, "sdo.raigarh@forestfinance.in");
    await nav(page, /Vouchers/);
    await caption(page, "Sub-Divisional Officer (SDO) certifies", "The checker verifies the maker's voucher");
    await page.getByRole("button", { name: /^✅ Certify$/ }).first().click().catch(() => {});
    await sleep(3000);
    await caption(page, "Certified", "Status: CERTIFIED — awaiting DFO");
    await sleep(1500);
  });

  // 6) DFO passes & disburses
  await step("voucher-pass", async () => {
    await signOut(page);
    await login(page, "dfo.raigarh@forestfinance.in");
    await nav(page, /Vouchers/);
    await caption(page, "DFO passes & disburses", "Final approval in the chain");
    await page.getByRole("button", { name: /^💵 Pass$/ }).first().click().catch(() => {});
    await sleep(3000);
    await caption(page, "Passed & disbursed", "Budget rollups update automatically");
    await sleep(1500);
  });

  // 7) CEO CAMPA — cross-division executive view
  await step("exec", async () => {
    await signOut(page);
    await login(page, "ceo.campa@forestfinance.in", "/finance/dashboard");
    await page.goto(`${BASE}/exec/dashboard`);
    await page.waitForLoadState("networkidle").catch(() => {});
    await sleep(1500);
    await caption(page, "CEO CAMPA — Executive View", "Read-only, across every division/district");
    await sleep(3500);
  });

  // 8) Bastar — second division login
  await step("bastar", async () => {
    await signOut(page);
    await login(page, "dfo.bastar@forestfinance.in");
    await caption(page, "Second division: Bastar", "Same app, division-scoped DFO login");
    await sleep(2500);
    await caption(page, "Forest Finance", "Multi-division · PDF → project · IX-59 voucher chain · executive view");
    await sleep(2500);
  });

  await context.close();
  await browser.close();

  // rename the auto-named webm and try to make an mp4
  const files = readdirSync(OUT_DIR).filter((f) => f.endsWith(".webm"));
  if (files.length) {
    const latest = files.map((f) => join(OUT_DIR, f)).sort()[files.length - 1];
    const dest = join(OUT_DIR, "forest-finance-raigarh-demo.webm");
    if (latest !== dest) renameSync(latest, dest);
    console.log(`\n✓ Video: ${dest}`);
  } else {
    console.warn("⚠ No video file produced.");
  }
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
