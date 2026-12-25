import { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Clock,
  CloudSun,
  Coins,
  Compass,
  ExternalLink,
  MapPin,
  Sparkles,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import type { Entry } from "../../db/types";
import {
  COMPENDIUM_CATEGORIES,
  type CompendiumCategory,
} from "../../theme/navigation";
import { CompendiumCategoryIcon } from "../bookmarks/BookmarkIcons";
import { CachedImage } from "../common/CachedImage";
import {
  getEntryRarity,
  getEntryThumbUrl,
  getRarityBadgeClass,
  parseEntryMetadata,
} from "./compendiumUtils";

const COMPENDIUM_ICON_CATEGORIES = new Set<string>([
  "fish",
  "bug",
  "shore",
  "crop",
  "recipe",
  "item",
]);

const HIDDEN_META_KEYS = new Set(["thumburl", "image", "icon"]);

interface EntryDetailDrawerProps {
  entry: Entry | null;
  isToggling: boolean;
  onClose: () => void;
  onToggleCollected: (id: string) => void;
}

const META_LABELS: Record<string, string> = {
  rarity: "Rareté",
  shadow: "Ombre",
  tool: "Outil",
  ingredients: "Ingrédients",
  growth: "Croissance",
  biome: "Biome",
  notes: "Notes",
  description: "Description",
};

function formatMetaValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).join(", ");
  }
  if (value && typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

export function EntryDetailDrawer({
  entry,
  isToggling,
  onClose,
  onToggleCollected,
}: EntryDetailDrawerProps) {
  useEffect(() => {
    if (!entry) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [entry, onClose]);

  if (!entry) return null;

  const categoryMeta = COMPENDIUM_CATEGORIES.find(
    (item) => item.id === entry.category,
  );
  const rarity = getEntryRarity(entry);
  const thumbUrl = getEntryThumbUrl(entry);
  const isNeighbor = entry.category === "neighbor";
  const isIslet = entry.category === "islet";
  const metadata = parseEntryMetadata(entry.metadataJson);
  const metaEntries = Object.entries(metadata).filter(
    ([key, value]) =>
      !HIDDEN_META_KEYS.has(key.toLowerCase()) &&
      value !== null &&
      value !== undefined &&
      String(value).trim() !== "",
  );

  const drawer = (
    <div
      className="pointer-events-auto absolute inset-0 z-10 flex justify-end bg-ink-deep/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="entry-drawer-title"
        onClick={(event) => event.stopPropagation()}
        className="compendium-fade-in herbarium-scroll flex h-full w-full max-w-[380px] flex-col gap-4 overflow-y-auto border-l border-border-strong bg-ink/95 p-5 shadow-2xl"
      >
        {/* Barre supérieure */}
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-bamboo/40 bg-celadon/30 px-2 py-0.5 text-[10px] font-medium text-bamboo">
                {categoryMeta?.label ?? entry.category}
              </span>
              {rarity && (
                <span
                  className={[
                    "rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize",
                    getRarityBadgeClass(rarity),
                  ].join(" ")}
                >
                  {rarity}
                </span>
              )}
              {entry.isUserVerified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-stellar/45 bg-stellar/15 px-2 py-0.5 text-[10px] text-stellar">
                  <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                  Vérifié
                </span>
              )}
            </div>

            <h3
              id="entry-drawer-title"
              className="mt-2 font-display text-2xl font-semibold leading-tight text-parchment"
            >
              {entry.nameFr}
            </h3>
            {entry.nameEn &&
              entry.nameEn.trim().toLowerCase() !==
                entry.nameFr.trim().toLowerCase() && (
                <p className="mt-0.5 text-xs text-parchment-muted">
                  {entry.nameEn}
                </p>
              )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fiche"
            className="cursor-pointer rounded-lg border border-border-subtle bg-surface-card p-1.5 text-parchment-soft transition-colors hover:border-bamboo/55 hover:text-parchment focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/80"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Planche illustrée style herbier fantasy */}
        <div
          className={[
            "relative flex items-center justify-center overflow-hidden rounded-[var(--radius-card)] border bg-gradient-to-b shadow-inner",
            isNeighbor
              ? "h-56 border-plum/45 from-plum/15 via-ink-deep/85 to-ink-deep"
              : "h-56 border-bamboo/40 from-celadon/20 via-ink-deep/85 to-ink-deep",
          ].join(" ")}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2 rounded-lg border border-stellar/20"
          />
          <CachedImage
            src={thumbUrl}
            alt={entry.nameFr}
            loading="eager"
            className={
              isNeighbor
                ? "relative z-10 max-h-56 w-full object-contain object-top p-2 drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
                : "relative z-10 max-h-56 w-full object-contain object-center p-2 drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
            }
            fallback={
              <div className="relative z-10 flex flex-col items-center gap-2 text-parchment-muted">
                <div
                  className={[
                    "flex h-16 w-16 items-center justify-center rounded-full border",
                    isNeighbor
                      ? "border-plum/45 bg-plum/15 text-plum"
                      : "border-bamboo/40 bg-celadon/20 text-bamboo",
                  ].join(" ")}
                >
                  {isNeighbor ? (
                    <UserRound className="h-8 w-8" aria-hidden="true" />
                  ) : isIslet ? (
                    <Compass className="h-8 w-8" aria-hidden="true" />
                  ) : COMPENDIUM_ICON_CATEGORIES.has(entry.category) ? (
                    <CompendiumCategoryIcon
                      category={entry.category as CompendiumCategory}
                      className="h-8 w-8"
                    />
                  ) : (
                    <MapPin className="h-8 w-8" aria-hidden="true" />
                  )}
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-parchment-muted/80">
                  Illustration indisponible
                </span>
              </div>
            }
          />
        </div>

        {/* Bouton collection optimiste */}
        <button
          type="button"
          onClick={() => onToggleCollected(entry.id)}
          disabled={isToggling}
          aria-pressed={entry.isCollected}
          className={[
            "flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-all duration-150",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/80",
            isToggling ? "opacity-65" : "",
            entry.isCollected
              ? "border-bamboo/75 bg-celadon/65 text-parchment hover:bg-celadon/80"
              : "border-border-strong bg-surface-card text-parchment-soft hover:border-bamboo/60 hover:text-parchment",
          ].join(" ")}
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>
            {entry.isCollected
              ? "Enregistré dans le musée"
              : "Marquer comme collecté"}
          </span>
        </button>

        {/* Grille d'informations principales */}
        <dl className="grid grid-cols-2 gap-2.5">
          <InfoTile
            icon={<MapPin className="h-3.5 w-3.5 text-bamboo" />}
            label="Lieu"
            value={entry.location || "—"}
          />
          <InfoTile
            icon={<MapPin className="h-3.5 w-3.5 text-celadon" />}
            label="Région"
            value={entry.region || "—"}
          />
          <InfoTile
            icon={<Sun className="h-3.5 w-3.5 text-stellar" />}
            label="Saison"
            value={entry.season || "Toutes"}
          />
          <InfoTile
            icon={<Clock className="h-3.5 w-3.5 text-stellar/85" />}
            label="Horaire"
            value={entry.timeWindow || "Toute la journée"}
          />
          <InfoTile
            icon={<CloudSun className="h-3.5 w-3.5 text-plum" />}
            label="Météo"
            value={entry.weather || "Toutes"}
          />
          <InfoTile
            icon={<Coins className="h-3.5 w-3.5 text-stellar" />}
            label="Valeur"
            value={entry.sellPrice !== null ? `${entry.sellPrice} écus` : "—"}
          />
        </dl>

        {/* Métadonnées JSON */}
        {metaEntries.length > 0 && (
          <div className="space-y-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-3.5">
            <h4 className="font-mono text-[10px] uppercase tracking-wider text-parchment-muted">
              Détails de l'herbier
            </h4>
            <dl className="space-y-1.5 text-xs">
              {metaEntries.map(([key, value]) => (
                <div
                  key={key}
                  className="flex items-start justify-between gap-3 border-b border-border-subtle/50 pb-1.5 last:border-b-0 last:pb-0"
                >
                  <dt className="shrink-0 text-parchment-muted">
                    {META_LABELS[key.toLowerCase()] ?? key}
                  </dt>
                  <dd className="text-right text-parchment-soft">
                    {formatMetaValue(value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {/* Source & horodatage */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border-subtle pt-3 text-[11px] text-parchment-muted">
          {entry.sourceUrl.trim() ? (
            <a
              href={entry.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-bamboo underline-offset-2 hover:underline"
            >
              <span>Source Wiki</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          ) : (
            <span>Base locale SQLite</span>
          )}
          {entry.updatedAt && (
            <span className="font-mono text-[10px]">{entry.updatedAt}</span>
          )}
        </div>
      </aside>
    </div>
  );

  const modalRoot =
    typeof document !== "undefined"
      ? document.getElementById("overlay-modal-root")
      : null;

  return modalRoot ? createPortal(drawer, modalRoot) : drawer;
}

function InfoTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-border-subtle bg-surface-card px-3 py-2">
      <dt className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-parchment-muted">
        <span aria-hidden="true">{icon}</span>
        <span>{label}</span>
      </dt>
      <dd className="mt-1 truncate text-xs font-medium text-parchment">
        {value}
      </dd>
    </div>
  );
}
