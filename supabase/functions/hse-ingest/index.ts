// Edge Function hse-ingest — nhận số đọc từ thiết bị IoT/cổng (HTTP POST JSON). CHƯA TRIỂN KHAI, chưa chạy thử trong Deno.
// POST /functions/v1/hse-ingest   Header: Content-Type: application/json
// Body: { "device_id": "<uuid>", "token": "hse_…", "readings": [ { "ts": "2026-11-30T08:00:00+07:00", "value": 12345.6 } ] }
// Triển khai: supabase functions deploy hse-ingest --no-verify-jwt (thiết bị xác thực bằng token riêng, không dùng JWT người dùng).
import { createClient } from "npm:@supabase/supabase-js@2";
import { ingest } from "../../../src/lib/collect.ts";

const MAX_BYTES = 256 * 1024;
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const sha256 = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map(b => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "chỉ nhận POST" }, 405);
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return json({ error: "body quá lớn" }, 413);
  let p: any; try { p = JSON.parse(raw); } catch { return json({ error: "JSON không hợp lệ" }, 400); }
  if (typeof p?.device_id !== "string" || typeof p?.token !== "string") return json({ error: "thiếu device_id/token" }, 400);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: row } = await sb.from("hse_devices").select("*").eq("id", p.device_id).maybeSingle();
  const dev = row && { id: row.id, facilityId: row.facility_id, metric: row.metric, name: row.name, mode: row.mode, intervalMin: row.interval_min, protocol: row.protocol, tokenHash: row.token_hash, createdAt: row.created_at, lastSeen: row.last_seen ?? undefined, lastCounter: row.last_counter ?? undefined };
  const h = await sha256(p.token);
  const res = ingest(p, dev ?? undefined, (d, _t) => d.tokenHash === h);
  if (res.rejected.some(r => r.index === -1 && (r.reason === "token sai" || r.reason === "thiết bị không tồn tại"))) return json({ error: "xác thực thất bại" }, 401);   // không tiết lộ thiết bị có tồn tại
  if (res.accepted.length) {
    const rows = res.accepted.map(a => ({ facility_id: row.facility_id, device_id: row.id, metric: row.metric, ts: a.ts, value: a.delta, source: "iot" }));
    const { error } = await sb.from("hse_readings").upsert(rows, { onConflict: "device_id,ts", ignoreDuplicates: true });
    if (error) return json({ error: "ghi dữ liệu thất bại" }, 500);
    await sb.from("hse_devices").update({ last_seen: res.lastSeen, last_counter: res.lastCounter ?? row.last_counter }).eq("id", row.id);
  }
  return json({ accepted: res.accepted.length, rejected: res.rejected });
});
