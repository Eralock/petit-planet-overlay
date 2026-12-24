import type { CSSProperties, ReactNode, RefObject } from "react";
import type { TabId, WindowMode } from "../../theme/navigation";
import { BookmarkTabs } from "../bookmarks/BookmarkTabs";
import { FloatingDock } from "../dock/FloatingDock";
import type { QuickSearchSelection } from "../dock/QuickSearchDropdown";
import { FantasyFrame } from "./FantasyFrame";

interface OverlayShellProps {
  mode: WindowMode;
  activeTab: TabId;
  searchQuery: string;
  oracleMode: boolean;
  matteOpacity: number;
  windowError: string | null;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSelectTab: (tab: TabId) => void;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  onToggleOracleMode: () => void;
  onMatteOpacityChange: (value: number) => void;
  onQuickTabSelect: (tab: TabId) => void;
  onToggleWindowMode: () => void;
  onMinimizeToDock: () => void;
  onHideWindow: () => void;
  onOpenSettings: (section?: "appearance" | "ai" | "data" | "updates") => void;
  onQuickSearchSelect: (selection: QuickSearchSelection) => void;
  onAskOracleFromSearch: (query: string) => void;
  children: ReactNode;
}

export function OverlayShell({
  mode,
  activeTab,
  searchQuery,
  oracleMode,
  matteOpacity,
  windowError,
  searchInputRef,
  onSelectTab,
  onSearchChange,
  onSearchSubmit,
  onToggleOracleMode,
  onMatteOpacityChange,
  onQuickTabSelect,
  onToggleWindowMode,
  onMinimizeToDock,
  onHideWindow,
  onOpenSettings,
  onQuickSearchSelect,
  onAskOracleFromSearch,
  children,
}: OverlayShellProps) {
  const shellStyle = {
    "--matte-opacity": matteOpacity.toFixed(2),
  } as CSSProperties;

  return (
    <div
      style={shellStyle}
      className={[
        "h-full w-full bg-transparent text-[#F6F1E7] select-none",
        mode === "expanded"
          ? "pt-[28px] pr-[118px] pb-[28px] pl-[42px]"
          : "px-[28px] py-[14px]",
      ].join(" ")}
    >
      {/* Panneau verre mat avec overflow-visible pour débordement des ornements & rubans */}
      <div className="surface-matte relative flex h-full w-full flex-col overflow-visible">
        {/* Ornements aquarelle sakura & bambou débordant du cadre */}
        <FantasyFrame mode={mode} oracleMode={oracleMode} />

        {/* 5 rubans marque-pages débordant physiquement à droite */}
        {mode === "expanded" && (
          <BookmarkTabs activeTab={activeTab} onSelectTab={onSelectTab} />
        )}

        {/* Conteneur interne clippé au bord du panneau */}
        <div className="relative z-10 flex h-full w-full flex-col overflow-hidden rounded-[15px]">
          <FloatingDock
            mode={mode}
            activeTab={activeTab}
            searchQuery={searchQuery}
            oracleMode={oracleMode}
            matteOpacity={matteOpacity}
            searchInputRef={searchInputRef}
            onSearchChange={onSearchChange}
            onSearchSubmit={onSearchSubmit}
            onToggleOracleMode={onToggleOracleMode}
            onMatteOpacityChange={onMatteOpacityChange}
            onQuickTabSelect={onQuickTabSelect}
            onToggleWindowMode={onToggleWindowMode}
            onMinimizeToDock={onMinimizeToDock}
            onHideWindow={onHideWindow}
            onOpenSettings={onOpenSettings}
            onQuickSearchSelect={onQuickSearchSelect}
            onAskOracleFromSearch={onAskOracleFromSearch}
          />

          {mode === "expanded" && (
            <section
              id={`panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`bookmark-tab-${activeTab}`}
              className="herbarium-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pt-4 pb-4"
            >
              {windowError && (
                <div className="mb-3 rounded-lg border border-plum/50 bg-plum/12 px-3 py-2 text-xs text-parchment">
                  Erreur fenêtre Tauri : {windowError}
                </div>
              )}
              {children}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
