/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** Versión de la app (package.json), inyectada por Vite. */
declare const __APP_VERSION__: string;
/** true solo al compilar la app nativa (`vite build --mode native`). */
declare const __NATIVE__: boolean;

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN: string;
  readonly VITE_FIREBASE_PROJECT_ID: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string;
  readonly VITE_FIREBASE_APP_ID: string;
  readonly VITE_FIREBASE_VAPID_KEY?: string;
  /** Enlace https de pago voluntario (p. ej. Wompi) para "Invítame un café". Sin él no aparece. */
  readonly VITE_DONATE_URL?: string;
  /** "1" conecta Auth y Firestore a los emuladores locales. */
  readonly VITE_FIREBASE_EMULATORS?: string;
  /** App nativa: dominio donde viven /api y los enlaces públicos (.env.native). */
  readonly VITE_API_BASE?: string;
  /** App nativa: ID de cliente OAuth de iOS (…apps.googleusercontent.com). Sin él no se puede iniciar sesión. */
  readonly VITE_GOOGLE_IOS_CLIENT_ID?: string;
}

// Generados por catalogData() en vite.config.ts a partir de src/data/ (ver src/lib/catalog.ts).
declare module "virtual:catalog-manifest" {
  const manifest: import("./lib/catalog").ManifestData;
  export default manifest;
}
declare module "virtual:catalog-loaders" {
  type Load<T> = () => Promise<{ default: T }>;
  export const franchises: Record<string, Load<import("./lib/catalog").FranchiseChunk | null>>;
  /** Sinopsis por idioma y franquicia: id de título → texto. */
  export const overviews: Record<"es" | "en", Record<string, Load<Record<string, string>>>>;
}
