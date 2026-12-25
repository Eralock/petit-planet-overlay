import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { dbClient } from "../../db/client";
import type { Entry, SyncProgress, SyncReport } from "../../db/types";
import {
  COMPENDIUM_CATEGORIES,
  type CompendiumCategory,
} from "../../theme/navigation";
import type { UiThemeId } from "../../theme/themes";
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
  theme: UiThemeId;
  category: CompendiumCategory;
  searchQuery: string;
  focusedEntryId?: string | null;
  onClearFocusedEntry?: () => void;
  onSelectCategory?: (category: CompendiumCategory) => void;
}

const PAGE_SIZE = 40;
const SEARCH_DEBOUNCE_MS = 150;
const FETCH_LIMIT = 250;

const BROWSER_PREVIEW_FISH_SUMMER: Entry[] = [
  {
    id: "preview-carpe-corail",
    category: "fish",
    nameFr: "Carpe Corail",
    nameEn: "Coral Carp",
    location: "Crique Corail",
    region: "Lagune Est",
    season: "Été",
    timeWindow: "Matin",
    weather: "Soleil",
    sellPrice: 450,
    metadataJson: JSON.stringify({
      rarity: "Commun",
      thumbUrl: "/theme/summer/fish-carpe-corail.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-25",
  },
  {
    id: "preview-gobie-lagon",
    category: "fish",
    nameFr: "Gobie Lagon",
    nameEn: "Lagoon Goby",
    location: "Récif Turquoise",
    region: "Lagune Sud",
    season: "Été",
    timeWindow: "Jour",
    weather: "Clair",
    sellPrice: 1200,
    metadataJson: JSON.stringify({
      rarity: "Rare",
      thumbUrl: "/theme/summer/fish-gobie-lagon.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-25",
  },
  {
    id: "preview-koi-sables",
    category: "fish",
    nameFr: "Koi des Sables",
    nameEn: "Sand Koi",
    location: "Plage Dorée",
    region: "Baie d'Ambre",
    season: "Été",
    timeWindow: "Soir",
    weather: "Soleil",
    sellPrice: 2400,
    metadataJson: JSON.stringify({
      rarity: "Épique",
      thumbUrl: "/theme/summer/fish-koi-sables.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-25",
  },
  {
    id: "preview-vairon-azur",
    category: "fish",
    nameFr: "Vairon Azur",
    nameEn: "Azure Minnow",
    location: "Anse Claire",
    region: "Rivage Nord",
    season: "Été",
    timeWindow: "Jour",
    weather: "Clair",
    sellPrice: 350,
    metadataJson: JSON.stringify({
      rarity: "Commun",
      thumbUrl: "/theme/summer/fish-vairon-azur.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-25",
  },
  {
    id: "preview-loche-coquillage",
    category: "fish",
    nameFr: "Loche Coquillage",
    nameEn: "Shell Loach",
    location: "Sables Blancs",
    region: "Lagune Ouest",
    season: "Été",
    timeWindow: "Matin",
    weather: "Brise",
    sellPrice: 600,
    metadataJson: JSON.stringify({
      rarity: "Peu commun",
      thumbUrl: "/theme/summer/fish-loche-coquillage.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-25",
  },
  {
    id: "preview-dorade-solaire",
    category: "fish",
    nameFr: "Dorade Solaire",
    nameEn: "Solar Bream",
    location: "Mer Solaire",
    region: "Cap Tropical",
    season: "Été",
    timeWindow: "Soir",
    weather: "Étoilé",
    sellPrice: 3100,
    metadataJson: JSON.stringify({
      rarity: "Légendaire",
      thumbUrl: "/theme/summer/fish-dorade-solaire.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-25",
  },
];

const BROWSER_PREVIEW_FISH_HALLOWEEN: Entry[] = [
  {
    id: "preview-carpe-fantome",
    category: "fish",
    nameFr: "Carpe Fantôme",
    nameEn: "Phantom Carp",
    location: "Étang des Brumes",
    region: "Bois d'Automne",
    season: "Automne",
    timeWindow: "Nuit",
    weather: "Brume",
    sellPrice: 450,
    metadataJson: JSON.stringify({
      rarity: "Commun",
      thumbUrl: "/theme/halloween/fish-carpe-fantome.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-24",
  },
  {
    id: "preview-gobie-citrouille",
    category: "fish",
    nameFr: "Gobie Citrouille",
    nameEn: "Pumpkin Goby",
    location: "Ruisseau des Courges",
    region: "Hameau d'Automne",
    season: "Automne",
    timeWindow: "Soir",
    weather: "Clair",
    sellPrice: 1200,
    metadataJson: JSON.stringify({
      rarity: "Rare",
      thumbUrl: "/theme/halloween/fish-gobie-citrouille.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-24",
  },
  {
    id: "preview-koi-eclipse",
    category: "fish",
    nameFr: "Koi Éclipse",
    nameEn: "Eclipse Koi",
    location: "Bassin de la Pleine Lune",
    region: "Sanctuaire Nocturne",
    season: "Automne",
    timeWindow: "Nuit",
    weather: "Étoilé",
    sellPrice: 2400,
    metadataJson: JSON.stringify({
      rarity: "Épique",
      thumbUrl: "/theme/halloween/fish-koi-eclipse.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-24",
  },
  {
    id: "preview-vairon-ambre",
    category: "fish",
    nameFr: "Vairon Ambre",
    nameEn: "Amber Minnow",
    location: "Rivière d'Érable",
    region: "Bois d'Automne",
    season: "Automne",
    timeWindow: "Jour",
    weather: "Clair",
    sellPrice: 350,
    metadataJson: JSON.stringify({
      rarity: "Commun",
      thumbUrl: "/theme/halloween/fish-vairon-ambre.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-24",
  },
  {
    id: "preview-loche-lunaire",
    category: "fish",
    nameFr: "Loche Lunaire",
    nameEn: "Lunar Loach",
    location: "Mare du Saule",
    region: "Vallée Sereine",
    season: "Automne",
    timeWindow: "Soir",
    weather: "Nuageux",
    sellPrice: 600,
    metadataJson: JSON.stringify({
      rarity: "Peu commun",
      thumbUrl: "/theme/halloween/fish-loche-lunaire.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-24",
  },
  {
    id: "preview-dorade-astrale",
    category: "fish",
    nameFr: "Dorade Astrale",
    nameEn: "Astral Bream",
    location: "Mer Stellaire",
    region: "Rivage Sud",
    season: "Hiver",
    timeWindow: "Nuit",
    weather: "Pluie",
    sellPrice: 3100,
    metadataJson: JSON.stringify({
      rarity: "Légendaire",
      thumbUrl: "/theme/halloween/fish-dorade-astrale.png",
    }),
    sourceUrl: "",
    isUserVerified: true,
    isCollected: true,
    updatedAt: "2026-12-24",
  },
];

const BROWSER_PREVIEW_FISH_SAKURA: Entry[] = [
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
  theme,
  category,
  searchQuery,
  focusedEntryId,
  onClearFocusedEntry,
  onSelectCategory,
}: CompendiumViewProps) {
  const previewFishList =
    theme === "summer"
      ? BROWSER_PREVIEW_FISH_SUMMER
      : theme === "halloween"
        ? BROWSER_PREVIEW_FISH_HALLOWEEN
        : BROWSER_PREVIEW_FISH_SAKURA;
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
              ? previewFishList.filter(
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
  }, [category, debouncedQuery, reloadNonce, previewFishList]);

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
      const order = new Map(previewFishList.map((e, i) => [e.id, i]));
      return [...filtered].sort(
        (a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99),
      );
    }
    return filtered;
  }, [entries, filters, category, previewFishList]);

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
        theme={theme}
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

      {/* Ligne de filtres pilules fidèle à la maquette */}
      <section
        aria-label="Filtres du compendium"
        className="my-3 flex items-center gap-2"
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

        {onSelectCategory && (
          <PillSelect
            label={
              COMPENDIUM_CATEGORIES.find((c) => c.id === category)?.label ??
              "Poissons"
            }
            value={category}
            options={COMPENDIUM_CATEGORIES.map((c) => ({
              value: c.id,
              label: c.label,
            }))}
            allowEmpty={false}
            muted
            onChange={(val) => onSelectCategory(val as CompendiumCategory)}
          />
        )}

        <button
          type="button"
          onClick={() => setFilters(EMPTY_FILTERS)}
          className="ml-auto cursor-pointer px-1 text-xs text-[var(--theme-text-muted)] transition-colors hover:text-[var(--theme-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/80"
        >
          Réinitialiser
        </button>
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
              className="h-[164px] animate-pulse rounded-[11px] border border-[var(--theme-card-border-uncollected)] bg-[var(--theme-card-bg-uncollected)]"
            />
          ))}
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="rounded-[11px] border border-[var(--theme-card-border-uncollected)] bg-[var(--theme-card-bg-uncollected)] p-6 text-center">
          <p className="font-display text-base font-semibold text-[var(--theme-text-primary)]">
            Aucune entrée trouvée
          </p>
          <p className="mt-1 text-xs text-[var(--theme-text-muted)]">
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
                theme={theme}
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
                className="cursor-pointer rounded-full border border-[var(--theme-pill-border)] bg-[var(--theme-pill-bg)] px-4 py-1.5 text-xs text-[var(--theme-text-secondary)] transition-colors hover:border-[var(--theme-border-strong)] hover:text-[var(--theme-text-primary)]"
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

type PillOption = string | { value: string; label: string };

function PillSelect({
  label,
  value,
  options,
  onChange,
  allowEmpty = true,
  muted = false,
}: {
  label: string;
  value: string;
  options: PillOption[];
  onChange: (value: string) => void;
  allowEmpty?: boolean;
  muted?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const normalized = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === "string" ? { value: opt, label: opt } : opt,
      ),
    [options],
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const activeOption = normalized.find((opt) => opt.value === value);
  const displayLabel = activeOption ? activeOption.label : label;
  const isFiltered = allowEmpty && value !== "";

  return (
    <div ref={rootRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={normalized.length === 0}
        onClick={() => setOpen((prev) => !prev)}
        className={[
          "inline-flex h-[30px] max-w-[150px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/80 disabled:cursor-not-allowed disabled:opacity-50",
          isFiltered
            ? "border-[var(--theme-pill-active-border)] bg-[var(--theme-pill-active-bg)] text-[var(--theme-text-primary)]"
            : muted
              ? "border-[var(--theme-pill-border)] bg-[var(--theme-pill-bg)] text-[var(--theme-text-muted)] hover:border-[var(--theme-border-strong)] hover:bg-[var(--theme-pill-bg-hover)] hover:text-[var(--theme-text-primary)]"
              : "border-[var(--theme-pill-border)] bg-[var(--theme-pill-bg)] text-[var(--theme-text-secondary)] hover:border-[var(--theme-border-strong)] hover:bg-[var(--theme-pill-bg-hover)] hover:text-[var(--theme-text-primary)]",
        ].join(" ")}
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown
          className={[
            "h-3 w-3 shrink-0 text-[var(--theme-text-muted)] transition-transform duration-150",
            open ? "rotate-180" : "",
          ].join(" ")}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={label}
          className="herbarium-scroll absolute top-[calc(100%+6px)] left-0 z-50 max-h-56 min-w-[136px] overflow-y-auto rounded-xl border border-[var(--theme-popover-border)] bg-[var(--theme-popover-bg)] p-1 shadow-xl backdrop-blur-md"
        >
          {allowEmpty && (
            <button
              type="button"
              role="option"
              aria-selected={value === ""}
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className={[
                "flex w-full cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
                value === ""
                  ? "bg-[var(--theme-pill-active-bg)] font-medium text-[var(--theme-text-primary)]"
                  : "text-[var(--theme-text-muted)] hover:bg-white/5 hover:text-[var(--theme-text-primary)]",
              ].join(" ")}
            >
              Tous ({label})
            </button>
          )}
          {normalized.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={[
                  "flex w-full cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
                  selected
                    ? "bg-[var(--theme-pill-active-bg)] font-medium text-[var(--theme-text-primary)]"
                    : "text-[var(--theme-text-secondary)] hover:bg-white/5 hover:text-[var(--theme-text-primary)]",
                ].join(" ")}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
