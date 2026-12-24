import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { dbClient } from "../../db/client";
import type { Entry, SyncProgress, SyncReport } from "../../db/types";
import {
  COMPENDIUM_CATEGORIES,
  type CompendiumCategory,
} from "../../theme/navigation";
import { CompendiumCard } from "./CompendiumCard";
import { CompendiumHeader } from "./CompendiumHeader";
import { EntryDetailDrawer } from "./EntryDetailDrawer";
import {
  EMPTY_FILTERS,
  extractFilterOptions,
  filterEntries,
  hasActiveFilters,
  type CompendiumFilters,
} from "./compendiumUtils";

interface CompendiumViewProps {
  category: CompendiumCategory;
  searchQuery: string;
  focusedEntryId?: string | null;
  onClearFocusedEntry?: () => void;
  onSelectCategory?: (category: CompendiumCategory) => void;
}

const PAGE_SIZE = 40;
const SEARCH_DEBOUNCE_MS = 150;
const FETCH_LIMIT = 250;

const BROWSER_PREVIEW_FISH: Entry[] = [
  {
    id: "preview-carpe-celadon",
    category: "fish",
    nameFr: "Carpe Céladon",
    nameEn: "Celadon Carp",
    location: "Rivière Céladon",
    region: "Vallée Bambou",
    season: "Printemps",
    timeWindow: "Matin",
    weather: "Clair",
    sellPrice: 450,
    metadataJson: JSON.stringify({
      rarity: "Commun",
      thumbUrl: "/theme/sakura/fish-carpe-celadon.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-23",
  },
  {
    id: "preview-gobie-stellaire",
    category: "fish",
    nameFr: "Gobie Stellaire",
    nameEn: "Starry Goby",
    location: "Étang des Lucioles",
    region: "Clairière Nord",
    season: "Été",
    timeWindow: "Nuit",
    weather: "Clair",
    sellPrice: 1200,
    metadataJson: JSON.stringify({
      rarity: "Rare",
      thumbUrl: "/theme/sakura/fish-gobie-stellaire.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-23",
  },
  {
    id: "preview-koi-lunaire",
    category: "fish",
    nameFr: "Koi Lunaire",
    nameEn: "Lunar Koi",
    location: "Bassin du Sanctuaire",
    region: "Colline Sakura",
    season: "Automne",
    timeWindow: "Nuit",
    weather: "Pluie",
    sellPrice: 2400,
    metadataJson: JSON.stringify({
      rarity: "Épique",
      thumbUrl: "/theme/sakura/fish-koi-lunaire.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: false,
    updatedAt: "2026-12-23",
  },
  {
    id: "preview-vairon-sakura",
    category: "fish",
    nameFr: "Vairon Sakura",
    nameEn: "Sakura Minnow",
    location: "Ruisseau Rose",
    region: "Colline Sakura",
    season: "Printemps",
    timeWindow: "Jour",
    weather: "Clair",
    sellPrice: 350,
    metadataJson: JSON.stringify({
      rarity: "Commun",
      thumbUrl: "/theme/sakura/fish-vairon-sakura.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-23",
  },
  {
    id: "preview-loche-bambou",
    category: "fish",
    nameFr: "Loche Bambou",
    nameEn: "Bamboo Loach",
    location: "Bosquet Calme",
    region: "Vallée Bambou",
    season: "Été",
    timeWindow: "Jour",
    weather: "Nuageux",
    sellPrice: 600,
    metadataJson: JSON.stringify({
      rarity: "Peu commun",
      thumbUrl: "/theme/sakura/fish-loche-bambou.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-23",
  },
  {
    id: "preview-dorade-astrale",
    category: "fish",
    nameFr: "Dorade Astrale",
    nameEn: "Astral Bream",
    location: "Mer Stellaire",
    region: "Rivage Sud",
    season: "Hiver",
    timeWindow: "Soir",
    weather: "Étoilé",
    sellPrice: 3100,
    metadataJson: JSON.stringify({
      rarity: "Légendaire",
      thumbUrl: "/theme/sakura/fish-dorade-astrale.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: false,
    updatedAt: "2026-12-23",
  },
];

export function CompendiumView({
  category,
  searchQuery,
  focusedEntryId,
  onClearFocusedEntry,
  onSelectCategory,
}: CompendiumViewProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [debouncedQuery, setDebouncedQuery] = useState(searchQuery);
  const [filters, setFilters] = useState<CompendiumFilters>(EMPTY_FILTERS);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(() => new Set());
  const [toggleError, setToggleError] = useState<string | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [syncReport, setSyncReport] = useState<SyncReport | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const requestIdRef = useRef(0);
  const syncLockRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    setFilters(EMPTY_FILTERS);
    setVisibleCount(PAGE_SIZE);
    setSelectedEntryId(null);
  }, [category]);

  useEffect(() => {
    if (!focusedEntryId) return;
    const match = entries.find((item) => item.id === focusedEntryId);
    if (match) {
      setSelectedEntryId(match.id);
      onClearFocusedEntry?.();
    }
  }, [focusedEntryId, entries, onClearFocusedEntry]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [debouncedQuery, filters]);

  useEffect(() => {
    const currentRequestId = ++requestIdRef.current;
    let cancelled = false;

    const loadEntries = async () => {
      const isBrowserPreview =
        typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
      if (isBrowserPreview) {
        if (!cancelled && requestIdRef.current === currentRequestId) {
          const q = debouncedQuery.trim().toLowerCase();
          const previewList =
            category === "fish"
              ? BROWSER_PREVIEW_FISH.filter(
                  (item) =>
                    !q ||
                    item.nameFr.toLowerCase().includes(q) ||
                    item.location.toLowerCase().includes(q),
                )
              : [];
          setEntries(previewList);
          setLoading(false);
          setLoadError(null);
        }
        return;
      }

      setLoading(true);
      setLoadError(null);
      try {
        const result = await dbClient.searchAll(
          debouncedQuery,
          category,
          FETCH_LIMIT,
        );
        if (cancelled || requestIdRef.current !== currentRequestId) {
          return;
        }
        setEntries(result);
      } catch (err) {
        if (cancelled || requestIdRef.current !== currentRequestId) {
          return;
        }
        setLoadError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled && requestIdRef.current === currentRequestId) {
          setLoading(false);
        }
      }
    };

    void loadEntries();

    return () => {
      cancelled = true;
    };
  }, [category, debouncedQuery, reloadNonce]);

  useEffect(() => {
    const isBrowserPreview =
      typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
    if (isBrowserPreview) return;

    let unlisten: (() => void) | null = null;
    let active = true;

    void dbClient
      .onSyncProgress((progress) => {
        if (active) {
          setSyncProgress(progress);
        }
      })
      .then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      if (unlisten) unlisten();
    };
  }, []);

  const filterOptions = useMemo(() => extractFilterOptions(entries), [entries]);

  const filteredEntries = useMemo(() => {
    const isBrowserPreview =
      typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
    const filtered = filterEntries(entries, filters, category);
    if (isBrowserPreview && category === "fish" && !hasActiveFilters(filters)) {
      const order = new Map(BROWSER_PREVIEW_FISH.map((e, i) => [e.id, i]));
      return [...filtered].sort(
        (a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99),
      );
    }
    return filtered;
  }, [entries, filters, category]);

  const collectedCount = useMemo(
    () => entries.filter((entry) => entry.isCollected).length,
    [entries],
  );

  const visibleEntries = useMemo(
    () => filteredEntries.slice(0, visibleCount),
    [filteredEntries, visibleCount],
  );

  const hasMore = visibleCount < filteredEntries.length;

  useEffect(() => {
    if (!hasMore) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (observerEntries) => {
        if (observerEntries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) =>
            Math.min(prev + PAGE_SIZE, filteredEntries.length),
          );
        }
      },
      { rootMargin: "140px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, filteredEntries.length]);

  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.id === selectedEntryId) ?? null,
    [entries, selectedEntryId],
  );

  const handleToggleCollected = useCallback(
    async (id: string) => {
      if (togglingIds.has(id)) return;
      const target = entries.find((entry) => entry.id === id);
      if (!target) return;

      const previousValue = target.isCollected;
      const nextValue = !previousValue;
      setToggleError(null);

      setEntries((prev) =>
        prev.map((entry) =>
          entry.id === id ? { ...entry, isCollected: nextValue } : entry,
        ),
      );

      const isBrowserPreview =
        typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
      if (isBrowserPreview) {
        return;
      }

      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });

      try {
        const updated = await dbClient.toggleCollected(id);
        setEntries((prev) =>
          prev.map((entry) =>
            entry.id === id ? { ...entry, isCollected: updated } : entry,
          ),
        );
      } catch (err) {
        setEntries((prev) =>
          prev.map((entry) =>
            entry.id === id ? { ...entry, isCollected: previousValue } : entry,
          ),
        );
        setToggleError(
          err instanceof Error
            ? err.message
            : "Impossible de mettre à jour le statut musée.",
        );
      } finally {
        setTogglingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    },
    [entries, togglingIds],
  );

  const handleSyncWikis = useCallback(async () => {
    if (syncLockRef.current) return;
    syncLockRef.current = true;
    setIsSyncing(true);
    setSyncError(null);
    setSyncReport(null);
    setSyncProgress(null);

    try {
      const report = await dbClient.syncWikis(false);
      setSyncReport(report);
      setReloadNonce((prev) => prev + 1);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    } finally {
      syncLockRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  const updateFilter = <K extends keyof CompendiumFilters>(
    key: K,
    value: CompendiumFilters[K],
  ) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div>
      <CompendiumHeader
        category={category}
        totalCount={entries.length}
        collectedCount={collectedCount}
        filteredCount={filteredEntries.length}
        isSyncing={isSyncing}
        syncProgress={syncProgress}
        syncReport={syncReport}
        syncError={syncError}
        onSyncWikis={handleSyncWikis}
      />

      {/* Ligne de filtres pilules ultra-épurée */}
      <section
        aria-label="Filtres du compendium"
        className="my-3 flex flex-wrap items-center gap-2"
      >
        <PillSelect
          label="Saison"
          value={filters.season}
          options={filterOptions.seasons}
          onChange={(val) => updateFilter("season", val)}
        />
        <PillSelect
          label="Météo"
          value={filters.weather}
          options={filterOptions.weathers}
          onChange={(val) => updateFilter("weather", val)}
        />
        <PillSelect
          label="Horaire"
          value={filters.timeWindow}
          options={filterOptions.timeWindows}
          onChange={(val) => updateFilter("timeWindow", val)}
        />
        <PillSelect
          label="Rareté"
          value={filters.rarity}
          options={filterOptions.rarities}
          onChange={(val) => updateFilter("rarity", val)}
        />

        <button
          type="button"
          onClick={() => setFilters(EMPTY_FILTERS)}
          className="cursor-pointer px-2 text-xs text-[#9DB3AC] transition-colors hover:text-[#F6F1E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C057]/80"
        >
          Réinitialiser
        </button>

        {onSelectCategory && (
          <div className="relative ml-auto">
            <select
              aria-label="Catégorie du compendium"
              value={category}
              onChange={(event) =>
                onSelectCategory(event.target.value as CompendiumCategory)
              }
              className="h-[30px] cursor-pointer appearance-none rounded-full border border-[#84ABA0]/30 bg-[#2E4641]/90 pr-7 pl-3.5 text-xs text-[#E8E3D9] transition-colors hover:border-[#D4BC82]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C057]/80"
            >
              {COMPENDIUM_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id} className="bg-[#223633]">
                  {cat.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#A3B6AF]"
              aria-hidden="true"
            />
          </div>
        )}
      </section>

      {toggleError && (
        <div
          role="alert"
          className="mb-3 rounded-lg border border-plum/55 bg-plum/15 px-3 py-2 text-xs text-parchment"
        >
          {toggleError}
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="mb-3 rounded-lg border border-plum/55 bg-plum/15 px-3 py-2 text-xs text-parchment"
        >
          Erreur SQLite : {loadError}
        </div>
      )}

      {/* Grille 3 colonnes × 2 rangées */}
      {loading && entries.length === 0 ? (
        <div className="grid grid-cols-3 gap-3.5">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-[164px] animate-pulse rounded-[11px] border border-[#9AB6AD]/25 bg-[#304A45]/60"
            />
          ))}
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="rounded-[11px] border border-[#9AB6AD]/30 bg-[#304A45]/78 p-6 text-center">
          <p className="font-display text-base font-semibold text-[#F6F1E7]">
            Aucune entrée trouvée
          </p>
          <p className="mt-1 text-xs text-[#A3B6AF]">
            {entries.length === 0
              ? "La base locale est vide pour cette catégorie. Lance « Sync Wikis » pour importer les données."
              : "Ajuste les filtres actifs ou la recherche du dock."}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3.5">
            {visibleEntries.map((entry) => (
              <CompendiumCard
                key={entry.id}
                entry={entry}
                isToggling={togglingIds.has(entry.id)}
                onSelect={(item) => setSelectedEntryId(item.id)}
                onToggleCollected={(id) => {
                  void handleToggleCollected(id);
                }}
              />
            ))}
          </div>

          {hasMore && (
            <div
              ref={sentinelRef}
              className="flex flex-col items-center gap-2 py-2.5"
            >
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) =>
                    Math.min(prev + PAGE_SIZE, filteredEntries.length),
                  )
                }
                className="cursor-pointer rounded-full border border-[#84ABA0]/30 bg-[#2E4641]/90 px-4 py-1.5 text-xs text-[#E8E3D9] transition-colors hover:border-[#D4BC82]/60 hover:text-[#F6F1E7]"
              >
                Afficher plus (
                {Math.min(PAGE_SIZE, filteredEntries.length - visibleCount)} sur{" "}
                {filteredEntries.length - visibleCount} restants)
              </button>
            </div>
          )}
        </>
      )}

      <EntryDetailDrawer
        entry={selectedEntry}
        isToggling={selectedEntry ? togglingIds.has(selectedEntry.id) : false}
        onClose={() => setSelectedEntryId(null)}
        onToggleCollected={(id) => {
          void handleToggleCollected(id);
        }}
      />
    </div>
  );
}

function PillSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative inline-flex items-center">
      <select
        aria-label={label}
        value={value}
        disabled={options.length === 0}
        onChange={(event) => onChange(event.target.value)}
        className="h-[30px] max-w-[140px] cursor-pointer appearance-none rounded-full border border-[#84ABA0]/30 bg-[#2E4641]/90 pr-7 pl-3.5 text-xs text-[#E8E3D9] transition-colors hover:border-[#D4BC82]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C057]/80 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value="" className="bg-[#223633]">
          {label}
        </option>
        {options.map((opt) => (
          <option key={opt} value={opt} className="bg-[#223633]">
            {opt}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#A3B6AF]"
        aria-hidden="true"
      />
    </div>
  );
}
