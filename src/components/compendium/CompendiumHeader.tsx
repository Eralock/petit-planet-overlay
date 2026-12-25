import { RefreshCw } from "lucide-react";
import type { SyncProgress, SyncReport } from "../../db/types";
import {
  COMPENDIUM_CATEGORIES,
  type CompendiumCategory,
} from "../../theme/navigation";
import { getUiTheme, type UiThemeId } from "../../theme/themes";
import { CompendiumCategoryIcon } from "../bookmarks/BookmarkIcons";
import { CompendiumBannerArtwork } from "./CompendiumArtworks";

interface CompendiumHeaderProps {
  theme: UiThemeId;
  category: CompendiumCategory;
  totalCount: number;
  collectedCount: number;
  filteredCount: number;
  isSyncing: boolean;
  syncProgress: SyncProgress | null;
  syncReport: SyncReport | null;
  syncError: string | null;
  onSyncWikis: () => void;
}

const BANNER_GRADIENT_SUMMER: Record<CompendiumCategory, string> = {
  fish: "from-[#1E5964] via-[#3A8F99] to-[#C8B282]",
  bug: "from-[#214D4A] via-[#336E64] to-[#264E4A]",
  shore: "from-[#1D4B55] via-[#307480] to-[#3B6D6A]",
  crop: "from-[#275145] via-[#3C7560] to-[#4A6E50]",
  recipe: "from-[#443C38] via-[#665649] to-[#3B3935]",
  item: "from-[#2D4A50] via-[#476B6E] to-[#3B5555]",
};

const BANNER_GRADIENT_SAKURA: Record<CompendiumCategory, string> = {
  fish: "from-[#3A5956] to-[#5C7F78]",
  bug: "from-[#284438] via-[#345646] to-[#21362D]",
  shore: "from-[#284246] via-[#355659] to-[#203538]",
  crop: "from-[#2B4636] via-[#385944] to-[#22372A]",
  recipe: "from-[#3F3139] via-[#4E3C45] to-[#292026]",
  item: "from-[#383629] via-[#4A4635] to-[#26251C]",
};

const BANNER_GRADIENT_HALLOWEEN: Record<CompendiumCategory, string> = {
  fish: "from-[#2A2040] via-[#3A3556] to-[#241B35]",
  bug: "from-[#33233E] via-[#453048] to-[#261B30]",
  shore: "from-[#242842] via-[#313B57] to-[#1D2036]",
  crop: "from-[#3B2632] via-[#4F353A] to-[#291C26]",
  recipe: "from-[#3E273B] via-[#543548] to-[#2A1B29]",
  item: "from-[#36293F] via-[#4A3B4C] to-[#241D2D]",
};

export function CompendiumHeader({
  theme,
  category,
  totalCount,
  collectedCount,
  filteredCount,
  isSyncing,
  syncProgress,
  syncReport,
  syncError,
  onSyncWikis,
}: CompendiumHeaderProps) {
  const themeDef = getUiTheme(theme);
  const meta =
    COMPENDIUM_CATEGORIES.find((item) => item.id === category) ??
    COMPENDIUM_CATEGORIES[0];

  const gradientMap =
    theme === "summer"
      ? BANNER_GRADIENT_SUMMER
      : theme === "halloween"
        ? BANNER_GRADIENT_HALLOWEEN
        : BANNER_GRADIENT_SAKURA;

  const syncPct =
    syncProgress && syncProgress.total > 0
      ? Math.min(
          100,
          Math.round((syncProgress.processed / syncProgress.total) * 100),
        )
      : null;

  return (
    <div className="space-y-1.5">
      <header
        className={[
          "relative overflow-hidden rounded-[12px] border border-[var(--theme-banner-border)] bg-gradient-to-r shadow-[inset_0_1px_0_rgba(250,242,230,0.14)]",
          theme === "summer" ? "h-[144px]" : "h-[132px]",
          gradientMap[category],
        ].join(" ")}
      >
        {/* Illustration de fond */}
        {category === "fish" ? (
          <img
            src={themeDef.assets.bannerFish}
            alt=""
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center select-none"
          />
        ) : (
          <div
            key={category}
            className="compendium-fade-in pointer-events-none absolute inset-0 overflow-hidden"
            aria-hidden="true"
          >
            <CompendiumBannerArtwork
              category={category}
              className="h-full w-full opacity-90"
            />
          </div>
        )}

        {/* Dégradé sombre en bas (et léger voile gauche) pour contraste texte garanti */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              theme === "summer"
                ? "linear-gradient(180deg, transparent 40%, rgba(21, 49, 54, 0.72) 100%), linear-gradient(90deg, rgba(21, 49, 54, 0.52) 0%, transparent 50%)"
                : theme === "halloween"
                  ? "linear-gradient(180deg, transparent 36%, rgba(27, 19, 36, 0.78) 100%), linear-gradient(90deg, rgba(27, 19, 36, 0.28) 0%, transparent 48%)"
                  : "linear-gradient(180deg, transparent 42%, rgba(24, 41, 38, 0.55) 100%), linear-gradient(90deg, rgba(31, 53, 50, 0.52) 0%, transparent 55%)",
          }}
        />

        {/* Contenu de la bannière aligné sur le bas */}
        <div className="relative z-10 flex h-full items-end justify-between gap-3 px-4 pb-3">
          {/* Bas-gauche : titre + pilule compteur sur une seule ligne horizontale */}
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <h2 className="font-display text-[25px] font-semibold leading-none tracking-[0.01em] text-[var(--theme-text-primary)] drop-shadow-[0_2px_8px_rgba(12,8,20,0.65)]">
              Compendium — {meta.label}
            </h2>

            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[var(--theme-counter-bg)] px-3 py-0.5 font-mono text-xs font-medium text-[var(--theme-text-primary)] backdrop-blur-xs"
              title="Progression de la collection musée dans cette catégorie"
            >
              {theme === "sakura" && (
                <CompendiumCategoryIcon
                  category={category}
                  className="h-3.5 w-3.5 text-[var(--theme-text-secondary)]"
                />
              )}
              <span>
                {collectedCount} / {totalCount}
              </span>
            </span>

            {filteredCount !== totalCount && (
              <span className="rounded-full border border-[var(--theme-border-stellar)] bg-[var(--theme-counter-bg)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--theme-gold)]">
                {filteredCount} affichés
              </span>
            )}
          </div>

          {/* Bas-droit : bouton pilule verre mat Sync Wikis */}
          <button
            type="button"
            onClick={onSyncWikis}
            disabled={isSyncing}
            aria-busy={isSyncing}
            className={[
              "flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium backdrop-blur-sm transition-all duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/80",
              isSyncing
                ? "cursor-not-allowed border-[var(--theme-border-stellar)] bg-[var(--theme-counter-bg)] text-[var(--theme-gold)]"
                : "border-[var(--theme-sync-border)] bg-[var(--theme-sync-bg)] text-[var(--theme-text-primary)] hover:border-[var(--theme-border-strong)] hover:bg-[var(--theme-sync-bg-hover)]",
            ].join(" ")}
          >
            <RefreshCw
              className={
                isSyncing
                  ? "h-3.5 w-3.5 animate-spin text-[var(--theme-gold)]"
                  : "h-3.5 w-3.5 text-[var(--theme-text-primary)]/90"
              }
              aria-hidden="true"
            />
            <span>{isSyncing ? "Synchronisation…" : "Sync Wikis"}</span>
          </button>
        </div>

        {/* Barre de progression visible uniquement pendant la synchro active */}
        {isSyncing && (
          <div
            role="status"
            aria-live="polite"
            className="absolute right-0 bottom-0 left-0 z-20 bg-[var(--theme-ink-deep)]/90 px-3 py-1"
          >
            <div className="flex items-center justify-between text-[10px] text-[var(--theme-text-secondary)]">
              <span className="truncate">
                {syncProgress
                  ? `${syncProgress.source} · ${syncProgress.status}`
                  : "Connexion aux sources wiki…"}
              </span>
              <span className="font-mono text-[var(--theme-gold)]">
                {syncPct !== null ? `${syncPct}%` : "…"}
              </span>
            </div>
            <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-black/35">
              {syncPct !== null ? (
                <div
                  className="h-full rounded-full bg-[var(--theme-gold)] transition-[width] duration-200"
                  style={{ width: `${syncPct}%` }}
                />
              ) : (
                <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--theme-gold)]/75" />
              )}
            </div>
          </div>
        )}
      </header>

      {!isSyncing && syncError && (
        <div
          role="alert"
          className="rounded-lg border border-plum/55 bg-plum/15 px-3 py-1.5 text-[11px] text-parchment"
        >
          Échec de synchronisation : {syncError}
        </div>
      )}

      {!isSyncing && !syncError && syncReport && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-bamboo/40 bg-celadon/25 px-3 py-1 text-[11px] text-parchment-soft"
        >
          <span>
            Sync terminée :{" "}
            <strong className="text-parchment">{syncReport.totalUpserted}</strong>{" "}
            fiches synchronisées ({syncReport.sources.length} source(s)).
          </span>
          {syncReport.sources.some((s) => s.status === "error") && (
            <span className="text-plum">
              {syncReport.sources.filter((s) => s.status === "error").length}{" "}
              erreur(s)
            </span>
          )}
        </div>
      )}
    </div>
  );
}
