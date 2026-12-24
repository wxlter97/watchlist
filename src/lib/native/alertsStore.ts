import { create } from "zustand";

// Avisos de estrenos del teléfono: preferencia de este dispositivo (los de la cuenta son push).

const KEY = "watch-order:local-alerts";

function load(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export const useLocalAlerts = create<{ enabled: boolean }>()(() => ({ enabled: load() }));

/** Activa o apaga los avisos. Devuelve false si no hay permiso del sistema. */
export async function setLocalAlerts(enabled: boolean): Promise<boolean> {
  if (enabled) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    if ((await LocalNotifications.requestPermissions()).display !== "granted") return false;
  }
  try {
    localStorage.setItem(KEY, enabled ? "1" : "0");
  } catch {
    // Sin almacenamiento dura la sesión.
  }
  useLocalAlerts.setState({ enabled });
  return true;
}
