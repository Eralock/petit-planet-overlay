import { useCallback, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Compass,
  Fish,
  Gem,
  Leaf,
  MapPin,
  Search,
  Sparkles,
} from "lucide-react";
import { dbClient } from "../../db/client";
import type { Entry } from "../../db/types";
import {
  ZONE_SECTORS,
  extractZoneCrossSearchTerms,
  parseZoneMetadata,
  resolveZoneSector,
  type ZoneMetadata,
  type ZoneSectorId,
} from "./neighborUtils";

interface ZonesGridProps {
  entries: Entry[];
  searchQuery: string;
  loading: boolean;
  onSelectEntry: (entry: Entry) => void;
  onOpenMapZone?: (zoneName: string) => void;
}

interface EnrichedZone {
  entry: Entry;
  meta: ZoneMetadata;
  sectorId: ZoneSectorId;
}

const LINKED_CATEGORIES = new Set(["fish", "bug", "shore", "crop", "item"]);

export function ZonesGrid({
  entries,
  searchQuery,
  loading,
  onSelectEntry,
  onOpenMapZone,
}: ZonesGridProps) {
  const [selectedSector, setSelectedSector] = useState<ZoneSectorId | "all">(
    "all",
  );
  const [expandedZoneIds, setExpandedZoneIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [linkedByZone, setLinkedByZone] = useState<Record<string, Entry[]>>({});
  const [loadingZoneIds, setLoadingZoneIds] = useState<Set<string>>(
    () => new Set(),
  );

  const enriched = useMemo<EnrichedZone[]>(() => {
    return entries.map((entry) => {
      const meta = parseZoneMetadata(entry);
      const sectorId = resolveZoneSector(entry, meta);
      return { entry, meta, sectorId };
    });
  }, [entries]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enriched.filter(({ entry, meta, sectorId }) => {
      if (selectedSector !== "all" && sectorId !== selectedSector) {
        return false;
      }
      if (!q) return true;
      return (
        entry.nameFr.toLowerCase().includes(q) ||
        entry.nameEn.toLowerCase().includes(q) ||
        entry.region.toLowerCase().includes(q) ||
        entry.location.toLowerCase().includes(q) ||
        (meta.resources ?? []).some((r) => r.toLowerCase().includes(q)) ||
        (meta.critters ?? []).some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [enriched, selectedSector, searchQuery]);

  const groupedBySector = useMemo(() => {
    return ZONE_SECTORS.map((sector) => ({
      sector,
      items: filtered
        .filter((item) => item.sectorId === sector.id)
        .sort((a, b) =>
          a.entry.nameFr.localeCompare(b.entry.nameFr, "fr", {
            sensitivity: "base",
          }),
        ),
    })).filter((group) => group.items.length > 0);
  }, [filtered]);

  const sectorCounts = useMemo(() => {
    const counts: Record<ZoneSectorId, number> = {
      planet: 0,
      bazaar: 0,
      hexia: 0,
      taffeh: 0,
      starsea: 0,
    };
    for (const item of enriched) {
      counts[item.sectorId] += 1;
    }
    return counts;
  }, [enriched]);

  const loadCrossLinkedEntries = useCallback(
    async (zone: EnrichedZone) => {
      const zoneId = zone.entry.id;
      if (linkedByZone[zoneId] || loadingZoneIds.has(zoneId)) {
        return;
      }

      const isBrowserPreview =
        typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
      if (isBrowserPreview) {
        setLinkedByZone((prev) => ({ ...prev, [zoneId]: [] }));
        return;
      }

      setLoadingZoneIds((prev) => new Set(prev).add(zoneId));
      try {
        const terms = extractZoneCrossSearchTerms(zone.entry, zone.meta);
        const results = await Promise.all(
          terms.map((term) => dbClient.searchAll(term, undefined, 16)),
        );
        const deduped = new Map<string, Entry>();
        for (const list of results) {
          for (const candidate of list) {
            if (
              candidate.id !== zoneId &&
              LINKED_CATEGORIES.has(candidate.category)
            ) {
              deduped.set(candidate.id, candidate);
            }
          }
        }
        setLinkedByZone((prev) => ({
          ...prev,
          [zoneId]: Array.from(deduped.values()).slice(0, 12),
        }));
      } catch {
        setLinkedByZone((prev) => ({ ...prev, [zoneId]: [] }));
      } finally {
        setLoadingZoneIds((prev) => {
          const next = new Set(prev);
          next.delete(zoneId);
          return next;
        });
      }
    },
    [linkedByZone, loadingZoneIds],
  );

  const toggleZoneResources = (zone: EnrichedZone) => {
    const zoneId = zone.entry.id;
    setExpandedZoneIds((prev) => {
      const next = new Set(prev);
      if (next.has(zoneId)) {
        next.delete(zoneId);
      } else {
        next.add(zoneId);
        void loadCrossLinkedEntries(zone);
      }
      return next;
    });
  };

  return (
    <section className="flex flex-col gap-3">
      {/* Filtres par secteur */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-2">
        <button
          type="button"
          onClick={() => setSelectedSector("all")}
          className={[
            "cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
            selectedSector === "all"
              ? "border-stellar/60 bg-stellar/20 text-stellar"
              : "border-border-subtle bg-ink-deep/60 text-parchment-soft hover:text-parchment",
          ].join(" ")}
        >
          Tous ({enriched.length})
        </button>

        {ZONE_SECTORS.map((sector) => (
          <button
            key={sector.id}
            type="button"
            onClick={() => setSelectedSector(sector.id)}
            className={[
              "cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
              selectedSector === sector.id
                ? "border-stellar/60 bg-stellar/20 text-stellar"
                : "border-border-subtle bg-ink-deep/60 text-parchment-soft hover:text-parchment",
            ].join(" ")}
          >
            {sector.label} ({sectorCounts[sector.id]})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-36 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface-card"
            />
          ))}
        </div>
      ) : groupedBySector.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-card px-4 py-10 text-center">
          <Search className="h-5 w-5 text-parchment-muted" />
          <p className="text-xs text-parchment-soft">
            Aucune zone ou îlot trouvé pour cette recherche.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {groupedBySector.map(({ sector, items }) => (
            <div key={sector.id} className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between border-b border-border-subtle/80 pb-1.5">
                <div>
                  <h3 className="font-display text-lg font-semibold text-parchment">
                    {sector.label}
                  </h3>
                  <p className="text-[11px] text-parchment-muted">
                    {sector.subtitle}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-stellar">
                  {items.length} lieu{items.length > 1 ? "x" : ""}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {items.map((zone) => {
                  const { entry, meta } = zone;
                  const isExpanded = expandedZoneIds.has(entry.id);
                  const isLoadingLinked = loadingZoneIds.has(entry.id);
                  const linked = linkedByZone[entry.id] ?? [];

                  return (
                    <article
                      key={entry.id}
                      onClick={() => onSelectEntry(entry)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectEntry(entry);
                        }
                      }}
                      className="group flex cursor-pointer flex-col justify-between gap-2.5 rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-3.5 text-left transition-all duration-150 hover:border-stellar/55 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded border border-stellar/40 bg-stellar/15 px-1.5 py-0.5 text-[10px] font-medium uppercase text-stellar">
                              {entry.category === "islet" ? "Îlot" : "Zone"}
                            </span>
                            {meta.findsCount !== undefined && (
                              <span className="font-mono text-[10px] text-parchment-muted">
                                {meta.findsCount} découvertes
                              </span>
                            )}
                          </div>

                          <h4 className="mt-1 truncate font-display text-base font-semibold text-parchment group-hover:text-stellar">
                            {entry.nameFr}
                          </h4>
                          {entry.nameEn &&
                            entry.nameEn.toLowerCase() !==
                              entry.nameFr.toLowerCase() && (
                              <p className="truncate text-[11px] text-parchment-muted">
                                {entry.nameEn}
                              </p>
                            )}
                        </div>

                        {onOpenMapZone && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenMapZone(entry.nameFr || entry.nameEn);
                            }}
                            title="Centrer dans l'onglet Cartes"
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-stellar/45 bg-stellar/12 px-2 py-1 text-[11px] font-medium text-stellar transition-colors hover:bg-stellar/25"
                          >
                            <Compass className="h-3 w-3" />
                            <span>Carte</span>
                          </button>
                        )}
                      </div>

                      {/* Aperçu spawns / ressources */}
                      {(entry.location ||
                        (meta.resources && meta.resources.length > 0) ||
                        (meta.critters && meta.critters.length > 0)) && (
                        <div className="flex flex-wrap gap-1 text-[11px]">
                          {(meta.critters ?? []).slice(0, 3).map((c) => (
                            <span
                              key={c}
                              className="inline-flex items-center gap-1 rounded border border-bamboo/30 bg-celadon/25 px-1.5 py-0.5 text-[10px] text-bamboo"
                            >
                              <Fish className="h-2.5 w-2.5" />
                              {c}
                            </span>
                          ))}
                          {(meta.resources ?? []).slice(0, 3).map((r) => (
                            <span
                              key={r}
                              className="inline-flex items-center gap-1 rounded border border-border-subtle bg-ink-deep/60 px-1.5 py-0.5 text-[10px] text-parchment-soft"
                            >
                              <Gem className="h-2.5 w-2.5 text-stellar/80" />
                              {r}
                            </span>
                          ))}
                          {!meta.critters?.length &&
                            !meta.resources?.length &&
                            entry.location && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-parchment-soft">
                                <MapPin className="h-3 w-3 text-stellar/75" />
                                {entry.location}
                              </span>
                            )}
                        </div>
                      )}

                      {/* Liaison croisée SQLite */}
                      <div className="border-t border-border-subtle/70 pt-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleZoneResources(zone);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-bamboo hover:text-parchment"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                          <Leaf className="h-3 w-3" />
                          <span>Faune, plantes & minerais liés (SQLite)</span>
                        </button>

                        {isExpanded && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-2 flex flex-wrap gap-1.5"
                          >
                            {isLoadingLinked ? (
                              <span className="text-[11px] text-parchment-muted">
                                Recherche croisée...
                              </span>
                            ) : linked.length === 0 ? (
                              <span className="text-[11px] text-parchment-muted">
                                Aucune entrée liée détectée dans l'index local.
                              </span>
                            ) : (
                              linked.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => onSelectEntry(item)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-bamboo/35 bg-ink-deep/75 px-2 py-0.5 text-[10px] text-parchment-soft transition-colors hover:border-stellar/60 hover:text-parchment"
                                >
                                  <Sparkles className="h-2.5 w-2.5 text-stellar/80" />
                                  <span>{item.nameFr}</span>
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
