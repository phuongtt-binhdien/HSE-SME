// Trạng thái React lưu bền trong localStorage (đã tách demo/thật bởi storageNs). Chỉ dùng phía trình duyệt.
import { useState, useEffect, useRef } from "react";

export function usePersisted<T>(key: string, seed: () => T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(key); if (s != null) return JSON.parse(s) as T; } catch { /* dùng giá trị khởi tạo */ } return seed(); });
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* đầy bộ nhớ hoặc bị chặn */ } }, [v, key]);
  return [v, setV];
}
