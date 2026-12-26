// Đồng bộ các khối số liệu lưu trong localStorage (Nhập liệu, KNK, phí, EPR, hóa chất, hạn…) thành tài liệu dùng chung trên máy chủ.
// Phiên bản đã thấy lưu ở VER; xung đột: lấy bản máy chủ, bản của máy này cất ở "hse-conflict-<khóa>" để đối chiếu.
import type { Rpc } from "./fieldStore.ts";
export const SHARED_KEYS = ["hse-deadlines-v1", "hse-chem-v1", "hse-collect-v1", "hse-ghg-inputs-v2", "hse-fees-v1", "hse-epr-v1", "hse_ktmt_done_v1", "hse-docs-v1", "hse-training2026-v1", "hse-gpmt01-v3"];
const VER = "hse-sync-ver-auth";                          // hậu tố "auth": không đưa vào tệp sao lưu
export interface Ls { get(k: string): string | null; set(k: string, v: string): void }
type Ver = Record<string, { v: number; dirty?: boolean }>;
const canon = (x: any): string => Array.isArray(x) ? `[${x.map(canon).join(",")}]` : x && typeof x === "object" ? `{${Object.keys(x).sort().map(k => JSON.stringify(k) + ":" + canon(x[k])).join(",")}}` : JSON.stringify(x);

export class DocSync {
  conflicts: string[] = []; error = ""; private running = false;
  private ls: Ls; private rpc: Rpc; private canWrite: boolean; private onChange: (keys: string[]) => void;
  constructor(ls: Ls, rpc: Rpc, canWrite: boolean, onChange: (keys: string[]) => void = () => {}) { this.ls = ls; this.rpc = rpc; this.canWrite = canWrite; this.onChange = onChange; }
  private ver(): Ver { try { return JSON.parse(this.ls.get(VER) || "{}"); } catch { return {}; } }
  private setVer(v: Ver) { this.ls.set(VER, JSON.stringify(v)); }
  /** Gọi khi một khóa vừa được ghi từ giao diện. */
  touched(key: string) { if (!SHARED_KEYS.includes(key) || !this.canWrite) return false; const v = this.ver(); v[key] = { v: v[key]?.v ?? 0, dirty: true }; this.setVer(v); return true; }
  get dirty() { return Object.values(this.ver()).filter(x => x.dirty).length; }
  async sync(): Promise<void> {
    if (this.running) return; this.running = true; const changed: string[] = [];
    try {
      const rows: { key: string; value: any; version: number }[] = await this.rpc("hse_doc_pull"); const byKey = new Map(rows.map(r => [r.key, r]));
      for (const k of SHARED_KEYS) {
        const v = this.ver(), s = byKey.get(k), mine = this.ls.get(k), known = v[k]?.v ?? 0, dirty = !!v[k]?.dirty || (!s && mine != null);
        if (s && s.version !== known) {
          let same = false; try { same = mine != null && canon(JSON.parse(mine)) === canon(s.value); } catch { /* bản máy này hỏng */ }
          if (!same) { if (mine != null && (dirty || known === 0)) { this.ls.set("hse-conflict-" + k, mine); this.conflicts.push(k); } this.ls.set(k, JSON.stringify(s.value)); changed.push(k); }
          this.setVer({ ...this.ver(), [k]: { v: s.version } });
        } else if (dirty && mine != null && this.canWrite) {
          const nv = await this.rpc("hse_doc_save", { p_key: k, p_value: JSON.parse(mine), p_base: s?.version ?? 0 });
          this.setVer({ ...this.ver(), [k]: { v: Number(nv), dirty: this.ls.get(k) !== mine } });
        }
      }
      this.error = "";
    } catch (e: any) { this.error = String(e?.message || e); }
    finally { this.running = false; if (changed.length) this.onChange(changed); }
  }
}
