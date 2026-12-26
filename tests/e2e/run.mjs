// Kiểm thử giao diện end-to-end: mở bản build tĩnh (thư mục out/) ở 1400 px và 390 px, bấm từng tab,
// kiểm tra lỗi trang/console, tràn ngang, tab trống; ngăn kéo di động; tách demo; sao lưu; ngoại tuyến.
// Chạy: npm run build && npm run e2e     (cần: npm i -D playwright && npx playwright install chromium)
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../out");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"); let f = path.join(OUT, decodeURIComponent(u.pathname));
  if (!f.startsWith(OUT)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!fs.existsSync(f)) { res.writeHead(404).end("404"); return; }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }).end(fs.readFileSync(f));
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const failures = [];
const fail = (m) => { failures.push(m); console.log("  ✗", m); };
const ok = (m) => console.log("  ✓", m);

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function sweep(name, w, h, query) {
  console.log(`\n== ${name} (${w}×${h}) ${query}`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, acceptDownloads: true });
  const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", e => errs.push("pageerror: " + e.message));
  p.on("console", m => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 140)); });
  p.on("dialog", d => d.accept());
  await p.goto(`${BASE}/${query}`); await p.waitForTimeout(1500);
  const mobile = w < 800;
  const openMenu = async () => { if (mobile) { await p.click('button[aria-label="Mở menu"]'); await p.waitForTimeout(220); } };
  if (mobile) {
    await openMenu(); await p.waitForTimeout(350);
    const x = await p.evaluate(() => Math.round(document.querySelector("aside").getBoundingClientRect().left));
    x >= 0 ? ok("ngăn kéo mở được") : fail("ngăn kéo không mở");
    await p.click('aside button:has-text("Đóng")'); await p.waitForTimeout(250);
    (await p.$('nav[aria-label="Điều hướng nhanh"]')) ? ok("có thanh tab dưới") : fail("thiếu thanh tab dưới");
  }
  await openMenu();
  const labels = await p.$$eval("aside nav button", bs => bs.map(x => x.innerText.replace(/\s+/g, " ").trim()));
  if (mobile) await p.click('aside button:has-text("Đóng")');
  let bad = 0;
  for (let i = 0; i < labels.length; i++) {
    const before = errs.length; await openMenu();
    await (await p.$$("aside nav button"))[i].click();
    await p.waitForTimeout(/3D/.test(labels[i]) ? 2500 : 500);
    const m = await p.evaluate(() => { const mn = document.querySelector("main"); return { over: mn ? mn.scrollWidth - mn.clientWidth : 0, len: (mn?.innerText || "").length }; });
    const issues = [];
    if (errs.length > before) issues.push(errs.slice(before).join("; "));
    if (m.over > 4) issues.push(`tràn ngang ${m.over}px`);
    if (m.len < 40) issues.push("tab trống");
    if (issues.length) { bad++; fail(`${labels[i]}: ${issues.join(" | ")}`); }
  }
  if (!bad) ok(`${labels.length} tab không lỗi, không tràn ngang`);
  await ctx.close();
}

await sweep("Desktop demo", 1400, 900, "?demo=1");
await sweep("Desktop dữ liệu trống", 1400, 900, "?demo=1&empty=1");
await sweep("Điện thoại demo", 390, 844, "?demo=1");
await sweep("Điện thoại dữ liệu trống", 390, 844, "?demo=1&empty=1");

console.log("\n== Tách demo, lưu bền, sao lưu, ngoại tuyến");
{
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.on("dialog", d => d.accept());
  await p.goto(`${BASE}/?demo=1&empty=1`); await p.waitForTimeout(1500);
  await p.click('aside nav button:has-text("Dashboard")'); await p.waitForTimeout(400);
  await p.fill('input[aria-label="Nội dung hạn"]', "Hạn thử nghiệm"); await p.fill('input[aria-label="Ngày hạn"]', "2030-01-01");
  await p.click('button:has-text("+ Thêm hạn")'); await p.waitForTimeout(300);
  const keys = await p.evaluate(() => Object.keys(localStorage));
  keys.includes("demo:hse-deadlines-v1") && !keys.includes("hse-deadlines-v1") ? ok("dữ liệu demo ghi với tiền tố demo:") : fail("khóa demo không tách: " + keys.join(","));
  const idx = (await p.$$eval("aside nav button", bs => bs.map(x => x.innerText))).findIndex(t => t.includes("Sao lưu"));
  await (await p.$$("aside nav button"))[idx].click(); await p.waitForTimeout(300);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('button:has-text("Xuất tệp sao lưu")')]);
  const j = JSON.parse(fs.readFileSync(await dl.path(), "utf8").replace(/^﻿/, ""));
  j.app === "hse-platform" && j.mode === "demo" && j.data["hse-deadlines-v1"] ? ok("xuất sao lưu hợp lệ") : fail("tệp sao lưu sai");
  await p.reload(); await p.waitForTimeout(2500);               // để service worker kích hoạt và lưu bản
  await p.reload(); await p.waitForTimeout(1200);
  await ctx.setOffline(true); await p.goto(`${BASE}/?demo=1&empty=1`); await p.waitForTimeout(1800);
  (await p.innerText("body")).includes("HSE PLATFORM") ? ok("mở được khi ngoại tuyến") : fail("ngoại tuyến không mở được");
  await ctx.close();
}
await browser.close(); server.close();
if (failures.length) { console.log(`\n${failures.length} LỖI`); process.exit(1); }
console.log("\nTất cả kiểm tra đạt.");
