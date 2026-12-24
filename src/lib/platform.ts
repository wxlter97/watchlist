// Diferencias entre la web (PWA) y la app nativa de iPhone (docs/NATIVE.md). `__NATIVE__` la fija
// vite.config.ts al compilar: en la web, todo lo que cuelga de ella desaparece del bundle.

export const IS_NATIVE = __NATIVE__;

/** Dominio público: en la app nativa, `location.origin` es capacitor://localhost. */
export const siteOrigin = (): string => (__NATIVE__ ? import.meta.env.VITE_API_BASE! : location.origin);

/** URL de una función de /api (o de cualquier ruta del sitio): relativa en la web, absoluta en la app. */
export const apiUrl = (path: string): string => (__NATIVE__ ? `${import.meta.env.VITE_API_BASE}${path}` : path);

/**
 * fetch a /api. En la app nativa pasa por el cliente HTTP del sistema: las funciones no aceptan
 * otros orígenes (CORS) y así no hay que abrirlas.
 */
export async function apiFetch(path: string, init?: { method?: string; headers?: Record<string, string>; body?: string; keepalive?: boolean }): Promise<Response> {
  if (!__NATIVE__) return fetch(path, init);
  const { CapacitorHttp } = await import("@capacitor/core");
  const res = await CapacitorHttp.request({
    url: apiUrl(path),
    method: init?.method ?? "GET",
    headers: init?.headers,
    data: init?.body === undefined ? undefined : (JSON.parse(init.body) as unknown),
  });
  const empty = res.status === 204 || res.status === 304;
  return new Response(empty ? null : typeof res.data === "string" ? res.data : JSON.stringify(res.data), { status: res.status });
}
