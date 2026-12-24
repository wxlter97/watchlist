import type { FranchiseMeta } from "../catalog";
import { addDaysIso } from "../notifications";
import type { Lang, Title } from "../types";
import { titleName } from "../i18n";

// Avisos de estrenos que programa el propio teléfono (sin servidor ni push): el día del estreno y
// una semana antes, a las 10:00. Lógica pura; los programa NativeSync.

/** iOS guarda como máximo 64 avisos pendientes por app: se programan los más próximos. */
export const MAX_ALERTS = 60;
const HOUR = 10;

export interface ReleaseAlert {
  id: number;
  title: string;
  body: string;
  /** Hora local. */
  at: Date;
  path: string;
}

/** Id estable de un aviso (entero de 31 bits, como pide el sistema). */
export function alertId(key: string): number {
  let h = 0;
  for (const c of key) h = (Math.imul(h, 31) + c.codePointAt(0)!) | 0;
  return h & 0x7fffffff;
}

const localDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, m! - 1, d!, HOUR);
};

export function releaseAlerts(
  metas: readonly FranchiseMeta[],
  titlesById: ReadonlyMap<string, Title>,
  followed: readonly string[],
  { lang, now, seasonName }: { lang: Lang; now: Date; seasonName: (n: number) => string },
): ReleaseAlert[] {
  const seen = new Set<string>();
  const alerts: ReleaseAlert[] = [];
  for (const f of metas) {
    if (!followed.includes(f.id)) continue;
    for (const { titleId, season, releaseDate } of f.titles) {
      const title = titlesById.get(titleId);
      const key = `${titleId}#${season ?? ""}`;
      // 9999-12-31 es "anunciada sin fecha" (ver unitReleaseDate).
      if (!title || seen.has(key) || !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) || releaseDate.startsWith("9999")) continue;
      seen.add(key);
      const name = season === undefined ? titleName(title, lang) : `${titleName(title, lang)} · ${seasonName(season)}`;
      for (const [when, date] of [["day", releaseDate], ["week", addDaysIso(releaseDate, -7)]] as const) {
        const at = localDate(date);
        if (at <= now) continue;
        alerts.push({
          id: alertId(`${key}:${when}`),
          title: name,
          body: when === "day" ? (lang === "es" ? "Se estrena hoy." : "Out today.") : lang === "es" ? "Se estrena en una semana." : "Out in one week.",
          at,
          path: `/t/${titleId}`,
        });
      }
    }
  }
  return alerts.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_ALERTS);
}
