import { invoke } from "@tauri-apps/api/core";
import {
  Crosshair,
  ExternalLink,
  Layers,
  Loader2,
  Map as MapIcon,
  Plus,
  Settings2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { dbClient } from "../../db/client";
import type {
  Entry,
  MapPin,
  MapRecord,
  UpsertMapInput,
  UpsertMapPinInput,
} from "../../db/types";
import { AddMapModal } from "./AddMapModal";
import {
  MapCanvas,
  PIN_CATEGORIES,
  PinCategoryIcon,
  type PinCategoryId,
} from "./MapCanvas";
import { MapPinModal } from "./MapPinModal";

interface MapViewProps {
  searchQuery: string;
  focusedZone: string | null;
}

const CATEGORY_ORDER: Record<string, number> = {
  home: 0,
  bazaar: 1,
  islet: 2,
  seasonal: 3,
  world: 4,
  custom: 5,
};

const BROWSER_FALLBACK_MAPS: MapRecord[] = [
  {
    id: "map-home",
    slug: "home",
    name: "Planète Natale",
    category: "home",
    imageSource:
      "https://img.petitplanet.guide/s_3v38401a1f3y61/launch-gameplay-planet.4ceb3d2042.webp",
    webEmbedUrl: "https://petitplanet.eu/",
    width: 1024,
    height: 1024,
  },
  {
    id: "map-bazaar",
    slug: "bazaar",
    name: "Grand Bazar",
    category: "bazaar",
    imageSource:
      "https://img.petitplanet.guide/s_3v38401a1f3y61/hub-starsea.0767603a1d.webp",
    webEmbedUrl: "https://petitplanet.eu/",
    width: 1024,
    height: 1024,
  },
  {
    id: "map-starsea-hexia",
    slug: "starsea-hexia",
    name: "Mer Stellaire · Hexia",
    category: "islet",
    imageSource:
      "https://img.petitplanet.guide/s_3v38401a1f3y61/galaxy-hexia.2d6ef8d05a.webp",
    webEmbedUrl: "https://petitplanet.ink/database/islets/#s-hexia-zone-h83",
    width: 1024,
    height: 1024,
  },
  {
    id: "map-starsea-taffeh",
    slug: "starsea-taffeh",
    name: "Mer Stellaire · Taffeh",
    category: "islet",
    imageSource:
      "https://img.petitplanet.guide/s_3v38401a1f3y61/galaxy-taffeh.317c3f2144.webp",
    webEmbedUrl: "https://petitplanet.ink/database/islets/#s-taffeh-zone-t31",
    width: 1024,
    height: 1024,
  },
  {
    id: "map-starsea-atlas",
    slug: "starsea-atlas",
    name: "Mer Stellaire · Atlas Complet (36 Îlots)",
    category: "islet",
    imageSource:
      "https://img.petitplanet.guide/s_3v38401a1f3y61/launch-gameplay-starsea.f2acac4023.webp",
    webEmbedUrl: "https://petitplanet.ink/database/islets/",
    width: 1024,
    height: 1024,
  },
  {
    id: "map-community-eu",
    slug: "community-eu",
    name: "Carte Interactive Communautaire",
    category: "custom",
    imageSource: "https://petitplanet.eu/images/og/islets-en.png",
    webEmbedUrl: "https://petitplanet.eu/islets",
    width: 1024,
    height: 1024,
  },
];

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function sortMaps(list: MapRecord[]): MapRecord[] {
  return [...list].sort((a, b) => {
    const orderA = CATEGORY_ORDER[a.category] ?? 99;
    const orderB = CATEGORY_ORDER[b.category] ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name, "fr", { sensitivity: "base" });
  });
}

function getMapCategoryShortLabel(category: string): string {
  switch (category) {
    case "home":
      return "Natale";
    case "bazaar":
      return "Bazar";
    case "islet":
      return "Îlot";
    case "seasonal":
      return "Saison";
    default:
      return "Custom";
  }
}

export function MapView({ searchQuery, focusedZone }: MapViewProps) {
  const [maps, setMaps] = useState<MapRecord[]>([]);
  const [activeMapId, setActiveMapId] = useState<string | null>(null);
  const [pins, setPins] = useState<MapPin[]>([]);
  const [linkedEntriesById, setLinkedEntriesById] = useState<Map<string, Entry>>(
    () => new Map(),
  );

  const [loadingMaps, setLoadingMaps] = useState(true);
  const [loadingPins, setLoadingPins] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactions Canvas
  const [placePinMode, setPlacePinMode] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [visibleCategories, setVisibleCategories] = useState<Set<PinCategoryId>>(
    () => new Set(PIN_CATEGORIES.map((c) => c.id)),
  );

  // Modales
  const [mapModalState, setMapModalState] = useState<{
    open: boolean;
    editing: MapRecord | null;
  }>({ open: false, editing: null });

  const [pinModalState, setPinModalState] = useState<{
    open: boolean;
    editing: MapPin | null;
    coords: { x: number; y: number } | null;
  }>({ open: false, editing: null, coords: null });

  // Chargement initial des cartes + cache des entrées DB pour affichage horaires/météo
  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      if (!isTauriRuntime()) {
        if (!cancelled) {
          const sorted = sortMaps(BROWSER_FALLBACK_MAPS);
          setMaps(sorted);
          setActiveMapId((prev) => prev ?? sorted[0]?.id ?? null);
          setLoadingMaps(false);
        }
        return;
      }

      setLoadingMaps(true);
      setError(null);
      try {
        const [mapRows, entryRows] = await Promise.all([
          dbClient.listMaps(),
          dbClient.searchAll("", undefined, 400).catch(() => [] as Entry[]),
        ]);
        if (cancelled) return;

        const sorted = sortMaps(mapRows);
        setMaps(sorted);
        setActiveMapId((prev) =>
          prev && sorted.some((m) => m.id === prev)
            ? prev
            : (sorted[0]?.id ?? null),
        );

        const nextEntries = new Map<string, Entry>();
        for (const entry of entryRows) {
          nextEntries.set(entry.id, entry);
        }
        setLinkedEntriesById(nextEntries);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!cancelled) {
          setLoadingMaps(false);
        }
      }
    };

    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  // Synchronisation avec focusedZone venant de l'onglet Voisins & Zones
  useEffect(() => {
    if (!focusedZone || maps.length === 0) return;
    const target = focusedZone.trim().toLowerCase();
    if (!target) return;
    const match = maps.find(
      (m) =>
        m.name.toLowerCase().includes(target) ||
        m.slug.toLowerCase().includes(target) ||
        target.includes(m.name.toLowerCase()),
    );
    if (match) {
      setActiveMapId(match.id);
    }
  }, [focusedZone, maps]);

  const activeMap = useMemo(
    () => maps.find((m) => m.id === activeMapId) ?? maps[0] ?? null,
    [maps, activeMapId],
  );

  // Chargement des pins à chaque changement de carte
  useEffect(() => {
    setSelectedPinId(null);
    setPlacePinMode(false);

    if (!activeMap) {
      setPins([]);
      return;
    }

    if (!isTauriRuntime()) {
      setPins([]);
      return;
    }

    let cancelled = false;
    setLoadingPins(true);
    dbClient
      .listMapPins(activeMap.id)
      .then((rows) => {
        if (!cancelled) {
          setPins(rows);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPins(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeMap?.id]);

  // Compteurs de pins par catégorie sur la carte active
  const pinCountsByCategory = useMemo(() => {
    const counts: Record<PinCategoryId, number> = {
      fish: 0,
      bug: 0,
      shore: 0,
      neighbor: 0,
      resource: 0,
      custom: 0,
    };
    for (const pin of pins) {
      const cat = (PIN_CATEGORIES.some((c) => c.id === pin.category)
        ? pin.category
        : "custom") as PinCategoryId;
      counts[cat] += 1;
    }
    return counts;
  }, [pins]);

  const toggleCategoryLayer = useCallback((cat: PinCategoryId) => {
    setVisibleCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  }, []);

  const handleToggleAllLayers = useCallback(() => {
    setVisibleCategories((prev) =>
      prev.size === PIN_CATEGORIES.length
        ? new Set()
        : new Set(PIN_CATEGORIES.map((c) => c.id)),
    );
  }, []);

  // CRUD Cartes
  const handleSaveMap = useCallback(async (input: UpsertMapInput) => {
    if (!isTauriRuntime()) {
      const saved: MapRecord = {
        id: input.id,
        slug: input.slug,
        name: input.name,
        category: input.category,
        imageSource: input.imageSource ?? "",
        webEmbedUrl: input.webEmbedUrl ?? "",
        width: input.width ?? 1024,
        height: input.height ?? 1024,
      };
      setMaps((prev) => {
        const exists = prev.some((m) => m.id === saved.id);
        return sortMaps(
          exists
            ? prev.map((m) => (m.id === saved.id ? saved : m))
            : [...prev, saved],
        );
      });
      setActiveMapId(saved.id);
      return;
    }

    const saved = await dbClient.upsertMap(input);
    setMaps((prev) => {
      const exists = prev.some((m) => m.id === saved.id);
      return sortMaps(
        exists
          ? prev.map((m) => (m.id === saved.id ? saved : m))
          : [...prev, saved],
      );
    });
    setActiveMapId(saved.id);
  }, []);

  const handleDeleteMap = useCallback(async (mapId: string) => {
    if (isTauriRuntime()) {
      await dbClient.deleteMap(mapId);
    }
    setMaps((prev) => {
      const remaining = prev.filter((m) => m.id !== mapId);
      setActiveMapId((current) =>
        current === mapId ? (remaining[0]?.id ?? null) : current,
      );
      return remaining;
    });
  }, []);

  // CRUD Pins
  const handleSavePin = useCallback(
    async (input: UpsertMapPinInput, linkedEntry: Entry | null) => {
      if (linkedEntry) {
        setLinkedEntriesById((prev) => {
          const next = new Map(prev);
          next.set(linkedEntry.id, linkedEntry);
          return next;
        });
      }

      if (!isTauriRuntime()) {
        const saved: MapPin = {
          id: input.id,
          mapId: input.mapId,
          entryId: input.entryId ?? null,
          label: input.label,
          category: input.category,
          x: input.x,
          y: input.y,
          iconType: input.iconType ?? input.category,
          notes: input.notes ?? "",
        };
        setPins((prev) => {
          const exists = prev.some((p) => p.id === saved.id);
          return exists
            ? prev.map((p) => (p.id === saved.id ? saved : p))
            : [...prev, saved];
        });
        setSelectedPinId(saved.id);
        setPlacePinMode(false);
        return;
      }

      const saved = await dbClient.upsertMapPin(input);
      setPins((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists
          ? prev.map((p) => (p.id === saved.id ? saved : p))
          : [...prev, saved];
      });
      setSelectedPinId(saved.id);
      setPlacePinMode(false);
    },
    [],
  );

  const handleDeletePin = useCallback(async (pinId: string) => {
    if (isTauriRuntime()) {
      await dbClient.deleteMapPin(pinId);
    }
    setPins((prev) => prev.filter((p) => p.id !== pinId));
    setSelectedPinId((prev) => (prev === pinId ? null : prev));
  }, []);

  const handleOpenExternalUrl = useCallback((url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    if (isTauriRuntime()) {
      void invoke("open_external_url", { url: trimmed }).catch(() => {
        window.open(trimmed, "_blank", "noopener,noreferrer");
      });
    } else {
      window.open(trimmed, "_blank", "noopener,noreferrer");
    }
  }, []);

  if (loadingMaps) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-[var(--radius-card)] border border-border-subtle bg-surface-card text-xs text-parchment-soft">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-stellar" />
        Chargement de l'atlas...
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-2.5">
      {/* Sélecteur multi-cartes en haut */}
      <div className="flex items-center gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-card px-2.5 py-2">
        <div className="herbarium-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
          {maps.map((m) => {
            const isActive = m.id === activeMap?.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveMapId(m.id)}
                className={[
                  "flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  isActive
                    ? "border-stellar/60 bg-stellar/18 text-stellar shadow-xs"
                    : "border-border-subtle bg-ink-deep/65 text-parchment-soft hover:border-border-strong hover:text-parchment",
                ].join(" ")}
              >
                <span className="max-w-[165px] truncate">{m.name}</span>
                <span
                  className={[
                    "rounded px-1 py-0.5 font-mono text-[9px] uppercase",
                    isActive
                      ? "bg-stellar/20 text-stellar"
                      : "bg-surface-elevated text-parchment-muted",
                  ].join(" ")}
                >
                  {getMapCategoryShortLabel(m.category)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1 border-l border-border-subtle pl-2">
          {activeMap && (
            <button
              type="button"
              onClick={() =>
                setMapModalState({ open: true, editing: activeMap })
              }
              title="Configurer la carte active"
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-ink-deep/70 p-1.5 text-parchment-soft transition-colors hover:border-stellar/50 hover:text-stellar"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMapModalState({ open: true, editing: null })}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-bamboo/50 bg-bamboo/15 px-2.5 py-1.5 text-xs font-medium text-bamboo transition-colors hover:bg-bamboo/25"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Carte</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-plum/45 bg-plum/15 px-3 py-1.5 text-xs text-plum">
          <span className="truncate">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="cursor-pointer text-[10px] underline"
          >
            Masquer
          </button>
        </div>
      )}

      {!activeMap ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-8 text-center">
          <MapIcon className="h-8 w-8 text-stellar/60" />
          <p className="text-xs text-parchment-soft">
            Aucune carte configurée. Ajoutez une image locale ou une URL Web-Embed.
          </p>
          <button
            type="button"
            onClick={() => setMapModalState({ open: true, editing: null })}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stellar/60 bg-stellar/18 px-3 py-1.5 text-xs font-medium text-stellar hover:bg-stellar/28"
          >
            <Plus className="h-3.5 w-3.5" />
            Créer une carte
          </button>
        </div>
      ) : (
        <>
          {/* Barre de contrôle : Outils Canvas, Couches & Lien site interactif */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-card px-2.5 py-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-bamboo/40 bg-bamboo/15 px-2.5 py-1 text-[11px] font-medium text-bamboo">
                <MapIcon className="h-3 w-3" />
                <span>Canvas natif</span>
                <span className="font-mono text-[10px] opacity-80">
                  {pins.length}
                </span>
              </span>

              <button
                type="button"
                onClick={() => setPlacePinMode((prev) => !prev)}
                className={[
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  placePinMode
                    ? "border-stellar/70 bg-stellar/22 text-stellar"
                    : "border-border-subtle bg-ink-deep/70 text-parchment-soft hover:border-stellar/45 hover:text-parchment",
                ].join(" ")}
              >
                <Crosshair className="h-3 w-3" />
                <span>{placePinMode ? "Mode pose actif" : "Poser repère"}</span>
              </button>

              {activeMap.webEmbedUrl.trim() && (
                <button
                  type="button"
                  onClick={() => handleOpenExternalUrl(activeMap.webEmbedUrl)}
                  title={activeMap.webEmbedUrl}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stellar/50 bg-stellar/15 px-2.5 py-1 text-[11px] font-medium text-stellar transition-colors hover:bg-stellar/25"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>Ouvrir le site interactif</span>
                </button>
              )}

              {loadingPins && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-parchment-muted" />
              )}
            </div>

            {/* Filtres couches */}
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={handleToggleAllLayers}
                title="Tout afficher / masquer"
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-ink-deep/70 px-1.5 py-1 text-[10px] text-parchment-muted transition-colors hover:text-parchment"
              >
                <Layers className="h-3 w-3" />
              </button>
              {PIN_CATEGORIES.map((cat) => {
                const active = visibleCategories.has(cat.id);
                const count = pinCountsByCategory[cat.id];
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategoryLayer(cat.id)}
                    className={[
                      "inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors",
                      active
                        ? cat.badgeClass
                        : "border-border-subtle/60 bg-ink-deep/45 text-parchment-muted/60 hover:text-parchment-muted",
                    ].join(" ")}
                  >
                    <PinCategoryIcon category={cat.id} className="h-3 w-3" />
                    <span>{cat.label}</span>
                    {count > 0 && (
                      <span className="font-mono text-[9px] opacity-80">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Zone principale : Canvas natif */}
          <MapCanvas
            map={activeMap}
            pins={pins}
            visibleCategories={visibleCategories}
            placePinMode={placePinMode}
            selectedPinId={selectedPinId}
            linkedEntriesById={linkedEntriesById}
            searchQuery={searchQuery}
            onSelectPin={setSelectedPinId}
            onRequestPlacePin={(x, y) =>
              setPinModalState({
                open: true,
                editing: null,
                coords: { x, y },
              })
            }
            onEditPin={(pin) =>
              setPinModalState({
                open: true,
                editing: pin,
                coords: { x: pin.x, y: pin.y },
              })
            }
            onDeletePin={(pin) => {
              void handleDeletePin(pin.id);
            }}
            onOpenEditMap={() =>
              setMapModalState({ open: true, editing: activeMap })
            }
          />
        </>
      )}

      {/* Modale Ajout / Édition de carte */}
      {mapModalState.open && (
        <AddMapModal
          initialMap={mapModalState.editing}
          onClose={() => setMapModalState({ open: false, editing: null })}
          onSave={handleSaveMap}
          onDelete={mapModalState.editing ? handleDeleteMap : undefined}
        />
      )}

      {/* Modale Ajout / Édition de pin */}
      {pinModalState.open && activeMap && (
        <MapPinModal
          mapId={activeMap.id}
          initialPin={pinModalState.editing}
          initialCoords={pinModalState.coords}
          initialLinkedEntry={
            pinModalState.editing?.entryId
              ? (linkedEntriesById.get(pinModalState.editing.entryId) ?? null)
              : null
          }
          onClose={() =>
            setPinModalState({ open: false, editing: null, coords: null })
          }
          onSave={handleSavePin}
          onDelete={pinModalState.editing ? handleDeletePin : undefined}
        />
      )}
    </div>
  );
}
