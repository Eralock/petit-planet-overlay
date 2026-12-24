import { useState } from "react";
import {
  Check,
  CheckCircle2,
  MapPin as MapPinIcon,
  Sparkles,
} from "lucide-react";
import { dbClient } from "../../db/client";
import type { Entry, EntryCategory, MapRecord } from "../../db/types";
import {
  extractedEntryToUpsertInput,
  type OracleExtractedEntry,
} from "../../services/ai";

interface ExtractedEntryCardProps {
  initialEntry: OracleExtractedEntry;
  onEntrySaved?: (entry: Entry) => void;
  onOpenMapZone?: (zoneOrMapName: string) => void;
}

const CATEGORY_LABELS: Record<EntryCategory, string> = {
  fish: "Poisson",
  bug: "Insecte",
  shore: "Côte",
  neighbor: "Voisin",
  crop: "Culture",
  recipe: "Recette",
  item: "Objet",
  zone: "Zone",
  islet: "Îlot",
  custom_ai: "Info IA",
};

const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS) as EntryCategory[];

function mapCategoryToPinType(category: EntryCategory): string {
  if (category === "fish" || category === "shore") return "fish";
  if (category === "bug") return "bug";
  if (category === "neighbor") return "npc";
  if (category === "crop") return "resource";
  return "custom";
}

export function ExtractedEntryCard({
  initialEntry,
  onEntrySaved,
  onOpenMapZone,
}: ExtractedEntryCardProps) {
  const [draft, setDraft] = useState<OracleExtractedEntry>(initialEntry);
  const [saving, setSaving] = useState(false);
  const [savedEntry, setSavedEntry] = useState<Entry | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [pinPickerOpen, setPinPickerOpen] = useState(false);
  const [maps, setMaps] = useState<MapRecord[]>([]);
  const [selectedMapId, setSelectedMapId] = useState<string>("");
  const [pinning, setPinning] = useState(false);
  const [pinnedMapName, setPinnedMapName] = useState<string | null>(null);

  const confidencePct = Math.round(draft.confidence * 100);

  const persistEntry = async (): Promise<Entry> => {
    const input = extractedEntryToUpsertInput(draft);
    const saved = await dbClient.upsertEntry({
      ...input,
      isUserVerified: true,
    });
    setSavedEntry(saved);
    onEntrySaved?.(saved);
    return saved;
  };

  const handleSaveEntry = async () => {
    setSaving(true);
    setError(null);
    try {
      await persistEntry();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleOpenPinPicker = async () => {
    setError(null);
    if (pinPickerOpen) {
      setPinPickerOpen(false);
      return;
    }
    try {
      const list = await dbClient.listMaps();
      setMaps(list);
      if (list.length > 0 && !selectedMapId) {
        setSelectedMapId(list[0].id);
      }
      setPinPickerOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleConfirmPin = async () => {
    if (!selectedMapId) return;
    setPinning(true);
    setError(null);
    try {
      const entry = savedEntry ?? (await persistEntry());
      const targetMap = maps.find((m) => m.id === selectedMapId);
      const pinId = `pin-ai-${entry.id}-${Date.now().toString(36)}`;
      await dbClient.upsertMapPin({
        id: pinId,
        mapId: selectedMapId,
        entryId: entry.id,
        label: entry.nameFr || entry.nameEn,
        category: mapCategoryToPinType(entry.category),
        x: 50,
        y: 50,
        iconType: mapCategoryToPinType(entry.category),
        notes: [draft.location, draft.time_window, draft.summary]
          .filter(Boolean)
          .join(" · "),
      });
      setPinnedMapName(targetMap?.name ?? "Carte");
      setPinPickerOpen(false);
      if (targetMap && onOpenMapZone) {
        onOpenMapZone(targetMap.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPinning(false);
    }
  };

  return (
    <div className="mt-3 rounded-[var(--radius-card)] border border-stellar/45 bg-ink-deep/75 p-3 text-xs">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-stellar">
          <Sparkles className="h-3.5 w-3.5" />
          <span className="font-semibold">Fiche structurée détectée (éditable)</span>
        </div>
        <span className="rounded-full border border-stellar/40 bg-stellar/10 px-2 py-0.5 font-mono text-[10px] text-stellar">
          Confiance {confidencePct}%
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Nom FR
          </span>
          <input
            type="text"
            value={draft.name_fr}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, name_fr: e.target.value }))
            }
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Nom EN
          </span>
          <input
            type="text"
            value={draft.name_en}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, name_en: e.target.value }))
            }
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Catégorie
          </span>
          <select
            value={draft.category}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                category: e.target.value as EntryCategory,
              }))
            }
            className="rounded border border-border-subtle bg-[#1B231E] px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          >
            {ALL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Lieu
          </span>
          <input
            type="text"
            value={draft.location}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, location: e.target.value }))
            }
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Région
          </span>
          <input
            type="text"
            value={draft.region}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, region: e.target.value }))
            }
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Saison
          </span>
          <input
            type="text"
            value={draft.season}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, season: e.target.value }))
            }
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Horaire
          </span>
          <input
            type="text"
            value={draft.time_window}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, time_window: e.target.value }))
            }
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Météo
          </span>
          <input
            type="text"
            value={draft.weather}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, weather: e.target.value }))
            }
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Prix de vente
          </span>
          <input
            type="number"
            value={draft.sell_price ?? ""}
            onChange={(e) => {
              const val = e.target.value.trim();
              setDraft((prev) => ({
                ...prev,
                sell_price: val === "" ? null : Number(val),
              }));
            }}
            placeholder="—"
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Résumé
          </span>
          <input
            type="text"
            value={draft.summary}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, summary: e.target.value }))
            }
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] uppercase tracking-wider text-parchment-muted">
            Source URL
          </span>
          <input
            type="text"
            value={draft.source_url}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, source_url: e.target.value }))
            }
            placeholder="https://..."
            className="rounded border border-border-subtle bg-surface-card px-2 py-1 font-mono text-[11px] text-parchment focus:border-stellar/70 focus:outline-none"
          />
        </label>
      </div>

      {error && (
        <p className="mt-2 rounded border border-plum/50 bg-plum/10 px-2.5 py-1.5 text-[11px] text-plum">
          {error}
        </p>
      )}

      {pinPickerOpen && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-bamboo/40 bg-celadon/20 p-2">
          <span className="text-[11px] text-parchment-soft">
            Choisir la carte :
          </span>
          {maps.length === 0 ? (
            <span className="text-[11px] text-parchment-muted">
              Aucune carte disponible.
            </span>
          ) : (
            <>
              <select
                value={selectedMapId}
                onChange={(e) => setSelectedMapId(e.target.value)}
                className="rounded border border-border-subtle bg-[#1B231E] px-2 py-1 text-xs text-parchment focus:outline-none"
              >
                {maps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleConfirmPin}
                disabled={pinning}
                className="cursor-pointer rounded-md border border-bamboo/65 bg-celadon/60 px-2.5 py-1 text-xs font-medium text-parchment hover:bg-celadon/80 disabled:opacity-50"
              >
                {pinning ? "Épinglage..." : "Confirmer l'épingle"}
              </button>
            </>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleSaveEntry}
          disabled={saving || (!draft.name_fr.trim() && !draft.name_en.trim())}
          className={[
            "flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50",
            savedEntry
              ? "border-bamboo/70 bg-celadon/55 text-parchment"
              : "border-stellar/75 bg-stellar/20 text-stellar hover:bg-stellar/30",
          ].join(" ")}
        >
          {savedEntry ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-bamboo" />
              <span>Ajouté aux infos utiles (vérifié)</span>
            </>
          ) : (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>
                {saving
                  ? "Enregistrement..."
                  : "Valider & Ajouter aux infos utiles"}
              </span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleOpenPinPicker}
          className="flex cursor-pointer items-center gap-1.5 rounded-md border border-border-subtle bg-surface-card px-2.5 py-1.5 text-xs font-medium text-parchment-soft transition-colors hover:border-bamboo/60 hover:text-parchment"
        >
          <MapPinIcon className="h-3.5 w-3.5 text-stellar" />
          <span>
            {pinnedMapName
              ? `Épinglé sur ${pinnedMapName}`
              : "Épingler sur une carte"}
          </span>
        </button>
      </div>
    </div>
  );
}
