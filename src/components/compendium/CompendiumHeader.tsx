import { RefreshCw } from "lucide-react";
import type { SyncProgress, SyncReport } from "../../db/types";
import {
  COMPENDIUM_CATEGORIES,
  type CompendiumCategory,
} from "../../theme/navigation";
import { CompendiumCategoryIcon } from "../bookmarks/BookmarkIcons";
import { CompendiumBannerArtwork } from "./CompendiumArtworks";

interface CompendiumHeaderProps {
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

const BANNER_GRADIENT: Record<CompendiumCategory, string> = {
  fish: "from-[#3A5956] to-[#5C7F78]",
  bug: "from-[#284438] via-[#345646] to-[#21362D]",
  shore: "from-[#284246] via-[#355659] to-[#203538]",
  crop: "from-[#2B4636] via-[#385944] to-[#22372A]",
  recipe: "from-[#3F3139] via-[#4E3C45] to-[#292026]",
  item: "from-[#383629] via-[#4A4635] to-[#26251C]",
};

export function CompendiumHeader({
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
  const meta =
    COMPENDIUM_CATEGORIES.find((item) => item.id === category) ??
    COMPENDIUM_CATEGORIES[0];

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
          "relative h-[106px] overflow-hidden rounded-[12px] border border-[#D4BC82]/55 bg-gradient-to-r shadow-[inset_0_1px_0_rgba(246,241,231,0.14)]",
          BANNER_GRADIENT[category],
        ].join(" ")}
      >
        {/* Illustration de fond */}
        {category === "fish" ? (
          <img
            src="/theme/sakura/banner-fish-bg.png"
            alt=""
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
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

        {/* Légère ombre gauche pour garantir le contraste du titre blanc */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1F3532]/55 via-[#1F3532]/15 to-transparent"
        />

        {/* Contenu de la bannière */}
        <div className="relative z-10 flex h-full items-end justify-between px-5 py-3.5">
          {/* Gauche : Titre + pilule compteur */}
          <div className="flex flex-col items-start gap-2 self-center">
            <h2 className="font-display text-[26px] font-semibold leading-none tracking-[0.01em] text-[#F6F2E9] drop-shadow-[0_2px_6px_rgba(12,22,20,0.45)]">
              Compendium — {meta.label}
            </h2>

            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1E322E]/75 px-3 py-0.5 font-mono text-xs font-medium text-[#F6F1E7] backdrop-blur-xs"
                title="Progression de la collection musée dans cette catégorie"
              >
                <CompendiumCategoryIcon
                  category={category}
                  className="h-3.5 w-3.5 text-[#D7D2C6]"
                />
                <span>
                  {collectedCount} / {totalCount}
                </span>
              </span>

              {filteredCount !== totalCount && (
                <span className="rounded-full border border-[#E8C057]/45 bg-[#1E322E]/75 px-2.5 py-0.5 font-mono text-[11px] text-[#E8C057]">
                  {filteredCount} affichés
                </span>
              )}
            </div>
          </div>

          {/* Bas-droit : bouton verre givré Sync Wikis */}
          <button
            type="button"
            onClick={onSyncWikis}
            disabled={isSyncing}
            aria-busy={isSyncing}
            className={[
              "flex cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-medium backdrop-blur-sm transition-all duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C057]/80",
              isSyncing
                ? "cursor-not-allowed border-[#E8C057]/55 bg-[#1E322E]/75 text-[#E8C057]"
                : "border-white/25 bg-[#4B6E68]/65 text-[#F6F2E9] hover:border-[#D4BC82]/65 hover:bg-[#557B74]/75",
            ].join(" ")}
          >
            <RefreshCw
              className={[
                "h-3.5 w-3.5",
                isSyncing ? "animate-spin text-[#E8C057]" : "text-[#F6F2E9]",
              ].join(" ")}
              aria-hidden="true"
            />
            <span>{isSyncing ? "Synchronisation…" : "Sync Wikis"}</span>
          </button>
        </div>

        {/* Bandeau fin en bas de bannière uniquement pendant sync active */}
        {isSyncing && (
          <div
            role="status"
            aria-live="polite"
            className="absolute right-0 bottom-0 left-0 z-20 bg-[#182926]/85 px-3 py-1"
          >
            <div className="flex items-center justify-between text-[10px] text-[#D7D2C6]">
              <span className="truncate">
                {syncProgress
                  ? `${syncProgress.source} · ${syncProgress.status}`
                  : "Connexion aux sources wiki…"}
              </span>
              <span className="font-mono text-[#E8C057]">
                {syncPct !== null ? `${syncPct}%` : "…"}
              </span>
            </div>
            <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-black/30">
              {syncPct !== null ? (
                <div
                  className="h-full rounded-full bg-[#E8C057] transition-[width] duration-200"
                  style={{ width: `${syncPct}%` }}
                />
              ) : (
                <div className="h-full w-1/3 animate-pulse rounded-full bg-[#E8C057]/75" />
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
            <strong className="font-semibold text-parchment">
              {syncReport.totalUpserted}
            </strong>{" "}
            entrées mises à jour.
          </span>
          <span className="font-mono text-[10px] text-parchment-muted">
            {syncReport.syncedAt}
          </span>
        </div>
      )}
    </div>
  );
}
