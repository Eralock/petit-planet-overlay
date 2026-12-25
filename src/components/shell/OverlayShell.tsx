import type { CSSProperties, ReactNode, RefObject } from "react";
import type { TabId, WindowMode } from "../../theme/navigation";
import type { UiThemeId } from "../../theme/themes";
import { BookmarkTabs } from "../bookmarks/BookmarkTabs";
import { FloatingDock } from "../dock/FloatingDock";
import type { QuickSearchSelection } from "../dock/QuickSearchDropdown";
import { FantasyFrame } from "./FantasyFrame";

interface OverlayShellProps {
  mode: WindowMode;
  theme: UiThemeId;
  activeTab: TabId;
  searchQuery: string;
  oracleMode: boolean;
  matteOpacity: number;
  windowError: string | null;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onThemeChange: (theme: UiThemeId) => void;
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
  theme,
  activeTab,
  searchQuery,
  oracleMode,
  matteOpacity,
  windowError,
  searchInputRef,
  onThemeChange,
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
      data-theme={theme}
      style={shellStyle}
      className={[
        "box-border h-full w-full bg-transparent text-[var(--theme-text-primary)] select-none",
        mode === "expanded"
          ? "pt-7 pr-[124px] pb-7 pl-10"
          : "pt-3.5 pr-[56px] pb-3.5 pl-10",
      ].join(" ")}
    >
      {/* Panneau verre mat avec overflow-visible pour débordement des ornements & rubans */}
      <div className="surface-matte relative flex h-full w-full min-w-0 flex-col overflow-visible">
        {/* Ornements aquarelle dynamiques selon le thème */}
        <FantasyFrame mode={mode} theme={theme} oracleMode={oracleMode} />

        {/* 5 rubans marque-pages débordant physiquement à droite */}
        {mode === "expanded" && (
          <BookmarkTabs
            theme={theme}
            activeTab={activeTab}
            onSelectTab={onSelectTab}
          />
        )}

        {/* Conteneur interne clippé au bord du panneau */}
        <div className="relative z-10 flex h-full w-full min-w-0 flex-col overflow-hidden rounded-[15px]">
          <FloatingDock
            mode={mode}
            theme={theme}
            activeTab={activeTab}
            searchQuery={searchQuery}
            oracleMode={oracleMode}
            matteOpacity={matteOpacity}
            searchInputRef={searchInputRef}
            onThemeChange={onThemeChange}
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
              className="herbarium-scroll flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-5 pt-3.5 pb-4"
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

        {/* Portal dédié aux tiroirs & modales : au-dessus de ::after (z-25) et FantasyFrame (z-30), strictement clippé au panneau */}
        <div
          id="overlay-modal-root"
          className="pointer-events-none absolute inset-0 z-40 overflow-hidden rounded-[15px]"
        />
      </div>
    </div>
  );
}
