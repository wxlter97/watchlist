import { App } from "@capacitor/app";
import { SystemBars, SystemBarsStyle } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { setUnitWatched } from "../../lib/actions";
import { franchiseMetas, franchisesForTitles, loadFranchises, useCatalog, useCatalogStore, withReferences } from "../../lib/catalog";
import { useLang } from "../../lib/i18n";
import { useLocalAlerts } from "../../lib/native/alertsStore";
import { saveSnapshot, WatchOrder } from "../../lib/native/bridge";
import { pathFromUrl } from "../../lib/native/links";
import { releaseAlerts } from "../../lib/native/releaseAlerts";
import { buildWidgetSnapshot, widgetFranchiseIds } from "../../lib/native/snapshot";
import { todayIso } from "../../lib/progress";
import { useProgressStore } from "../../lib/progressStore";
import { useSession } from "../../lib/session";
import { useSettings } from "../../lib/settings";
import { useTheme } from "../../lib/theme";
import { parseUnitKey, watchedPredicate } from "../../lib/units";

const report = (err: unknown) => console.error("[native]", err);

/** Une la app con el sistema: enlaces, widget, avisos y barra de estado. Solo en la app nativa. */
export function NativeSync() {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const theme = useTheme();
  const ready = useSession((s) => s.status !== "loading" && s.profileReady);
  const progress = useProgressStore((s) => s.progress);
  const franchiseState = useProgressStore((s) => s.franchiseState);
  const followed = useSettings((s) => s.followedFranchises);
  const alertsOn = useLocalAlerts((s) => s.enabled);
  const titlesById = useCatalogStore((s) => s.index.titlesById);
  const ids = widgetFranchiseIds(franchiseMetas, followed, progress);
  const catalog = useCatalog(ready ? ids.flatMap(withReferences) : []);
  const idsKey = ids.join(",");
  // Al volver a la app puede haber cambiado el día (estrenos) o haber marcas del widget.
  const [resumed, setResumed] = useState(0);
  const scheduled = useRef<string>(undefined);
  const seasonName = useCallback((n: number) => t("episodes.season", { number: n }), [t]);

  useEffect(() => {
    void SystemBars.setStyle({ style: theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(report);
  }, [theme]);

  useEffect(() => {
    const listeners = [
      App.addListener("appUrlOpen", ({ url }) => {
        const path = pathFromUrl(url);
        if (path) void navigate(path);
      }),
      App.addListener("resume", () => setResumed((n) => n + 1)),
      LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
        const path = (notification.extra as { path?: unknown } | undefined)?.path;
        if (typeof path === "string") void navigate(path);
      }),
    ];
    return () => listeners.forEach((l) => void l.then((h) => h.remove()));
  }, [navigate]);

  // Lo marcado desde el widget se guarda aquí, con el perfil activo, como si se tocara en la app.
  useEffect(() => {
    if (!ready) return;
    void (async () => {
      const { keys } = await WatchOrder.pendingMarks();
      if (!keys.length) return;
      const units = keys.map(parseUnitKey);
      await loadFranchises(franchisesForTitles(units.map((u) => u.titleId)));
      const index = useCatalogStore.getState().index;
      const applied: string[] = [];
      units.forEach(({ titleId, season }, i) => {
        const title = index.titlesById.get(titleId);
        // Sin el título cargado se deja pendiente para la próxima vez.
        if (!title) return;
        if (!watchedPredicate(useProgressStore.getState().progress, index.titlesById)(titleId, season)) setUnitWatched(title, season, true);
        applied.push(keys[i]!);
      });
      await WatchOrder.clearPendingMarks({ keys: applied });
    })().catch(report);
  }, [ready, resumed]);

  useEffect(() => {
    if (!ready || !catalog.ready) return;
    const timer = setTimeout(() => {
      const snapshot = buildWidgetSnapshot(idsKey ? idsKey.split(",") : [], { index: catalog.index, progress, franchiseState }, { lang, today: todayIso(), season: seasonName });
      saveSnapshot(snapshot).catch(report);
    }, 400);
    return () => clearTimeout(timer);
  }, [ready, catalog.ready, catalog.index, idsKey, progress, franchiseState, lang, seasonName, resumed]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      void (async () => {
        const alerts = alertsOn ? releaseAlerts(franchiseMetas, titlesById, followed, { lang, now: new Date(), seasonName }) : [];
        // El catálogo cambia con cada franquicia que se carga: solo se reprograma si cambian los avisos.
        const signature = JSON.stringify(alerts);
        if (signature === scheduled.current) return;
        scheduled.current = signature;
        const { notifications } = await LocalNotifications.getPending();
        if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
        if (!alerts.length) return;
        await LocalNotifications.schedule({
          notifications: alerts.map(({ id, title, body, at, path }) => ({ id, title, body, schedule: { at }, extra: { path } })),
        });
      })().catch(report);
    }, 800);
    return () => clearTimeout(timer);
  }, [ready, alertsOn, followed, titlesById, lang, seasonName, resumed]);

  return null;
}
