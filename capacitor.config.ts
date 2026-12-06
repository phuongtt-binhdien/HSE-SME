import type { CapacitorConfig } from "@capacitor/cli";

// Đóng gói bản web tĩnh (thư mục out/) thành ứng dụng iOS/Android. Chạy: npm run build && npx cap sync
const config: CapacitorConfig = {
  appId: "vn.binhdien.hse",
  appName: "HSE Bình Điền",
  webDir: "out",
  backgroundColor: "#05080f",
  server: { androidScheme: "https", iosScheme: "https" },
  ios: { contentInset: "never", backgroundColor: "#05080f" },
  android: { allowMixedContent: false, backgroundColor: "#05080f" },
  plugins: {
    SplashScreen: { launchShowDuration: 800, backgroundColor: "#05080f", showSpinner: false },
    StatusBar: { style: "DARK", backgroundColor: "#05080f", overlaysWebView: false },
  },
};
export default config;
