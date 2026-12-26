// Kiểm thử chế độ thật: bản build tĩnh + "Supabase" giả lập ở tầng mạng nhưng chạy đúng migration trên PGlite.
// Kịch bản: công nhân, cán bộ HSE, bảo vệ trên các máy khác nhau; duyệt giấy phép; mất mạng; người chưa có vai trò.
import { chromium } from "playwright";
import { PGlite } from "@electric-sql/pglite";
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), OUT = path.join(ROOT, "out"), SHOTS = process.env.SHOTS;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/json" };
const server = http.createServer((q, r) => { let f = path.join(OUT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(OUT)) return r.writeHead(403).end(); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html"); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }).end(fs.readFileSync(f)); });
await new Promise(r => server.listen(0, "127.0.0.1", r)); const BASE = `http://127.0.0.1:${server.address().port}`;
let bad = 0; const check = (c, m) => { console.log(`  ${c ? "✓" : "✗"} ${m}`); if (!c) bad++; };

const db = new PGlite(); const uid = n => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const USERS = { "admin@x.vn": [uid(1), "Quản trị"], "congnhan@x.vn": [uid(2), "Công nhân A"], "hse@x.vn": [uid(3), "Cán bộ HSE B"], "baove@x.vn": [uid(4), "Bảo vệ C"], "khach@x.vn": [uid(5), "Khách D"] };
await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to authenticated; create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$; ${Object.entries(USERS).map(([e, [i]]) => `insert into auth.users values ('${i}', '${e}');`).join("")}`);
for (const f of ["20261121000000_hse_accounts_credits.sql", "20261226000000_hse_field_ops.sql"]) await db.exec(fs.readFileSync(path.join(ROOT, "supabase/migrations", f), "utf8"));
await db.exec(`insert into public.hse_admins values ('${uid(1)}')`);
let chain = Promise.resolve(); const run = (u, f) => { const p = chain.then(async () => { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${u}', false); set role authenticated`); try { return await f(); } finally { await db.exec("reset role"); } }); chain = p.catch(() => {}); return p; };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url"); const jwt = u => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u, exp: 4102444800, role: "authenticated" })}.x`;
const userObj = (e, [i, n]) => ({ id: i, aud: "authenticated", role: "authenticated", email: e, user_metadata: { full_name: n }, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" });
const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "content-type": "application/json" };
async function backend(route) {
  const q = route.request(), u = new URL(q.url()), J = (o, s = 200) => route.fulfill({ status: s, headers: H, body: JSON.stringify(o ?? null) });
  if (q.method() === "OPTIONS") return route.fulfill({ status: 204, headers: H });
  if (u.pathname.endsWith("/token")) { const e = q.postDataJSON().email, x = USERS[e]; return x ? J({ access_token: jwt(x[0]), token_type: "bearer", expires_in: 3e8, expires_at: 4102444800, refresh_token: "r", user: userObj(e, x) }) : J({ message: "Invalid login credentials" }, 400); }
  if (u.pathname.includes("/auth/v1/")) return J({});
  const me = JSON.parse(Buffer.from((q.headers().authorization || "..").split(".")[1] || "e30", "base64url").toString() || "{}").sub || "";
  try {
    const m = u.pathname.match(/\/rpc\/(\w+)$/);
    if (m) { const a = q.postDataJSON() || {}, ks = Object.keys(a); const r = await run(me, () => db.query(`select * from public.${m[1]}(${ks.map((k, i) => `${k} => $${i + 1}`).join(", ")})`, ks.map(k => (a[k] && typeof a[k] === "object" ? JSON.stringify(a[k]) : a[k])))); return J(r.rows.length === 1 && Object.keys(r.rows[0]).length === 1 && m[1] in r.rows[0] ? r.rows[0][m[1]] : r.rows); }
    return J((await run(me, () => db.query(`select * from public.${u.pathname.match(/\/(hse_\w+)$/)[1]}`))).rows);
  } catch (e) { return J({ message: e.message }, 400); }
}
const browser = await chromium.launch(); const errs = [];
async function login(email, mobile = true) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block", deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  const st = { down: false }; await ctx.route(/supabase\.co/, r => (st.down ? r.abort("internetdisconnected") : backend(r))); const p = await ctx.newPage(); p.setDefaultTimeout(12000); p.on("pageerror", e => errs.push(`${email}: ${e.message}`)); p.on("dialog", d => d.accept("Lý do thử nghiệm"));
  await p.goto(BASE); await p.fill('input[type="email"]', email); await p.fill('input[type="password"]', "matkhau-123"); await p.click('form button[type="submit"]'); await p.waitForSelector("main"); await p.waitForTimeout(700); return { p, st, ctx };
}
const nav = async (p, l) => { const m = await p.$('button[aria-label="Mở menu"]'); if (m) { await m.click(); await p.waitForTimeout(300); } await p.click(`aside nav button:has-text("${l}")`); await p.waitForTimeout(400); };
const lab = (p, l) => p.locator('[role="dialog"]').getByLabel(l, { exact: false }).first(); const btn = (p, l) => p.locator('[role="dialog"]').getByRole("button", { name: l, exact: true });
const sync = async p => { await p.getByRole("button", { name: "Đồng bộ", exact: true }).click(); await p.waitForTimeout(700); }; const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png") }); };

console.log("== Phân quyền");
const ad = await login("admin@x.vn", false); const kh = await login("khach@x.vn"); await login("congnhan@x.vn").then(x => x.ctx.close()); await login("hse@x.vn").then(x => x.ctx.close()); await login("baove@x.vn").then(x => x.ctx.close());
check((await kh.p.innerText("main")).includes("chưa được cấp vai trò"), "tài khoản mới chưa có vai trò không xem được dữ liệu");
await nav(ad.p, "Quản Trị"); for (const [e, r] of [["congnhan@x.vn", "staff"], ["hse@x.vn", "hse"], ["baove@x.vn", "guard"]]) { await ad.p.selectOption(`select[aria-label="Vai trò của ${e}"]`, r); await ad.p.locator("tr", { hasText: e }).getByRole("button", { name: "Lưu" }).click(); await ad.p.waitForTimeout(500); }
check((await db.query("select count(*)::int n from public.hse_members where active")).rows[0].n === 3, "quản trị cấp 3 vai trò từ giao diện");
const cn = await login("congnhan@x.vn"), hs = await login("hse@x.vn"), bv = await login("baove@x.vn");
await bv.p.click('button[aria-label="Mở menu"]'); const gn = await bv.p.innerText("aside nav"); check(!gn.includes("Kiểm Kê Khí Nhà Kính") && gn.includes("Cổng & Tuần Tra"), "bảo vệ chỉ thấy mục của mình"); await bv.p.click('aside button:has-text("Đóng")');

console.log("== Mất mạng khi báo sự cố");
cn.st.down = true; await cn.p.click('main button:has-text("Báo sự cố")'); await lab(cn.p, "Loại").selectOption("Cận nguy"); await lab(cn.p, "Mức độ").selectOption("Nhẹ"); await lab(cn.p, "Khu vực").selectOption("Kho CTNH"); await lab(cn.p, "Diễn biến").fill("Thùng dầu thải đặt sát lối đi");
await cn.p.setInputFiles('[role="dialog"] input[type="file"]', path.join(ROOT, "public/icons/icon-192.png")); await cn.p.waitForSelector('[role="dialog"] img'); await btn(cn.p, "Lưu").click(); await cn.p.waitForTimeout(600);
check((await cn.p.innerText("main")).includes("chờ gửi"), "ngoại tuyến: ghi được, báo đang chờ gửi"); await shot(cn.p, "ngoai-tuyen");
await cn.p.reload(); await cn.p.waitForTimeout(1500); check((await cn.p.innerText("main")).includes("Thùng dầu thải"), "ngoại tuyến: tải lại trang vẫn vào được và còn bản ghi");
cn.st.down = false; await sync(cn.p); await cn.p.waitForTimeout(500); await sync(hs.p); check((await hs.p.innerText("main")).includes("Thùng dầu thải"), "có mạng lại: máy cán bộ HSE thấy sự cố");
check((await db.query("select count(*)::int n from public.hse_photos")).rows[0].n === 1, "ảnh đã lên máy chủ");

console.log("== Giấy phép làm việc");
await cn.p.click('main button:has-text("Đề nghị giấy phép")'); await lab(cn.p, "Công việc").fill("Hàn giá đỡ ống"); await lab(cn.p, "Khu vực").selectOption("Kho CTNH"); await lab(cn.p, "Đơn vị thực hiện").fill("Cơ điện"); await lab(cn.p, "Người chỉ huy").fill("Ông E"); await lab(cn.p, "Số người").fill("2");
await cn.p.locator('[role="dialog"] input[type="datetime-local"]').nth(0).fill("2026-12-28T08:00"); await cn.p.locator('[role="dialog"] input[type="datetime-local"]').nth(1).fill("2026-12-28T11:00");
await btn(cn.p, "Hàn cắt, sinh lửa").click(); await btn(cn.p, "Có bình chữa cháy tại chỗ").click(); await btn(cn.p, "Gửi đề nghị").click(); check((await cn.p.innerText('[role="dialog"]')).includes("Thiếu người canh lửa"), "hàn cắt thiếu người canh lửa: không gửi được");
await lab(cn.p, "Người canh lửa").fill("Ông F"); await btn(cn.p, "Gửi đề nghị").click(); await cn.p.waitForTimeout(800); await sync(hs.p); await hs.p.click('main button:has-text("Hàn giá đỡ ống")'); await shot(hs.p, "duyet-giay-phep"); await btn(hs.p, "Duyệt").click(); await hs.p.waitForTimeout(800);
await sync(cn.p); await nav(cn.p, "Giấy Phép Làm Việc"); check((await cn.p.innerText("main")).includes("Được phép làm"), "cán bộ HSE duyệt, công nhân thấy được phép làm"); await cn.p.click('main button:has-text("Hàn giá đỡ ống")'); check((await cn.p.innerText('[role="dialog"]')).includes("Duyệt: Cán bộ HSE B"), "ghi tên người duyệt do máy chủ xác nhận"); await cn.p.keyboard.press("Escape");

console.log("== Cổng: nhà thầu chưa huấn luyện");
await nav(hs.p, "Hồ Sơ Nhà Thầu"); await hs.p.click('main button:has-text("+ Ghi")'); await lab(hs.p, "Họ tên").fill("Nhà thầu G"); await lab(hs.p, "Công ty").fill("Cty G"); await btn(hs.p, "Lưu").click(); await hs.p.waitForTimeout(700); await sync(bv.p);
await bv.p.click('main button:has-text("Khách, xe vào cổng")'); await lab(bv.p, "Đối tượng").selectOption("Nhà thầu"); await lab(bv.p, "Chọn từ hồ sơ").selectOption({ index: 1 }); await bv.p.waitForTimeout(200); check((await bv.p.innerText('[role="dialog"]')).includes("Không cho vào") && await btn(bv.p, "Cho vào").isDisabled(), "bảo vệ không cho vào được"); await shot(bv.p, "cong-chan"); await bv.p.keyboard.press("Escape");

console.log("== PCCC: danh mục từ Excel, tem QR, kiểm tra không đạt");
await nav(hs.p, "PCCC"); await hs.p.click('main button:has-text("Dán từ Excel")'); await hs.p.fill('textarea[aria-label="Dữ liệu dán từ Excel"]', "BB-01\tBình bột\tKho thành phẩm\tCột 3\t8 kg\t30\t20/11/2026\nBB-02\tLoại lạ\tKho thành phẩm\tCột 4"); check((await hs.p.innerText('[role="dialog"]')).includes("Dòng 2"), "dòng sai bị chỉ rõ"); await hs.p.click('button:has-text("Nhập 1 dòng hợp lệ")'); await hs.p.waitForTimeout(900);
const pc = (await db.query("select id from public.hse_records where kind='fireasset'")).rows[0]?.id; check(!!pc, "thiết bị PCCC đã vào danh mục"); await cn.p.goto(`${BASE}/?pc=${pc}`); const t0 = Date.now(); await cn.p.waitForSelector('[role="dialog"]'); check(Date.now() - t0 < 5000, "mở lại khi đã đăng nhập không bị treo");
check((await cn.p.innerText('[role="dialog"]')).includes("BB-01"), "quét tem QR mở đúng bảng kiểm tra thiết bị"); await cn.p.locator('[role="dialog"]').getByRole("button", { name: "Không đạt", exact: true }).first().click(); await cn.p.fill('[role="dialog"] input[placeholder="Hiện trạng"]', "Bị pallet che"); await cn.p.click('[role="dialog"] button:has-text("Các mục còn lại đều đạt")'); await lab(cn.p, "Đơn vị chịu").fill("Tổ kho"); await shot(cn.p, "kiem-tra-pccc"); await btn(cn.p, "Lưu kết quả").click(); await cn.p.waitForTimeout(1200);
await sync(hs.p); check((await hs.p.innerText("main")).includes("Hỏng"), "thiết bị chuyển trạng thái hỏng trên máy khác"); await nav(hs.p, "Việc Hôm Nay"); await shot(hs.p, "viec-hom-nay"); await nav(hs.p, "Sự Cố"); await hs.p.click('button[role="tab"]:has-text("Việc khắc phục")'); check((await hs.p.innerText("main")).includes("Bị pallet che"), "tự lập việc khắc phục");

console.log("== Nhật ký ca, số liệu dùng chung, đăng xuất");
await nav(cn.p, "Nhật Ký Ca"); await cn.p.locator("main select").first().selectOption("Ca 1"); await cn.p.locator("main label", { hasText: "Người ghi" }).locator("input").fill("Công nhân A"); await cn.p.click('main button:has-text("Lưu bản ghi")'); await cn.p.waitForTimeout(900); check((await db.query("select count(*)::int n from public.hse_records where kind='form'")).rows[0].n === 1, "nhật ký ca vào sổ chung, không cần credit");
await nav(hs.p, "Dashboard"); await hs.p.fill('input[aria-label="Nội dung hạn"]', "Quan trắc quý I/2027"); await hs.p.fill('input[aria-label="Ngày hạn"]', "2027-01-20"); await hs.p.click('button:has-text("+ Thêm hạn")'); await hs.p.waitForTimeout(3600); await ad.p.reload(); await ad.p.waitForTimeout(2000); check((await ad.p.innerText("main")).includes("Quan trắc quý I/2027"), "hạn do HSE thêm hiện trên máy quản trị");
await cn.p.click('button[aria-label="Mở menu"]'); await cn.p.waitForTimeout(300); await cn.p.click('aside button:has-text("Đăng xuất")'); await cn.p.waitForSelector('input[type="email"]'); check(true, "đăng xuất được");
check(errs.length === 0, "không có lỗi trang" + (errs.length ? ": " + errs.join(" | ") : ""));
await browser.close(); server.close(); console.log(bad ? `\n${bad} LỖI` : "\nTất cả kiểm tra đạt."); process.exit(bad ? 1 : 0);
