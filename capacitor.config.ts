import type { CapacitorConfig } from "@capacitor/cli";

// App nativa de iPhone (docs/NATIVE.md). La web se compila aparte, en dist-native/, con
// `pnpm build:native`: sin service worker y con /api apuntando a producción.
const config: CapacitorConfig = {
  appId: "dev.wxlter.watchorder",
  appName: "Watch Order",
  webDir: "dist-native",
  // El proyecto pide iOS 18, que Package.swift solo sabe nombrar desde Swift 6. Solo afecta al paquete generado.
  experimental: { ios: { spm: { swiftToolsVersion: "6.0" } } },
};

export default config;
