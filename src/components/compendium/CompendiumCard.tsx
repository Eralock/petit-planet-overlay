import {
  Check,
  Cloud,
  CloudRain,
  MapPin,
  Moon,
  Sparkles,
  Sun,
} from "lucide-react";
import type { Entry } from "../../db/types";
import type { CompendiumCategory } from "../../theme/navigation";
import { getUiTheme, type UiThemeId } from "../../theme/themes";
import { CompendiumCategoryIcon } from "../bookmarks/BookmarkIcons";
import { CachedImage } from "../common/CachedImage";
import { getEntryThumbUrl } from "./compendiumUtils";

const COMPENDIUM_ICON_CATEGORIES = new Set<string>([
  "fish",
  "bug",
  "shore",
  "crop",
  "recipe",
  "item",
]);

interface CompendiumCardProps {
  theme: UiThemeId;
  entry: Entry;
  isToggling: boolean;
  onSelect: (entry: Entry) => void;
  onToggleCollected: (id: string) => void;
}

function TimeWindowIcon({ value }: { value: string }) {
  const norm = value.toLowerCase();
  if (norm.includes("nuit") || norm.includes("soir")) {
    return (
      <Moon className="h-3 w-3 shrink-0 text-[#B8C6E8]" aria-hidden="true" />
    );
  }
  return <Sun className="h-3 w-3 shrink-0 text-[#E8C057]" aria-hidden="true" />;
}

function WeatherPillIcon({ value }: { value: string }) {
  const norm = value.toLowerCase();
  if (norm.includes("pluie") || norm.includes("orage")) {
    return (
      <CloudRain
        className="h-3 w-3 shrink-0 text-[#8EC2E6]"
        aria-hidden="true"
      />
    );
  }
  if (norm.includes("nuage") || norm.includes("couvert") || norm.includes("brume")) {
    return (
      <Cloud className="h-3 w-3 shrink-0 text-[#C8D4D0]" aria-hidden="true" />
    );
  }
  if (norm.includes("étoil") || norm.includes("etoil")) {
    return (
      <Sparkles
        className="h-3 w-3 shrink-0 text-[#E8C057]"
        aria-hidden="true"
      />
    );
  }
  return <Sun className="h-3 w-3 shrink-0 text-[#E8C057]" aria-hidden="true" />;
}

function formatPrice(value: number): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function CompendiumCard({
  theme,
  entry,
  isToggling,
  onSelect,
  onToggleCollected,
}: CompendiumCardProps) {
  const themeDef = getUiTheme(theme);
  const thumbUrl = getEntryThumbUrl(entry);

  const iconFallback = COMPENDIUM_ICON_CATEGORIES.has(entry.category) ? (
    <CompendiumCategoryIcon
      category={entry.category as CompendiumCategory}
      className="h-11 w-11 text-[var(--theme-bamboo)]/70"
    />
  ) : (
    <MapPin
      className="h-8 w-8 text-[var(--theme-bamboo)]/70"
      aria-hidden="true"
    />
  );

  return (
    <article
      onClick={() => onSelect(entry)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(entry);
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`Voir la fiche de ${entry.nameFr}`}
      className={[
        "theme-card group relative flex h-[164px] cursor-pointer flex-col justify-between rounded-[11px] border p-3.5 text-left transition-all duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/85",
        entry.isCollected
          ? "border-[var(--theme-card-border-collected)] bg-[var(--theme-card-bg)] hover:border-[var(--theme-card-border-collected-hover)]"
          : "border-[var(--theme-card-border-uncollected)] bg-[var(--theme-card-bg-uncollected)] hover:border-[var(--theme-card-border-collected)]/70 hover:bg-[var(--theme-card-bg-hover)]",
      ].join(" ")}
    >
      {/* Pastille circulaire Collecté en haut à droite */}
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onToggleCollected(entry.id);
        }}
        disabled={isToggling}
        aria-pressed={entry.isCollected}
        aria-label={
          entry.isCollected
            ? `Retirer ${entry.nameFr} du musée`
            : `Marquer ${entry.nameFr} comme collecté`
        }
        title={
          entry.isCollected ? "Collecté au musée" : "Marquer comme collecté"
        }
        className={[
          "absolute top-2.5 right-2.5 z-10 flex h-[22px] w-[22px] cursor-pointer items-center justify-center rounded-full transition-all duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/85",
          isToggling ? "opacity-60" : "",
          entry.isCollected
            ? themeDef.cardCheck.collected
            : themeDef.cardCheck.uncollected,
        ].join(" ")}
      >
        <Check className="h-3.5 w-3.5 stroke-[2.7]" aria-hidden="true" />
      </button>

      {/* Centre haut : grande illustration centrée sans boîte/cadre carré */}
      <div className="flex h-[76px] w-full items-center justify-center">
        <CachedImage
          src={thumbUrl}
          alt={entry.nameFr}
          loading="lazy"
          className="max-h-[72px] max-w-[82%] object-contain drop-shadow-[0_4px_10px_rgba(8,24,28,0.4)] transition-transform duration-200 group-hover:scale-105"
          fallback={iconFallback}
        />
      </div>

      {/* Bas de carte : Titre serif centré + 2 micro-pilules + pièce dorée et prix */}
      <div className="min-w-0">
        <h3 className="truncate text-center font-display text-[17.5px] font-semibold leading-tight text-[var(--theme-text-primary)]">
          {entry.nameFr}
        </h3>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {entry.timeWindow.trim() && (
              <span className="inline-flex max-w-[88px] items-center gap-1 truncate rounded-full border border-[var(--theme-micro-pill-border)] bg-[var(--theme-micro-pill-bg)] px-2 py-0.5 text-[10.5px] text-[var(--theme-text-secondary)]">
                {theme === "sakura" && (
                  <TimeWindowIcon value={entry.timeWindow} />
                )}
                <span className="truncate">{entry.timeWindow}</span>
              </span>
            )}

            {entry.weather.trim() && (
              <span className="inline-flex max-w-[88px] items-center gap-1 truncate rounded-full border border-[var(--theme-micro-pill-border)] bg-[var(--theme-micro-pill-bg)] px-2 py-0.5 text-[10.5px] text-[var(--theme-text-secondary)]">
                {theme === "sakura" && (
                  <WeatherPillIcon value={entry.weather} />
                )}
                <span className="truncate">{entry.weather}</span>
              </span>
            )}
          </div>

          {entry.sellPrice !== null && (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium tabular-nums text-[var(--theme-text-primary)]">
              <span
                aria-hidden="true"
                className="inline-flex h-[15px] w-[15px] items-center justify-center rounded-full bg-gradient-to-b from-[#F7D778] to-[#D9A239] shadow-[inset_0_1px_1px_rgba(255,255,255,0.55),0_1px_3px_rgba(0,0,0,0.35)]"
              >
                <span className="h-[7px] w-[7px] rounded-full border border-[#A6741D]/60" />
              </span>
              <span>{formatPrice(entry.sellPrice)}</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
