// Kho dữ liệu trong trình duyệt (bản demo). Bản dùng thật: bảng hse_* trên Supabase (supabase/migrations/…_hse_collect.sql) + Edge Function hse-ingest.
import type { Facility, Device, Reading } from "./collect.ts";
import { DEMO_FACILITY, seedReadings } from "../data/collectSeed.ts";

export interface Store { facilities: Facility[]; devices: Device[]; readings: Reading[]; v: 1 }
export const KEY = "hse-collect-v1";
export const defaultStore = (): Store => ({ v: 1, facilities: [DEMO_FACILITY], devices: [], readings: seedReadings() });
export function load(): Store { try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && s.v === 1 && Array.isArray(s.facilities)) return s; } catch { /* trình duyệt chặn lưu trữ */ } return defaultStore(); }
export function save(s: Store) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* bỏ qua */ } }
