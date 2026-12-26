// Tách kho dữ liệu: ở chế độ demo (?demo=1) mọi khóa localStorage bắt đầu bằng "hse" được ghi với tiền tố "demo:",
// nên số liệu demo không bao giờ lẫn với dữ liệu thật. Cài một lần, trước khi mô-đun nào đọc kho.
import { isDemo } from "../auth/config.ts";

const HSE = /^hse/;
export const DEMO_PREFIX = "demo:";
export const EXCLUDE = /(auth|local-db|^sb-)/i;           // phiên đăng nhập và CSDL demo cục bộ không đưa vào sao lưu
let installed = false;
export const demoMode = () => isDemo();
export const isEmptyStart = () => { try { return !isDemo() || new URLSearchParams(location.search).get("empty") === "1"; } catch { return true; } };

const subs = new Set<(k: string) => void>();
/** Báo khi giao diện đổi giá trị một khóa của dữ liệu thật (dùng cho đồng bộ). */
export const onStore = (f: (k: string) => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Ghi/đọc thẳng localStorage, không qua tiền tố demo và không báo onStore. */
export const rawStorage = (): { get(k: string): string | null; set(k: string, v: string): void; remove(k: string): void } => (window as any).__hseRawStorage ?? { get: (k: string) => localStorage.getItem(k), set: (k: string, v: string) => localStorage.setItem(k, v), remove: (k: string) => localStorage.removeItem(k) };

export function installStorageNamespace() {
  if (installed || typeof window === "undefined" || typeof Storage === "undefined") return;
  installed = true;
  const P = Storage.prototype, g = P.getItem, s = P.setItem, r = P.removeItem;
  const ls = window.localStorage;
  const map = (self: Storage, k: string) => (self === ls && isDemo() && HSE.test(k) ? DEMO_PREFIX + k : k);
  P.getItem = function (this: Storage, k: string) { return g.call(this, map(this, k)); };
  P.setItem = function (this: Storage, k: string, v: string) { const watch = this === ls && subs.size > 0 && HSE.test(k) && !isDemo(), old = watch ? g.call(this, k) : null; s.call(this, map(this, k), v); if (watch && old !== v) for (const f of subs) f(k); };
  P.removeItem = function (this: Storage, k: string) { return r.call(this, map(this, k)); };
  (window as any).__hseRawStorage = { get: (k: string) => g.call(ls, k), set: (k: string, v: string) => s.call(ls, k, v), remove: (k: string) => r.call(ls, k) };
}

/** Các khóa (tên logic, không tiền tố) của chế độ hiện tại, có thể sao lưu. */
export function backupKeys(): string[] {
  const out: string[] = [];
  try {
    const demo = isDemo();
    for (let i = 0; i < localStorage.length; i++) {
      const raw = localStorage.key(i); if (!raw) continue;
      const logical = demo ? (raw.startsWith(DEMO_PREFIX) ? raw.slice(DEMO_PREFIX.length) : null) : (raw.startsWith(DEMO_PREFIX) ? null : raw);
      if (logical && HSE.test(logical) && !EXCLUDE.test(logical)) out.push(logical);
    }
  } catch { /* trình duyệt chặn lưu trữ */ }
  return out.sort();
}

export interface Backup { app: "hse-platform"; v: 1; mode: "demo" | "prod"; exportedAt: string; data: Record<string, string> }
export function exportBackup(): Backup {
  const data: Record<string, string> = {};
  for (const k of backupKeys()) { const v = localStorage.getItem(k); if (v != null) data[k] = v; }
  return { app: "hse-platform", v: 1, mode: isDemo() ? "demo" : "prod", exportedAt: new Date().toISOString(), data };
}
/** Kiểm tra tệp sao lưu trước khi nhập. Trả về lỗi (tiếng Việt) hoặc null. */
export function validateBackup(b: any, maxBytes = 5_000_000): string | null {
  if (!b || typeof b !== "object" || b.app !== "hse-platform" || b.v !== 1) return "Không phải tệp sao lưu HSE Platform.";
  if (!b.data || typeof b.data !== "object") return "Tệp thiếu phần dữ liệu.";
  let size = 0;
  for (const [k, v] of Object.entries(b.data)) {
    if (!HSE.test(k) || EXCLUDE.test(k)) return `Khóa không hợp lệ: ${k}`;
    if (typeof v !== "string") return `Giá trị của ${k} không phải chuỗi.`;
    try { JSON.parse(v); } catch { return `Dữ liệu của ${k} không phải JSON hợp lệ.`; }
    size += k.length + v.length;
  }
  return size > maxBytes ? "Tệp sao lưu quá lớn (> 5 MB)." : null;
}
export function importBackup(b: Backup): number {
  let n = 0;
  for (const [k, v] of Object.entries(b.data)) { localStorage.setItem(k, v); n++; }
  return n;
}
