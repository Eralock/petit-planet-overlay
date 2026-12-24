import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  FileText,
  Loader2,
  Map as MapIcon,
  Users,
} from "lucide-react";
import { dbClient } from "../../db/client";
import type { Entry, MapPin, MapRecord, Note } from "../../db/types";
import { StellarStarIcon } from "../bookmarks/BookmarkIcons";

export type QuickSearchSelection =
  | { kind: "compendium"; entry: Entry }
  | { kind: "neighbor"; entry: Entry }
  | { kind: "map"; mapName: string }
  | { kind: "note"; noteId: string };

interface QuickSearchDropdownProps {
  query: string;
  open: boolean;
  onSelect: (selection: QuickSearchSelection) => void;
  onAskOracle: (query: string) => void;
  onClose: () => void;
}

interface GroupedResults {
  compendium: Entry[];
  neighbors: Entry[];
  maps: Array<{ id: string; name: string; subtitle: string }>;
  notes: Note[];
}

const EMPTY_RESULTS: GroupedResults = {
  compendium: [],
  neighbors: [],
  maps: [],
  notes: [],
};

const QUICK_SEARCH_DEBOUNCE_MS = 120;

const NEIGHBOR_CATEGORIES = new Set(["neighbor", "zone", "islet"]);

const CATEGORY_BADGES: Record<string, string> = {
  fish: "Poisson",
  bug: "Insecte",
  shore: "Côte",
  crop: "Culture",
  recipe: "Recette",
  item: "Objet",
  custom_ai: "IA",
  neighbor: "Voisin",
  zone: "Zone",
  islet: "Îlot",
};

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function QuickSearchDropdown({
  query,
  open,
  onSelect,
  onAskOracle,
  onClose,
}: QuickSearchDropdownProps) {
  const [debouncedQuery, setDebouncedQuery] = useState(query.trim());
  const [results, setResults] = useState<GroupedResults>(EMPTY_RESULTS);
  const [loading, setLoading] = useState(false);
  const requestIdRef = useRef(0);

  // Debounce 120ms sur la saisie
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDebouncedQuery("");
      setResults(EMPTY_RESULTS);
      setLoading(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, QUICK_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Recherche FTS5 + cartes + notes
  useEffect(() => {
    if (!open || !debouncedQuery) return;
    if (!isTauriRuntime()) {
      setResults(EMPTY_RESULTS);
      setLoading(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    let cancelled = false;
    setLoading(true);

    const run = async () => {
      try {
        const [entries, maps, pins, notes] = await Promise.all([
          dbClient.searchAll(debouncedQuery, undefined, 24).catch(() => [] as Entry[]),
          dbClient.listMaps().catch(() => [] as MapRecord[]),
          dbClient.listMapPins().catch(() => [] as MapPin[]),
          dbClient.listNotes().catch(() => [] as Note[]),
        ]);

        if (cancelled || requestIdRef.current !== reqId) return;

        const qLower = debouncedQuery.toLowerCase();

        const compendium: Entry[] = [];
        const neighbors: Entry[] = [];
        for (const entry of entries) {
          if (NEIGHBOR_CATEGORIES.has(entry.category)) {
            if (neighbors.length < 5) neighbors.push(entry);
          } else {
            if (compendium.length < 6) compendium.push(entry);
          }
        }

        const matchedMaps: Array<{ id: string; name: string; subtitle: string }> =
          [];
        const seenMapIds = new Set<string>();

        for (const m of maps) {
          if (
            m.name.toLowerCase().includes(qLower) ||
            m.slug.toLowerCase().includes(qLower) ||
            m.category.toLowerCase().includes(qLower)
          ) {
            seenMapIds.add(m.id);
            matchedMaps.push({
              id: m.id,
              name: m.name,
              subtitle: `Carte · ${m.category}`,
            });
          }
        }

        for (const pin of pins) {
          if (
            pin.label.toLowerCase().includes(qLower) ||
            pin.notes.toLowerCase().includes(qLower)
          ) {
            const parentMap = maps.find((m) => m.id === pin.mapId);
            if (parentMap && !seenMapIds.has(`pin-${pin.id}`)) {
              seenMapIds.add(`pin-${pin.id}`);
              matchedMaps.push({
                id: `pin-${pin.id}`,
                name: parentMap.name,
                subtitle: `Épingle : ${pin.label}`,
              });
            }
          }
        }

        const matchedNotes = notes
          .filter(
            (n) =>
              n.title.toLowerCase().includes(qLower) ||
              n.content.toLowerCase().includes(qLower),
          )
          .slice(0, 4);

        setResults({
          compendium,
          neighbors,
          maps: matchedMaps.slice(0, 4),
          notes: matchedNotes,
        });
      } finally {
        if (!cancelled && requestIdRef.current === reqId) {
          setLoading(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, open]);

  if (!open || !query.trim()) {
    return null;
  }

  const totalCount =
    results.compendium.length +
    results.neighbors.length +
    results.maps.length +
    results.notes.length;

  return (
    <div
      role="listbox"
      aria-label="Résultats de recherche rapide"
      className="herbarium-scroll absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-[380px] overflow-y-auto rounded-[var(--radius-card)] border border-[var(--theme-popover-border)] bg-[var(--theme-popover-bg)] p-2 text-xs shadow-2xl backdrop-blur-xl"
    >
      {loading && totalCount === 0 && (
        <div className="flex items-center gap-2 px-2.5 py-3 text-parchment-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-bamboo" />
          <span>Recherche FTS5...</span>
        </div>
      )}

      {!loading && totalCount === 0 && (
        <div className="px-2.5 py-2.5 text-parchment-muted">
          Aucun résultat local pour « {query.trim()} ».
        </div>
      )}

      {/* Groupe Compendium */}
      {results.compendium.length > 0 && (
        <div className="mb-1.5">
          <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-bamboo">
            <BookOpen className="h-3 w-3" />
            <span>Compendium ({results.compendium.length})</span>
          </div>
          {results.compendium.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                onSelect({ kind: "compendium", entry });
                onClose();
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-celadon/35"
            >
              <div className="min-w-0">
                <span className="truncate font-medium text-parchment">
                  {entry.nameFr || entry.nameEn}
                </span>
                {(entry.location || entry.timeWindow) && (
                  <p className="truncate text-[11px] text-parchment-muted">
                    {[entry.location, entry.timeWindow].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              <span className="shrink-0 rounded border border-bamboo/35 bg-celadon/30 px-1.5 py-0.5 text-[10px] text-parchment-soft">
                {CATEGORY_BADGES[entry.category] ?? entry.category}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Groupe Voisins & Zones */}
      {results.neighbors.length > 0 && (
        <div className="mb-1.5">
          <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-plum">
            <Users className="h-3 w-3" />
            <span>Voisins & Zones ({results.neighbors.length})</span>
          </div>
          {results.neighbors.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                onSelect({ kind: "neighbor", entry });
                onClose();
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-plum/15"
            >
              <div className="min-w-0">
                <span className="truncate font-medium text-parchment">
                  {entry.nameFr || entry.nameEn}
                </span>
                {entry.region && (
                  <p className="truncate text-[11px] text-parchment-muted">
                    {entry.region}
                  </p>
                )}
              </div>
              <span className="shrink-0 rounded border border-plum/35 bg-plum/15 px-1.5 py-0.5 text-[10px] text-plum">
                {CATEGORY_BADGES[entry.category] ?? entry.category}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Groupe Cartes */}
      {results.maps.length > 0 && (
        <div className="mb-1.5">
          <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-stellar">
            <MapIcon className="h-3 w-3" />
            <span>Cartes ({results.maps.length})</span>
          </div>
          {results.maps.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                onSelect({ kind: "map", mapName: m.name });
                onClose();
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-stellar/15"
            >
              <span className="truncate font-medium text-parchment">
                {m.name}
              </span>
              <span className="shrink-0 text-[10px] text-parchment-muted">
                {m.subtitle}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Groupe Notes */}
      {results.notes.length > 0 && (
        <div className="mb-1.5">
          <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-parchment-soft">
            <FileText className="h-3 w-3 text-bamboo" />
            <span>Notes ({results.notes.length})</span>
          </div>
          {results.notes.map((note) => (
            <button
              key={note.id}
              type="button"
              onClick={() => {
                onSelect({ kind: "note", noteId: note.id });
                onClose();
              }}
              className="flex w-full cursor-pointer flex-col rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-celadon/25"
            >
              <span className="truncate font-medium text-parchment">
                {note.title || "Note sans titre"}
              </span>
              {note.content && (
                <span className="truncate text-[11px] text-parchment-muted">
                  {note.content}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Raccourci bascule vers Oracle IA */}
      <div className="mt-1 border-t border-border-subtle pt-1.5">
        <button
          type="button"
          onClick={() => {
            onAskOracle(query.trim());
            onClose();
          }}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-stellar transition-colors hover:bg-stellar/15"
        >
          <StellarStarIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            Interroger l'Oracle IA sur « {query.trim()} »
          </span>
        </button>
      </div>
    </div>
  );
}
