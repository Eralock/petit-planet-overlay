import { useCallback, useEffect, useMemo, useState } from "react";
import { dbClient } from "../../db/client";
import type { Entry } from "../../db/types";
import { EntryDetailDrawer } from "../compendium/EntryDetailDrawer";
import { NeighborsGrid } from "./NeighborsGrid";
import { NeighborsHeader, type NeighborsSubView } from "./NeighborsHeader";
import { ZonesGrid } from "./ZonesGrid";
import { isBirthdayToday, parseNeighborMetadata } from "./neighborUtils";

interface NeighborsViewProps {
  searchQuery: string;
  focusedEntryId?: string | null;
  onClearFocusedEntry?: () => void;
  onOpenMapZone?: (zoneName: string) => void;
}

const FETCH_LIMIT = 250;

export function NeighborsView({
  searchQuery,
  focusedEntryId,
  onClearFocusedEntry,
  onOpenMapZone,
}: NeighborsViewProps) {
  const [activeView, setActiveView] = useState<NeighborsSubView>("neighbors");
  const [neighbors, setNeighbors] = useState<Entry[]>([]);
  const [zones, setZones] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<Entry | null>(null);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      const isBrowserPreview =
        typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
      if (isBrowserPreview) {
        if (!cancelled) {
          setNeighbors([]);
          setZones([]);
          setLoading(false);
          setLoadError(null);
        }
        return;
      }

      setLoading(true);
      setLoadError(null);
      try {
        const [neighborRows, zoneRows, isletRows] = await Promise.all([
          dbClient.searchAll("", "neighbor", FETCH_LIMIT),
          dbClient.searchAll("", "zone", FETCH_LIMIT),
          dbClient.searchAll("", "islet", FETCH_LIMIT),
        ]);
        if (cancelled) return;
        setNeighbors(neighborRows);
        setZones([...zoneRows, ...isletRows]);
      } catch (err) {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadData();

    return () => {
      cancelled = true;
    };
  }, []);

  // Ouverture directe d'un voisin ou d'une zone depuis la recherche rapide globale
  useEffect(() => {
    if (!focusedEntryId) return;
    const foundNeighbor = neighbors.find((item) => item.id === focusedEntryId);
    if (foundNeighbor) {
      setActiveView("neighbors");
      setSelectedEntry(foundNeighbor);
      onClearFocusedEntry?.();
      return;
    }
    const foundZone = zones.find((item) => item.id === focusedEntryId);
    if (foundZone) {
      setActiveView("zones");
      setSelectedEntry(foundZone);
      onClearFocusedEntry?.();
    }
  }, [focusedEntryId, neighbors, zones, onClearFocusedEntry]);

  const birthdaysTodayCount = useMemo(() => {
    const now = new Date();
    let count = 0;
    for (const entry of neighbors) {
      const meta = parseNeighborMetadata(entry);
      if (isBirthdayToday(meta.birthday, now).isToday) {
        count += 1;
      }
    }
    return count;
  }, [neighbors]);

  const handleToggleCollected = useCallback(async (id: string) => {
    setTogglingIds((prev) => new Set(prev).add(id));

    const flip = (list: Entry[]) =>
      list.map((item) =>
        item.id === id ? { ...item, isCollected: !item.isCollected } : item,
      );

    setNeighbors(flip);
    setZones(flip);
    setSelectedEntry((prev) =>
      prev && prev.id === id
        ? { ...prev, isCollected: !prev.isCollected }
        : prev,
    );

    try {
      const nextState = await dbClient.toggleCollected(id);
      const syncExact = (list: Entry[]) =>
        list.map((item) =>
          item.id === id ? { ...item, isCollected: nextState } : item,
        );
      setNeighbors(syncExact);
      setZones(syncExact);
      setSelectedEntry((prev) =>
        prev && prev.id === id ? { ...prev, isCollected: nextState } : prev,
      );
    } catch {
      setNeighbors(flip);
      setZones(flip);
      setSelectedEntry((prev) =>
        prev && prev.id === id
          ? { ...prev, isCollected: !prev.isCollected }
          : prev,
      );
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <NeighborsHeader
        activeView={activeView}
        onChangeView={setActiveView}
        neighborsCount={neighbors.length}
        birthdaysTodayCount={birthdaysTodayCount}
        zonesCount={zones.length}
      />

      {loadError && (
        <div className="rounded-[var(--radius-card)] border border-plum/50 bg-plum/10 px-3.5 py-2.5 text-xs text-plum">
          Erreur de chargement SQLite : {loadError}
        </div>
      )}

      {activeView === "neighbors" ? (
        <NeighborsGrid
          entries={neighbors}
          searchQuery={searchQuery}
          loading={loading}
          onSelectEntry={setSelectedEntry}
        />
      ) : (
        <ZonesGrid
          entries={zones}
          searchQuery={searchQuery}
          loading={loading}
          onSelectEntry={setSelectedEntry}
          onOpenMapZone={onOpenMapZone}
        />
      )}

      <EntryDetailDrawer
        entry={selectedEntry}
        isToggling={selectedEntry ? togglingIds.has(selectedEntry.id) : false}
        onClose={() => setSelectedEntry(null)}
        onToggleCollected={handleToggleCollected}
      />
    </div>
  );
}
