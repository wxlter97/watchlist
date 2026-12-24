/**
 * Pantalla que pide una URL recibida por la app: `watchorder://open/t/loki-2021` (widget, Siri, accesos
 * rápidos). Cualquier otra se ignora.
 */
export function pathFromUrl(url: string): string | undefined {
  const match = /^watchorder:\/\/open(\/[^\s]*)?$/.exec(url);
  if (!match) return undefined;
  const path = match[1] ?? "/";
  return path.startsWith("//") ? undefined : path;
}
