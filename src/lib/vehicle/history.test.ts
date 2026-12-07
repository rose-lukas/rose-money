import { describe, expect, it } from "vitest";
import {
  EMPTY_HISTORY_FILTER,
  HISTORY_PAGE_SIZE,
  activeFilterChips,
  activeFilterCount,
  describeEvent,
  escapeLike,
  eventHref,
  groupByMonth,
  highlightSegments,
  historyEventTypes,
  historyHref,
  isFilterActive,
  likePattern,
  parseHistoryParams,
  resultCountText,
} from "./history";
import type { HistoryEvent, HistoryEventType } from "./types";

function event(
  eventType: HistoryEventType,
  over: Partial<HistoryEvent> = {}
): HistoryEvent {
  return {
    eventType,
    sourceId: "id-1",
    occurredOn: "2026-12-04",
    odometerKm: 61350,
    subtypeKey: null,
    title: null,
    detail: null,
    createdAt: "2026-12-04T10:00:00Z",
    ...over,
  };
}

describe("escapeLike", () => {
  it("escapes %, _ and the backslash itself", () => {
    expect(escapeLike("50%")).toBe("50\\%");
    expect(escapeLike("a_b")).toBe("a\\_b");
    expect(escapeLike("a\\b")).toBe("a\\\\b");
    expect(escapeLike("100%_\\")).toBe("100\\%\\_\\\\");
  });

  it("leaves ordinary text alone", () => {
    expect(escapeLike("P0301 oil & filter")).toBe("P0301 oil & filter");
    expect(escapeLike("")).toBe("");
  });
});

describe("likePattern", () => {
  it("wraps the escaped, trimmed query in % for a contains match", () => {
    expect(likePattern("  P0301 ")).toBe("%P0301%");
    expect(likePattern("50%")).toBe("%50\\%%");
  });

  it("turns a literal * into a single-char wildcard (PostgREST treats * as %)", () => {
    expect(likePattern("a*b")).toBe("%a_b%");
  });

  it("returns null for a blank query", () => {
    expect(likePattern("   ")).toBeNull();
    expect(likePattern("")).toBeNull();
  });
});

describe("parseHistoryParams", () => {
  it("defaults to no filters and page 1", () => {
    expect(parseHistoryParams({})).toEqual({ filter: EMPTY_HISTORY_FILTER, page: 1 });
  });

  it("parses every param", () => {
    const { filter, page } = parseHistoryParams({
      q: "  p0301 ",
      type: "maintenance,issue",
      from: "2026-01-01",
      to: "2026-12-31",
      min: "10,000",
      max: "70000",
      page: "3",
    });
    expect(filter).toEqual({
      q: "p0301",
      types: ["maintenance", "issue"],
      from: "2026-01-01",
      to: "2026-12-31",
      minKm: 10000,
      maxKm: 70000,
    });
    expect(page).toBe(3);
  });

  it("ignores unknown types, bad dates, bad numbers and bad pages", () => {
    const { filter, page } = parseHistoryParams({
      type: "fuel,part,part",
      from: "2026-02-30",
      to: "yesterday",
      min: "-5",
      max: "abc",
      page: "0",
    });
    expect(filter.types).toEqual(["part"]);
    expect(filter.from).toBeNull();
    expect(filter.to).toBeNull();
    expect(filter.minKm).toBeNull();
    expect(filter.maxKm).toBeNull();
    expect(page).toBe(1);
  });

  it("takes the first value of repeated params and caps the page", () => {
    expect(parseHistoryParams({ q: ["a", "b"] }).filter.q).toBe("a");
    expect(parseHistoryParams({ page: "9999" }).page).toBe(100);
    expect(parseHistoryParams({ page: "2.5" }).page).toBe(1);
  });

  it("swaps a reversed date or odometer range instead of returning nothing", () => {
    const { filter } = parseHistoryParams({
      from: "2026-12-31",
      to: "2026-01-01",
      min: "70000",
      max: "10000",
    });
    expect(filter.from).toBe("2026-01-01");
    expect(filter.to).toBe("2026-12-31");
    expect(filter.minKm).toBe(10000);
    expect(filter.maxKm).toBe(70000);
  });

  it("caps the search text at 200 characters", () => {
    expect(parseHistoryParams({ q: "x".repeat(500) }).filter.q).toHaveLength(200);
  });
});

describe("historyHref / filter state", () => {
  it("is the bare path with no filters", () => {
    expect(historyHref(EMPTY_HISTORY_FILTER)).toBe("/vehicle/history");
    expect(historyHref(EMPTY_HISTORY_FILTER, 1)).toBe("/vehicle/history");
  });

  it("round-trips through parseHistoryParams", () => {
    const filter = {
      q: "p0301 & co",
      types: ["maintenance", "tire"] as const,
      from: "2026-01-01",
      to: null,
      minKm: 1000,
      maxKm: null,
    };
    const href = historyHref({ ...filter, types: [...filter.types] }, 2);
    const params = Object.fromEntries(new URL(href, "http://x").searchParams.entries());
    expect(parseHistoryParams(params)).toEqual({ filter: { ...filter, types: [...filter.types] }, page: 2 });
  });

  it("knows when any filter or search is active", () => {
    expect(isFilterActive(EMPTY_HISTORY_FILTER)).toBe(false);
    expect(isFilterActive({ ...EMPTY_HISTORY_FILTER, q: "x" })).toBe(true);
    expect(isFilterActive({ ...EMPTY_HISTORY_FILTER, maxKm: 0 })).toBe(true);
  });

  it("counts sheet filters by group, not the search text", () => {
    expect(activeFilterCount(EMPTY_HISTORY_FILTER)).toBe(0);
    expect(
      activeFilterCount({
        q: "x",
        types: ["part", "issue"],
        from: "2026-01-01",
        to: "2026-02-01",
        minKm: 5,
        maxKm: null,
      })
    ).toBe(3);
  });
});

describe("historyEventTypes", () => {
  it("returns null for 'all' (no type filter)", () => {
    expect(historyEventTypes([])).toBeNull();
  });

  it("maps Tire swap to both tire events", () => {
    expect(historyEventTypes(["tire"])).toEqual(["tire_installed", "tire_removed"]);
    expect(historyEventTypes(["maintenance", "part", "issue", "rotation"])).toEqual([
      "maintenance",
      "part_installed",
      "issue",
      "rotation",
    ]);
  });
});

describe("activeFilterChips", () => {
  it("has no chips without filters", () => {
    expect(activeFilterChips(EMPTY_HISTORY_FILTER)).toEqual([]);
  });

  it("builds one removable chip per active filter, each removing only itself", () => {
    const filter = {
      q: "p0301",
      types: ["maintenance" as const, "issue" as const],
      from: "2026-01-01",
      to: "2026-12-31",
      minKm: 10000,
      maxKm: 70000,
    };
    const chips = activeFilterChips(filter);
    expect(chips.map((c) => c.label)).toEqual([
      "“p0301”",
      "Maintenance",
      "Issue",
      "From Jan 1, 2026",
      "To Dec 31, 2026",
      "From 10,000\u202fkm",
      "To 70,000\u202fkm",
    ]);

    const removeType = chips.find((c) => c.label === "Maintenance")!;
    expect(parseHistoryParams(Object.fromEntries(new URL(removeType.removeHref, "http://x").searchParams)).filter).toEqual({
      ...filter,
      types: ["issue"],
    });

    const removeQ = chips.find((c) => c.label === "“p0301”")!;
    expect(parseHistoryParams(Object.fromEntries(new URL(removeQ.removeHref, "http://x").searchParams)).filter.q).toBe("");

    const removeLast = activeFilterChips({ ...EMPTY_HISTORY_FILTER, types: ["part"] })[0];
    expect(removeLast.removeHref).toBe("/vehicle/history");
  });

  it("gives every chip a unique key", () => {
    const chips = activeFilterChips({
      q: "x",
      types: ["part", "tire"],
      from: "2026-01-01",
      to: null,
      minKm: 1,
      maxKm: 2,
    });
    expect(new Set(chips.map((c) => c.key)).size).toBe(chips.length);
  });
});

describe("describeEvent", () => {
  it("maintenance: service label, type label, date and odometer", () => {
    const d = describeEvent(event("maintenance", { subtypeKey: "oil_change", detail: "Canadian Tire · synthetic" }));
    expect(d.typeLabel).toBe("Maintenance");
    expect(d.summary).toBe("Oil & filter");
    expect(d.secondary).toBe("Canadian Tire · synthetic");
    expect(d.meta).toBe("Dec 4, 2026 · 61,350\u202fkm");
    expect(d.status).toBeNull();
  });

  it("omits the odometer when there is none (no placeholder dash)", () => {
    const d = describeEvent(event("part_installed", { odometerKm: null, subtypeKey: "battery", title: "Interstate" }));
    expect(d.meta).toBe("Dec 4, 2026");
    expect(d.meta).not.toContain("—");
  });

  it("rotation: pattern label", () => {
    const d = describeEvent(event("rotation", { subtypeKey: "cross", detail: "Home" }));
    expect(d.typeLabel).toBe("Rotation");
    expect(d.summary).toBe("Tire rotation — Cross");
    expect(d.secondary).toBe("Home");
  });

  it("tire install / remove: set label, season and size", () => {
    const inst = describeEvent(
      event("tire_installed", { title: "Michelin X-Ice", subtypeKey: "winter", detail: "235/60R18" })
    );
    expect(inst.typeLabel).toBe("Tire swap");
    expect(inst.summary).toBe("Michelin X-Ice installed");
    expect(inst.secondary).toBe("Winter · 235/60R18");

    const rem = describeEvent(
      event("tire_removed", { title: "Michelin X-Ice", subtypeKey: "winter", detail: "235/60R18" })
    );
    expect(rem.summary).toBe("Michelin X-Ice removed");
  });

  it("tire events survive missing title, season and size", () => {
    expect(describeEvent(event("tire_installed")).summary).toBe("Tire set installed");
    expect(describeEvent(event("tire_installed")).secondary).toBeNull();
  });

  it("part: category and brand/model", () => {
    const d = describeEvent(
      event("part_installed", { subtypeKey: "battery", title: "Interstate", detail: "98R · fits" })
    );
    expect(d.typeLabel).toBe("Part");
    expect(d.summary).toBe("Battery — Interstate");
    expect(d.secondary).toBe("98R · fits");
  });

  it("issue: title, status badge and codes/symptoms", () => {
    const d = describeEvent(
      event("issue", { subtypeKey: "diagnosing", title: "Rattle", detail: "P0301 · low speed" })
    );
    expect(d.typeLabel).toBe("Issue");
    expect(d.summary).toBe("Rattle");
    expect(d.status).toBe("diagnosing");
    expect(d.secondary).toBe("P0301 · low speed");
  });

  it("falls back gracefully on unknown subtype keys", () => {
    expect(describeEvent(event("maintenance", { subtypeKey: "old_key" })).summary).toBe("old_key");
    expect(describeEvent(event("maintenance", { subtypeKey: null })).summary).toBe("Maintenance entry");
    expect(describeEvent(event("issue", { subtypeKey: "weird", title: null })).status).toBeNull();
  });
});

describe("eventHref", () => {
  it("opens the source record", () => {
    expect(eventHref(event("maintenance", { sourceId: "m1" }))).toBe("/vehicle/log/m1");
    expect(eventHref(event("part_installed", { sourceId: "p1" }))).toBe("/vehicle/parts/p1");
    expect(eventHref(event("issue", { sourceId: "i1" }))).toBe("/vehicle/issues/i1");
    expect(eventHref(event("tire_installed", { sourceId: "s1" }))).toBe("/vehicle/tires/s1");
    expect(eventHref(event("tire_removed", { sourceId: "s1" }))).toBe("/vehicle/tires/s1");
    expect(eventHref(event("rotation", { sourceId: "r1" }))).toBe("/vehicle/tires");
  });
});

describe("groupByMonth", () => {
  it("groups newest-first events by month, keeping order and labelling", () => {
    const events = [
      event("maintenance", { sourceId: "a", occurredOn: "2026-12-04" }),
      event("issue", { sourceId: "b", occurredOn: "2026-12-01" }),
      event("part_installed", { sourceId: "c", occurredOn: "2026-11-30" }),
      event("rotation", { sourceId: "d", occurredOn: "2025-12-31" }),
    ];
    const groups = groupByMonth(events);
    expect(groups.map((g) => g.key)).toEqual(["2026-12", "2026-11", "2025-12"]);
    expect(groups.map((g) => g.label)).toEqual(["December 2026", "November 2026", "December 2025"]);
    expect(groups[0].events.map((e) => e.sourceId)).toEqual(["a", "b"]);
  });

  it("returns [] for no events", () => {
    expect(groupByMonth([])).toEqual([]);
  });

  it("starts a new group when the month recurs non-contiguously (stays order-preserving)", () => {
    const groups = groupByMonth([
      event("issue", { occurredOn: "2026-12-04" }),
      event("issue", { occurredOn: "2026-11-04" }),
      event("issue", { occurredOn: "2026-12-01" }),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["2026-12", "2026-11", "2026-12"]);
  });
});

describe("highlightSegments", () => {
  it("returns one plain segment without a query", () => {
    expect(highlightSegments("Oil & filter", "")).toEqual([{ text: "Oil & filter", match: false }]);
    expect(highlightSegments("Oil & filter", "   ")).toEqual([{ text: "Oil & filter", match: false }]);
  });

  it("marks case-insensitive matches and keeps the original casing", () => {
    expect(highlightSegments("Code P0301 and p0301", "p0301")).toEqual([
      { text: "Code ", match: false },
      { text: "P0301", match: true },
      { text: " and ", match: false },
      { text: "p0301", match: true },
    ]);
  });

  it("treats regex characters in the query literally", () => {
    expect(highlightSegments("a.b (a+b)", "(a+b)")).toEqual([
      { text: "a.b ", match: false },
      { text: "(a+b)", match: true },
    ]);
    expect(highlightSegments("axb", "a.b")).toEqual([{ text: "axb", match: false }]);
  });

  it("returns plain text when nothing matches and handles empty text", () => {
    expect(highlightSegments("brake pads", "xyz")).toEqual([{ text: "brake pads", match: false }]);
    expect(highlightSegments("", "x")).toEqual([]);
  });

  it("joins back to the original text", () => {
    const text = "Interstate 98R battery, interstate";
    expect(highlightSegments(text, "interstate").map((s) => s.text).join("")).toBe(text);
  });
});

describe("resultCountText", () => {
  it("pluralises", () => {
    expect(resultCountText(0)).toBe("0 results");
    expect(resultCountText(1)).toBe("1 result");
    expect(resultCountText(12)).toBe("12 results");
    expect(resultCountText(1234)).toBe("1,234 results");
  });
});

describe("paging constant", () => {
  it("is 50 per page (FR-24)", () => {
    expect(HISTORY_PAGE_SIZE).toBe(50);
  });
});
