import { buildIndex } from "../catalogIndex";
import type { FranchiseMeta } from "../catalog";
import type { ProgressDoc } from "../progressStore";
import { makeCatalog } from "../../test/fixtures";
import { pathFromUrl } from "./links";
import { alertId, MAX_ALERTS, releaseAlerts } from "./releaseAlerts";
import { buildWidgetSnapshot, widgetFranchiseIds } from "./snapshot";

const catalog = makeCatalog();
const index = buildIndex(catalog);
const franchise = catalog.franchises[0]!;
const doc = (status: ProgressDoc["status"], updatedAt = "2026-01-01T00:00:00Z"): ProgressDoc => ({ status, rewatchCount: 0, updatedAt });
const options = { lang: "es" as const, today: "2026-01-01", season: (n: number) => `Temporada ${n}` };
const meta = (id: string, titles: [string, string, number?][]): FranchiseMeta => ({
  id,
  name: id,
  description: "",
  accentColor: "#000000",
  continuities: [],
  refs: [],
  titles: titles.map(([titleId, releaseDate, season]) => ({ titleId, releaseDate, season, continuityId: "main" })),
});

describe("buildWidgetSnapshot", () => {
  const keys = (progress: Record<string, ProgressDoc>, state = {}) =>
    buildWidgetSnapshot([franchise.id], { index, progress, franchiseState: { [franchise.id]: { updatedAt: "", ...state } } }, options).franchises[0]!.queue.map((i) => i.key);

  it("la cola sigue el orden elegido y omite lo visto y lo abandonado", () => {
    expect(keys({}, { lastOrderId: "release" })).toEqual(["a-2001", "b-2003", "alt-2004", "c-2005"]);
    expect(keys({ "a-2001": doc("watched"), "b-2003": doc("dropped") }, { lastOrderId: "release" })).toEqual(["alt-2004", "c-2005"]);
    expect(keys({}, { lastOrderId: "curated" })).toEqual(["c-2005", "a-2001"]);
  });

  it("no ofrece lo que todavía no se estrena", () => {
    const snap = buildWidgetSnapshot([franchise.id], { index, progress: {}, franchiseState: {} }, { ...options, today: "2003-12-31" });
    expect(snap.franchises[0]!.queue.map((i) => i.key)).toEqual(["a-2001", "b-2003"]);
  });

  it("ignora franquicias que no están cargadas", () => {
    expect(buildWidgetSnapshot(["ghost"], { index, progress: {}, franchiseState: {} }, options).franchises).toEqual([]);
  });
});

describe("widgetFranchiseIds", () => {
  const metas = [meta("f1", [["a", "2001-01-01"]]), meta("f2", [["b", "2002-01-01"]]), meta("f3", [["c", "2003-01-01"]])];
  it("las seguidas, con la más reciente primero", () => {
    expect(widgetFranchiseIds(metas, ["f1", "f2"], { b: doc("watching", "2026-02-01T00:00:00Z") })).toEqual(["f2", "f1"]);
  });
  it("sin seguir ninguna, las que tienen algo visto", () => {
    expect(widgetFranchiseIds(metas, [], { c: doc("watched") })).toEqual(["f3"]);
  });
});

describe("releaseAlerts", () => {
  const titles = new Map(["a-2001", "b-2003"].map((id) => [id, index.titlesById.get(id)!]));
  const now = new Date(2026, 0, 10, 12);
  const run = (rows: [string, string, number?][], followed = ["f"]) =>
    releaseAlerts([meta("f", rows)], titles, followed, { lang: "es", now, seasonName: (n) => `T${n}` });

  it("avisa una semana antes y el día, a las 10:00 locales", () => {
    expect(run([["a-2001", "2026-03-01"]]).map((a) => a.at)).toEqual([new Date(2026, 1, 22, 10), new Date(2026, 2, 1, 10)]);
  });
  it("omite lo pasado, lo que no tiene fecha y lo que no se sigue", () => {
    expect(run([["a-2001", "2026-01-12"]])).toHaveLength(1);
    expect(run([["a-2001", "9999-12-31", 2], ["b-2003", "2020-01-01"]])).toEqual([]);
    expect(run([["a-2001", "2026-03-01"]], [])).toEqual([]);
  });
  it("cada temporada es un aviso con su propio id", () => {
    const ids = run([["a-2001", "2026-03-01", 1], ["a-2001", "2026-04-01", 2]]).map((a) => a.id);
    expect(new Set(ids).size).toBe(4);
  });
  it("no pasa del límite de iOS", () => {
    const rows = Array.from({ length: 50 }, (_, i): [string, string, number] => ["a-2001", "2026-06-01", i + 1]);
    expect(run(rows)).toHaveLength(MAX_ALERTS);
  });
  it("ids enteros positivos de 31 bits", () => {
    for (const k of ["x", "loki-2021#2:week"]) expect(alertId(k)).toBeGreaterThanOrEqual(0);
  });
});

describe("pathFromUrl", () => {
  it("acepta solo las URLs de la app", () => {
    expect(pathFromUrl("watchorder://open/t/loki-2021")).toBe("/t/loki-2021");
    expect(pathFromUrl("watchorder://open")).toBe("/");
    expect(pathFromUrl("https://evil.test/t/x")).toBeUndefined();
    expect(pathFromUrl("watchorder://open//evil.test")).toBeUndefined();
  });
});
