// Cầu nối với vỏ Capacitor (iOS/Android). Trên web các hàm này không làm gì.
export const URL_SCHEME = "vn.binhdien.hse";
export const platform = (): "ios" | "android" | "web" => { try { return ((window as any).Capacitor?.getPlatform?.() as any) || "web"; } catch { return "web"; } };
export const isNative = () => platform() !== "web";
/** Bản iOS không bán/nạp credit trong ứng dụng (quy định mua tính năng số của Apple, Guideline 3.1). */
export const hidePurchases = () => platform() === "ios";
/** Liên kết quay lại từ email: dùng lược đồ riêng của ứng dụng thay cho địa chỉ web. */
export const authRedirect = () => `${URL_SCHEME}://auth`;

export interface NativeHandlers { onBack: () => boolean; onDeepLink: (url: string) => void }
/** Khởi tạo trong ứng dụng gốc: nút Back Android, liên kết sâu, thanh trạng thái, màn hình khởi động. Trả về hàm dọn. */
export async function initNative(h: NativeHandlers): Promise<() => void> {
  if (!isNative()) return () => {};
  const off: (() => void)[] = [];
  try {
    const { App } = await import("@capacitor/app");
    const b = await App.addListener("backButton", () => { if (!h.onBack()) App.exitApp(); });
    const d = await App.addListener("appUrlOpen", e => { if (e?.url) h.onDeepLink(e.url); });
    off.push(() => b.remove(), () => d.remove());
    const { StatusBar, Style } = await import("@capacitor/status-bar"); await StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    const { SplashScreen } = await import("@capacitor/splash-screen"); await SplashScreen.hide().catch(() => {});
  } catch { /* plugin chưa có trong bản dựng — bỏ qua */ }
  return () => off.forEach(f => f());
}

/** Tách token từ liên kết sâu: ...://auth#access_token=..&refresh_token=.. hoặc ?code=.. */
export function parseAuthLink(url: string): { access_token?: string; refresh_token?: string; code?: string; type?: string } | null {
  try {
    const i = url.indexOf("#"), j = url.indexOf("?");
    const raw = i >= 0 ? url.slice(i + 1) : j >= 0 ? url.slice(j + 1) : "";
    if (!raw) return null;
    const q = new URLSearchParams(raw), out: any = {};
    for (const k of ["access_token", "refresh_token", "code", "type"]) if (q.get(k)) out[k] = q.get(k);
    return out.access_token || out.code ? out : null;
  } catch { return null; }
}
