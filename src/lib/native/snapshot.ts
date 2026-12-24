import type { CatalogIndex } from "../catalogIndex";
import type { FranchiseMeta } from "../catalog";
import { effectiveHidden } from "../filters";
import { localize, titleName } from "../i18n";
import { computeOrder, resolveOrder } from "../orders";
import { routeUnits } from "../prep";
import { summarize } from "../progress";
import type { ProgressData } from "../progressStore";
import type { Lang, Title } from "../types";
import { unitKey, watchedPredicate } from "../units";

// Lo que ven el widget y Siri, calculado por la app (ellos no tienen el catálogo). Lógica pura.
// La forma tiene que coincidir con ios/App/Shared/Snapshot.swift.

/** Cuántos títulos siguientes lleva cada franquicia: al marcar desde el widget, aparece el próximo. */
export const QUEUE_LENGTH = 6;
export const MAX_FRANCHISES = 20;

export interface WidgetItem {
  key: string;
  title: string;
  /** "Temporada 2 · 2023" o "2019". */
  detail: string;
  poster?: string;
  /** Pantalla de la app que se abre al tocarlo. */
  path: string;
}

export interface WidgetFranchise {
  id: string;
  name: string;
  color: string;
  watched: number;
  total: number;
  queue: WidgetItem[];
}

export interface WidgetSnapshot {
  version: 1;
  lang: Lang;
  /** La vista más recientemente primero: es la que muestra un widget sin configurar. */
  franchises: WidgetFranchise[];
}

/** Franquicias de "Continuar viendo" (las seguidas o, sin ninguna, las empezadas), por actividad reciente. */
export function widgetFranchiseIds(metas: readonly FranchiseMeta[], followed: readonly string[], progress: ProgressData["progress"]): string[] {
  const chosen = followed.length
    ? metas.filter((f) => followed.includes(f.id))
    : metas.filter((f) => f.titles.some((t) => progress[t.titleId]?.status === "watched"));
  const lastTouched = new Map(
    chosen.map((f) => [f.id, f.titles.reduce((max, t) => (progress[t.titleId]?.updatedAt ?? "") > max ? progress[t.titleId]!.updatedAt : max, "")]),
  );
  return chosen
    .map((f) => f.id)
    .sort((a, b) => lastTouched.get(b)!.localeCompare(lastTouched.get(a)!) || a.localeCompare(b))
    .slice(0, MAX_FRANCHISES);
}

export function buildWidgetSnapshot(
  ids: readonly string[],
  { index, progress, franchiseState }: ProgressData & { index: CatalogIndex },
  { lang, today, season }: { lang: Lang; today: string; season: (n: number) => string },
): WidgetSnapshot {
  const isWatched = watchedPredicate(progress, index.titlesById);
  const pending = (i: { title: Title; season?: number; releaseDate: string }) =>
    i.releaseDate <= today && !isWatched(i.title.id, i.season) && progress[i.title.id]?.status !== "dropped";

  const franchises = ids.flatMap((id): WidgetFranchise[] => {
    const franchise = index.franchisesById.get(id);
    if (!franchise) return [];
    const state = franchiseState[id];
    const order = resolveOrder(franchise, state?.lastOrderId, state?.customOrder);
    const items = computeOrder(franchise, order, index.titlesById, {
      hiddenContinuities: effectiveHidden(franchise, state?.hiddenContinuities, state?.shownContinuities),
    });
    // Igual que "Continuar viendo": la última ruta abierta y, al terminarla, el orden activo.
    const route = state?.activeRoute ? routeUnits(state.activeRoute, franchise, index, state)?.items.filter(pending) : undefined;
    const next = route?.length ? route : items.filter(pending);
    const { watched, total } = summarize(items, isWatched, today);
    return [
      {
        id,
        name: localize(franchise.name, lang),
        color: franchise.accentColor,
        watched,
        total,
        queue: next.slice(0, QUEUE_LENGTH).map(({ title, season: n, releaseDate }) => ({
          key: unitKey(title.id, n),
          title: titleName(title, lang),
          detail: [n !== undefined && season(n), releaseDate.slice(0, 4)].filter(Boolean).join(" · "),
          poster: title.posterPath ?? undefined,
          path: `/t/${title.id}`,
        })),
      },
    ];
  });
  return { version: 1, lang, franchises };
}
