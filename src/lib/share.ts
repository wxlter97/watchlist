import { apiUrl } from "./platform";
import type { Lang } from "./types";

// Tarjetas compartibles (SPEC §9.4): imagen de /api/og, compartida con la Web Share API o,
// si el navegador no puede compartir archivos, descargada.

export type CardParams =
  | { kind: "achievement"; id: string; d?: string }
  | { kind: "franchise"; id: string; n: number; h: number }
  | { kind: "stats"; h: number; t: number; r?: number; f?: string }
  | { kind: "wrapped"; y: number; h: number; t: number; f?: string; top?: string; m?: number; a: number };

/** URL de la tarjeta. Orden de parámetros fijo: misma tarjeta, misma URL, misma caché. */
export function cardUrl(params: CardParams, lang: Lang): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, lang })) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  return apiUrl(`/api/og?${search}`);
}

/** La tarjeta como PNG. Un fallo de red o del servidor se reintenta una vez (arranque en frío). */
async function fetchCard(url: string): Promise<Blob> {
  let failure: Error | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url);
      if (res.ok && res.headers.get("content-type")?.startsWith("image/")) return await res.blob();
      failure = new Error(`og ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
      if (res.status < 500) break;
    } catch (err) {
      failure = err instanceof Error ? err : new Error(String(err));
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  throw failure ?? new Error("og: sin respuesta");
}

function tryFile(blob: Blob, name: string): File | undefined {
  try {
    return new File([blob], name, { type: "image/png" });
  } catch {
    return undefined;
  }
}

export type ShareResult = "shared" | "downloaded" | "cancelled";

export async function shareCard(url: string, { title, text, fileName }: { title: string; text: string; fileName: string }): Promise<ShareResult> {
  if (__NATIVE__) return (await import("./native/share")).shareImage(url, { title, text, fileName });
  const blob = await fetchCard(url);
  // Algunos navegadores no tienen el constructor File: sin él se descarga igual.
  const file = tryFile(blob, `${fileName}.png`);

  if (file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text });
      return "shared";
    } catch (err) {
      if ((err as DOMException).name === "AbortError") return "cancelled";
      // Otros errores (permiso, gesto expirado): se descarga como alternativa.
    }
  }
  const href = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href, download: `${fileName}.png` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
  return "downloaded";
}

export const canShareLink = (): boolean => __NATIVE__ || typeof navigator.share === "function";

/** Comparte un enlace con el menú del sistema. Cancelar no es un error. */
export async function shareLink(link: { title: string; url: string }): Promise<void> {
  if (__NATIVE__) return (await import("./native/share")).shareUrl(link);
  await navigator.share(link).catch(() => undefined);
}

/**
 * Entrega un archivo de texto: descarga en la web, menú de compartir (Guardar en Archivos…) en la app.
 * El enlace va en la página y la URL se libera un poco después: con el enlace suelto o liberada al
 * instante, algunos navegadores pierden la descarga.
 */
export function saveFile(content: string, fileName: string, type: string) {
  if (__NATIVE__) {
    void import("./native/share").then((m) => m.shareText(content, fileName)).catch((err: unknown) => console.error("[share]", err));
    return;
  }
  const href = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href, download: fileName, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
