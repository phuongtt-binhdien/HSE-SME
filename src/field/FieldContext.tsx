"use client";
// Nối kho sổ ghi với tài khoản: vai trò, đồng bộ định kỳ, tài liệu dùng chung.
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "../auth/AuthContext.tsx";
import { FieldStore, idbKv, type Rec, type Kind } from "../lib/fieldStore.ts";
import { DocSync } from "../lib/docSync.ts";
import { demoMode, isEmptyStart, rawStorage, onStore } from "../lib/storageNs.ts";
import { demoSeed, derive } from "../data/field.ts";

export type Role = "viewer" | "guard" | "staff" | "hse" | "manager";
export const ROLE_L: Record<Role, string> = { viewer: "Chỉ xem", guard: "Bảo vệ", staff: "Vận hành, tổ trưởng", hse: "Cán bộ HSE", manager: "Quản lý" };
const WRITE: Record<Role, Kind[] | "all"> = { viewer: [], guard: ["gate", "patrol", "incident"], staff: ["incident", "inspection", "action", "ptw", "form"], hse: "all", manager: "all" };
interface V { store: FieldStore; role: Role | null; boss: boolean; uid: string; docs: DocSync | null; docRev: number; ready: boolean; serverReady: boolean; can: (k: Kind) => boolean }
const Ctx = createContext<V>(null as any);
export const useField = () => useContext(Ctx);
export const useRecs = (): Rec[] => { const { store } = useField(); const r = useSyncExternalStore(store.subscribe, store.all, store.all); return useMemo(() => derive(r), [r]); };
/** Vẽ lại khi trạng thái đồng bộ đổi. */
export const useSyncState = () => { const { store } = useField(); useSyncExternalStore(store.subscribe, () => `${store.state}|${store.pendingCount}|${store.errors.length}|${store.lastSync?.getTime()}`, () => ""); return store; };

export function FieldProvider({ children }: any) {
  const a = useAuth() as any, me = a.me, uid = me.user_id as string, demo = demoMode(), local = a.api?.mode === "local", direct = demo || local;
  const serverReady = direct || "role" in me;                                   // máy chủ đã có bảng sổ ghi
  const role: Role | null = demo ? "manager" : local ? (me.is_admin ? "manager" : "hse") : serverReady ? me.role : me.is_admin ? "manager" : "hse";
  const empty = isEmptyStart(), rpc = !direct && serverReady ? a.api.rpc : null, who = me.profile?.full_name || me.email;
  const store = useMemo(() => new FieldStore({ kv: idbKv(`hse-field-${direct ? "local-" : ""}${uid}${demo && empty ? "-empty" : ""}`), rpc, direct, who, uid }), [uid, !!rpc]);
  const [ready, setReady] = useState(false), [docRev, setDocRev] = useState(0); const docs = useRef<DocSync | null>(null);
  useEffect(() => {
    let alive = true, deb: any; setReady(false);
    const d = rpc && role && role !== "guard" ? new DocSync(rawStorage(), rpc, role === "hse" || role === "manager", () => alive && setDocRev(n => n + 1)) : null; docs.current = d;
    const off = d ? onStore(k => { if (d.touched(k)) { clearTimeout(deb); deb = setTimeout(() => d.sync(), 2500); } }) : () => {};
    const all = () => { if (role) { void store.sync(); void d?.sync(); } };
    (async () => {
      await store.init();
      if (demo && !empty && !store.all().length) await store.seed(demoSeed(new Date()));
      if (rpc && role) { const ls = rawStorage(), K = "hse-role-auth-" + uid, was = ls.get(K); if (was && was !== role) await store.restart(); ls.set(K, role); void store.sync(); }
      if (d) await Promise.race([d.sync(), new Promise(r => setTimeout(r, 4000))]);
      if (alive) setReady(true);
    })();
    if (!rpc) return () => { alive = false; off(); };
    const t = setInterval(() => { if (document.visibilityState === "visible") all(); }, 60000), vis = () => { if (document.visibilityState === "visible") all(); };
    window.addEventListener("online", all); document.addEventListener("visibilitychange", vis);
    return () => { alive = false; off(); clearInterval(t); clearTimeout(deb); window.removeEventListener("online", all); document.removeEventListener("visibilitychange", vis); };
  }, [store, role]);
  const can = (k: Kind) => !!role && (WRITE[role] === "all" || (WRITE[role] as Kind[]).includes(k));
  return <Ctx.Provider value={{ store, role, boss: role === "hse" || role === "manager", uid, docs: docs.current, docRev, ready, serverReady, can }}>{children}</Ctx.Provider>;
}
/** Đăng xuất: không bỏ rơi dữ liệu chưa gửi, xóa bản lưu trên máy dùng chung. */
export async function signOutSafely(api: any, store: FieldStore, reload: () => void) {
  if (!store.direct) {
    await store.sync().catch(() => {});
    if (store.pendingCount && !confirm(`Còn ${store.pendingCount} mục chưa gửi lên máy chủ. Đăng xuất vẫn giữ các mục này trên máy, đăng nhập lại cùng tài khoản để gửi. Đăng xuất?`)) return;
    await store.forget();
  }
  await api.signOut(); reload();
}
