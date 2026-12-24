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
  entry: Entry;
  isToggling: boolean;
  onSelect: (entry: Entry) => void;
  onToggleCollected: (id: string) => void;
}

function TimeWindowIcon({ value }: { value: string }) {
  const norm = value.toLowerCase();
  if (norm.includes("nuit") || norm.includes("soir")) {
    return <Moon className="h-3 w-3 shrink-0 text-[#B8C6E8]" aria-hidden="true" />;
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
  if (norm.includes("nuage") || norm.includes("couvert")) {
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

export function CompendiumCard({
  entry,
  isToggling,
  onSelect,
  onToggleCollected,
}: CompendiumCardProps) {
  const thumbUrl = getEntryThumbUrl(entry);

  const iconFallback = COMPENDIUM_ICON_CATEGORIES.has(entry.category) ? (
    <CompendiumCategoryIcon
      category={entry.category as CompendiumCategory}
      className="h-11 w-11 text-[#8DBB99]/70"
    />
  ) : (
    <MapPin className="h-8 w-8 text-[#8DBB99]/70" aria-hidden="true" />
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
        "sakura-card group relative flex h-[164px] cursor-pointer flex-col justify-between rounded-[11px] border p-3.5 text-left transition-all duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C057]/85",
        entry.isCollected
          ? "border-[#C8B27A] bg-[#35514B]/85 hover:border-[#E2CC92]"
          : "border-[#9AB6AD]/30 bg-[#304A45]/78 hover:border-[#C8B27A]/70 hover:bg-[#35514B]/85",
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
        title={entry.isCollected ? "Collecté au musée" : "Marquer comme collecté"}
        className={[
          "absolute top-2.5 right-2.5 z-10 flex h-[22px] w-[22px] cursor-pointer items-center justify-center rounded-full transition-all duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C057]/85",
          isToggling ? "opacity-60" : "",
          entry.isCollected
            ? "bg-[#8ABFA6] text-[#1C302B] shadow-xs"
            : "border border-[#A4BCB4]/50 bg-transparent text-transparent hover:border-[#8ABFA6]/80 hover:text-[#8ABFA6]/80",
        ].join(" ")}
      >
        <Check className="h-3.5 w-3.5 stroke-[2.7]" aria-hidden="true" />
      </button>

      {/* Centre haut : grande illustration centrée sans cadre ni boîte */}
      <div className="flex h-[76px] w-full items-center justify-center pr-3">
        <CachedImage
          src={thumbUrl}
          alt={entry.nameFr}
          loading="lazy"
          className="max-h-[72px] max-w-[82%] object-contain drop-shadow-[0_4px_8px_rgba(10,16,14,0.35)] transition-transform duration-200 group-hover:scale-105"
          fallback={iconFallback}
        />
      </div>

      {/* Bas de carte : Titre serif + 2 micro-pilules + prix pièce dorée */}
      <div className="min-w-0">
        <h3 className="truncate font-display text-[17.5px] font-semibold leading-tight text-[#F6F1E7]">
          {entry.nameFr}
        </h3>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {entry.timeWindow.trim() && (
              <span className="inline-flex max-w-[92px] items-center gap-1 truncate rounded-full border border-white/10 bg-[#243935]/85 px-2 py-0.5 text-[10.5px] text-[#DED9CE]">
                <TimeWindowIcon value={entry.timeWindow} />
                <span className="truncate">{entry.timeWindow}</span>
              </span>
            )}

            {entry.weather.trim() && (
              <span className="inline-flex max-w-[92px] items-center gap-1 truncate rounded-full border border-white/10 bg-[#243935]/85 px-2 py-0.5 text-[10.5px] text-[#DED9CE]">
                <WeatherPillIcon value={entry.weather} />
                <span className="truncate">{entry.weather}</span>
              </span>
            )}
          </div>

          {entry.sellPrice !== null && (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium tabular-nums text-[#F4EFE4]">
              <span
                aria-hidden="true"
                className="inline-block h-3.5 w-3.5 rounded-full border border-[#F8E29B]/75 bg-gradient-to-b from-[#F4D478] to-[#D4A438] shadow-[0_1px_3px_rgba(0,0,0,0.35)]"
              />
              <span>{entry.sellPrice.toLocaleString("fr-FR")}</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
