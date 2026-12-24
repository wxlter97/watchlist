import { registerPlugin } from "@capacitor/core";
import type { WidgetSnapshot } from "./snapshot";

// Plugin propio (ios/App/App/WatchOrderPlugin.swift): lo que la app comparte con el widget y con
// Siri, y el inicio de sesión de Google con la hoja segura del sistema.

export interface WatchOrderPlugin {
  /** Guarda lo que muestran el widget y Siri, y refresca el widget. */
  saveSnapshot(options: { json: string }): Promise<void>;
  /** Lo marcado como visto desde el widget que la app todavía no aplicó (ids de unidad). */
  pendingMarks(): Promise<{ keys: string[] }>;
  clearPendingMarks(options: { keys: string[] }): Promise<void>;
  /** Rechaza con código "cancelled" si la persona cierra la hoja. */
  googleSignIn(options: { clientId: string }): Promise<{ idToken: string; accessToken: string }>;
}

export const WatchOrder = registerPlugin<WatchOrderPlugin>("WatchOrder");

export const saveSnapshot = (snapshot: WidgetSnapshot) => WatchOrder.saveSnapshot({ json: JSON.stringify(snapshot) });
