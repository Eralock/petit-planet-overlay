import {
  Clock,
  CloudSun,
  Link2,
  Link2Off,
  Loader2,
  MapPin as MapPinIcon,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { dbClient } from "../../db/client";
import type { Entry, MapPin, UpsertMapPinInput } from "../../db/types";
import {
  clampUnit,
  PIN_CATEGORIES,
  PinCategoryIcon,
  type PinCategoryId,
} from "./MapCanvas";

interface MapPinModalProps {
  mapId: string;
  initialPin?: MapPin | null;
  initialCoords?: { x: number; y: number } | null;
  initialLinkedEntry?: Entry | null;
  onClose: () => void;
  onSave: (input: UpsertMapPinInput, linkedEntry: Entry | null) => Promise<void>;
  onDelete?: (pinId: string) => Promise<void>;
}

function mapEntryCategoryToPinCategory(entryCategory: string): PinCategoryId {
  switch (entryCategory) {
    case "fish":
      return "fish";
    case "bug":
      return "bug";
    case "shore":
      return "shore";
    case "neighbor":
      return "neighbor";
    case "crop":
    case "item":
    case "recipe":
      return "resource";
    default:
      return "custom";
  }
}

export function MapPinModal({
  mapId,
  initialPin,
  initialCoords,
  initialLinkedEntry,
  onClose,
  onSave,
  onDelete,
}: MapPinModalProps) {
  const isEditing = Boolean(initialPin);

  const [label, setLabel] = useState(initialPin?.label ?? "");
  const [category, setCategory] = useState<PinCategoryId>(
    (PIN_CATEGORIES.some((c) => c.id === initialPin?.category)
      ? initialPin?.category
      : "custom") as PinCategoryId,
  );
  const [x, setX] = useState(() =>
    clampUnit(initialPin?.x ?? initialCoords?.x ?? 0.5),
  );
  const [y, setY] = useState(() =>
    clampUnit(initialPin?.y ?? initialCoords?.y ?? 0.5),
  );
  const [notes, setNotes] = useState(initialPin?.notes ?? "");
  const [linkedEntry, setLinkedEntry] = useState<Entry | null>(
    initialLinkedEntry ?? null,
  );

  // Autocomplete FTS5
  const [entryQuery, setEntryQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Entry[]>([]);
  const [searchingEntries, setSearchingEntries] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = entryQuery.trim();
    if (!trimmed) {
      setSuggestions([]);
      setSearchingEntries(false);
      return;
    }

    const isBrowserPreview =
      typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
    if (isBrowserPreview) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    setSearchingEntries(true);
    const timer = window.setTimeout(async () => {
      try {
        const rows = await dbClient.searchAll(trimmed, undefined, 10);
        if (!cancelled) {
          setSuggestions(rows);
        }
      } catch {
        if (!cancelled) {
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) {
          setSearchingEntries(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [entryQuery]);

  const handleSelectEntry = (entry: Entry) => {
    setLinkedEntry(entry);
    setEntryQuery("");
    setSuggestions([]);
    if (!label.trim()) {
      setLabel(entry.nameFr || entry.nameEn);
    }
    setCategory(mapEntryCategoryToPinCategory(entry.category));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setError("Le nom du repère est requis.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const id =
        initialPin?.id ??
        `pin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await onSave(
        {
          id,
          mapId,
          entryId: linkedEntry?.id ?? null,
          label: cleanLabel,
          category,
          x: clampUnit(x),
          y: clampUnit(y),
          iconType: category,
          notes: notes.trim(),
        },
        linkedEntry,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!initialPin || !onDelete) return;
    setSubmitting(true);
    setError(null);
    try {
      await onDelete(initialPin.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  };

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? "Modifier le repère" : "Nouveau repère"}
      className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-ink-deep/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-[var(--radius-card)] border border-stellar/45 bg-ink p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
          <div className="flex items-center gap-2">
            <MapPinIcon className="h-4 w-4 text-stellar" />
            <h3 className="font-display text-lg font-semibold text-parchment">
              {isEditing ? "Modifier le repère" : "Poser un repère"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="cursor-pointer rounded p-1 text-parchment-muted hover:bg-surface-elevated hover:text-parchment"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-3">
          {/* Nom du repère */}
          <div>
            <label className="block text-[11px] font-medium text-parchment-soft">
              Libellé
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex. Spot Carpe Céladon, Maison de..."
              autoFocus
              className="mt-1 w-full rounded-lg border border-border-subtle bg-ink-deep/85 px-2.5 py-1.5 text-xs text-parchment placeholder:text-parchment-muted/70 focus:border-stellar/60 focus:outline-none"
            />
          </div>

          {/* Catégorie */}
          <div>
            <label className="block text-[11px] font-medium text-parchment-soft">
              Catégorie
            </label>
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              {PIN_CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={[
                      "flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors",
                      active
                        ? cat.badgeClass
                        : "border-border-subtle bg-ink-deep/60 text-parchment-muted hover:text-parchment",
                    ].join(" ")}
                  >
                    <PinCategoryIcon category={cat.id} className="h-3.5 w-3.5" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lien optionnel à une entrée DB (FTS5) */}
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-parchment-soft">
              <Link2 className="h-3 w-3 text-bamboo" />
              <span>Lier à une entrée du Compendium (optionnel)</span>
            </label>

            {linkedEntry ? (
              <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-bamboo/45 bg-celadon/18 px-2.5 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-medium text-parchment">
                    {linkedEntry.nameFr || linkedEntry.nameEn}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-parchment-soft">
                    <span className="inline-flex items-center gap-0.5">
                      <Clock className="h-2.5 w-2.5 text-stellar" />
                      {linkedEntry.timeWindow || "Toute heure"}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <CloudSun className="h-2.5 w-2.5 text-bamboo" />
                      {linkedEntry.weather || "Toute météo"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLinkedEntry(null)}
                  title="Délier cette entrée"
                  className="cursor-pointer rounded p-1 text-parchment-muted hover:bg-ink-deep/60 hover:text-plum"
                >
                  <Link2Off className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-parchment-muted" />
                <input
                  type="text"
                  value={entryQuery}
                  onChange={(e) => setEntryQuery(e.target.value)}
                  placeholder="Rechercher un poisson, insecte, voisin..."
                  className="w-full rounded-lg border border-border-subtle bg-ink-deep/85 py-1.5 pr-7 pl-8 text-xs text-parchment placeholder:text-parchment-muted/70 focus:border-bamboo/60 focus:outline-none"
                />
                {searchingEntries && (
                  <Loader2 className="absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-bamboo" />
                )}

                {suggestions.length > 0 && (
                  <ul className="herbarium-scroll absolute right-0 left-0 z-20 mt-1 max-h-36 overflow-y-auto rounded-lg border border-border-strong bg-ink-deep/98 p-1 shadow-xl">
                    {suggestions.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectEntry(item)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface-elevated"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-parchment">
                              {item.nameFr || item.nameEn}
                            </div>
                            <div className="truncate text-[10px] text-parchment-muted">
                              {[item.timeWindow, item.weather, item.location]
                                .filter(Boolean)
                                .join(" · ") || item.category}
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-surface-card px-1.5 py-0.5 font-mono text-[9px] uppercase text-bamboo">
                            {item.category}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Coordonnées normalisées */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-parchment-muted">
                Position X (0..1)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={1}
                value={Number(x.toFixed(3))}
                onChange={(e) => setX(clampUnit(parseFloat(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-border-subtle bg-ink-deep/85 px-2.5 py-1 font-mono text-xs text-parchment focus:border-stellar/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider text-parchment-muted">
                Position Y (0..1)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={1}
                value={Number(y.toFixed(3))}
                onChange={(e) => setY(clampUnit(parseFloat(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-border-subtle bg-ink-deep/85 px-2.5 py-1 font-mono text-xs text-parchment focus:border-stellar/60 focus:outline-none"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[11px] font-medium text-parchment-soft">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Astuce, appât, condition d'apparition..."
              className="mt-1 w-full resize-none rounded-lg border border-border-subtle bg-ink-deep/85 px-2.5 py-1.5 text-xs text-parchment placeholder:text-parchment-muted/70 focus:border-stellar/60 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-md border border-plum/45 bg-plum/15 px-2.5 py-1.5 text-[11px] text-plum">
              {error}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
          {isEditing && onDelete ? (
            <button
              type="button"
              disabled={submitting}
              onClick={handleDeleteClick}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-plum/45 bg-plum/15 px-2.5 py-1.5 text-xs font-medium text-plum transition-colors hover:bg-plum/25 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Supprimer
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-border-subtle px-3 py-1.5 text-xs text-parchment-soft transition-colors hover:text-parchment"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stellar/60 bg-stellar/20 px-3.5 py-1.5 text-xs font-medium text-stellar transition-colors hover:bg-stellar/30 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEditing ? "Enregistrer" : "Créer le repère"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );

  const modalRoot =
    typeof document !== "undefined"
      ? document.getElementById("overlay-modal-root")
      : null;

  return modalRoot ? createPortal(modal, modalRoot) : modal;
}
