import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import {
  Check,
  GripVertical,
  PanelTopClose,
  PanelTopOpen,
  Search,
  Settings,
  Sprout,
  X,
} from "lucide-react";
import {
  TAB_DEFINITIONS,
  type TabId,
  type WindowMode,
} from "../../theme/navigation";
import {
  getUiTheme,
  UI_THEME_LIST,
  type UiThemeId,
} from "../../theme/themes";
import { StellarStarIcon, TabIcon } from "../bookmarks/BookmarkIcons";
import {
  QuickSearchDropdown,
  type QuickSearchSelection,
} from "./QuickSearchDropdown";

interface FloatingDockProps {
  mode: WindowMode;
  theme: UiThemeId;
  activeTab: TabId;
  searchQuery: string;
  oracleMode: boolean;
  matteOpacity: number;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onThemeChange: (theme: UiThemeId) => void;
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
}

function SummerShellIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 4.2C6.8 4.2 3.2 7.8 3.2 12.2C3.2 14.9 5 16.8 7.5 17.6L9.1 19.6H14.9L16.5 17.6C19 16.8 20.8 14.9 20.8 12.2C20.8 7.8 17.2 4.2 12 4.2Z"
        fill="#F0D38C"
      />
      <path
        d="M12 4.4V17.6M12 17.6L8.2 5.4M12 17.6L15.8 5.4M12 17.6L5.2 8.4M12 17.6L18.8 8.4"
        stroke="#B98A3E"
        strokeWidth="1.05"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />
      <path
        d="M8.8 19.5H15.2"
        stroke="#FFF4CE"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeOpacity="0.8"
      />
    </svg>
  );
}

function HalloweenBrandIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Croissant de lune doré */}
      <path
        d="M15.8 4.4A8.1 8.1 0 1 0 19.6 17.5A6.5 6.5 0 0 1 15.8 4.4Z"
        fill="#F4D37C"
      />
      {/* Mini-feuille d'automne / étoile */}
      <path
        d="M15.6 8.3L16.5 10.6L18.8 11.5L16.5 12.4L15.6 14.7L14.7 12.4L12.4 11.5L14.7 10.6L15.6 8.3Z"
        fill="#E69A4C"
      />
    </svg>
  );
}

function SakuraFlowerIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="6.8" r="3.4" fill="#F4B2C2" />
      <circle cx="17" cy="10.4" r="3.4" fill="#F4B2C2" />
      <circle cx="15.1" cy="16.2" r="3.4" fill="#F4B2C2" />
      <circle cx="8.9" cy="16.2" r="3.4" fill="#F4B2C2" />
      <circle cx="7" cy="10.4" r="3.4" fill="#F4B2C2" />
      <circle cx="12" cy="12" r="2.2" fill="#F0C258" />
    </svg>
  );
}

export function FloatingDock({
  mode,
  theme,
  activeTab,
  searchQuery,
  oracleMode,
  matteOpacity,
  searchInputRef,
  onThemeChange,
  onSearchChange,
  onSearchSubmit,
  onToggleOracleMode,
  onMatteOpacityChange,
  onQuickTabSelect,
  onToggleWindowMode,
  onHideWindow,
  onOpenSettings,
  onQuickSearchSelect,
  onAskOracleFromSearch,
}: FloatingDockProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const optionsBoxRef = useRef<HTMLDivElement | null>(null);
  const opacityPct = Math.round(matteOpacity * 100);
  const themeDef = getUiTheme(theme);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setDropdownOpen(false);
      }
      if (optionsBoxRef.current && !optionsBoxRef.current.contains(target)) {
        setOptionsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (dropdownOpen) {
          event.preventDefault();
          setDropdownOpen(false);
        } else if (optionsOpen) {
          event.preventDefault();
          setOptionsOpen(false);
        }
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [dropdownOpen, optionsOpen]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDropdownOpen(false);
    onSearchSubmit();
  };

  return (
    <header
      data-tauri-drag-region
      className={[
        "relative z-30 flex h-[50px] min-w-0 shrink-0 items-center justify-between gap-3 px-4 transition-colors duration-200",
        mode === "expanded" ? "border-b border-[var(--theme-divider)]" : "",
      ].join(" ")}
    >
      {/* Poignée drag & identité Petit Planet */}
      <div
        data-tauri-drag-region
        className="flex shrink-0 items-center gap-1.5"
      >
        <span
          data-tauri-drag-region
          title="Déplacer l'overlay"
          className="flex h-6 w-4 cursor-grab items-center justify-center rounded text-[var(--theme-text-muted)]/75 hover:text-[var(--theme-text-primary)] active:cursor-grabbing"
        >
          <GripVertical className="pointer-events-none h-3.5 w-3.5" />
        </span>

        {theme === "summer" ? (
          <SummerShellIcon className="pointer-events-none h-[20px] w-[20px]" />
        ) : theme === "halloween" ? (
          <HalloweenBrandIcon className="pointer-events-none h-[19px] w-[19px]" />
        ) : (
          <Sprout
            className="pointer-events-none h-4 w-4 text-[#8DBB99]"
            aria-hidden="true"
          />
        )}

        <span
          data-tauri-drag-region
          className="pointer-events-none font-display text-[19px] font-semibold tracking-wide text-[var(--theme-text-primary)]"
        >
          Petit Planet
        </span>
      </div>

      {/* Champ de recherche central en pilule */}
      <div
        ref={searchBoxRef}
        className="relative flex min-w-0 flex-1 justify-center"
      >
        <form
          onSubmit={handleSubmit}
          className={[
            "flex h-8 w-full max-w-[320px] items-center gap-2 rounded-full border px-3.5 transition-all duration-200 ease-[var(--ease-botanical)]",
            oracleMode
              ? "oracle-dock-ring"
              : "border-[var(--theme-search-border)] bg-[var(--theme-search-bg)] focus-within:border-[var(--theme-search-focus)]",
          ].join(" ")}
        >
          {oracleMode ? (
            <StellarStarIcon className="h-3.5 w-3.5 shrink-0 text-[var(--theme-gold)]" />
          ) : (
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--theme-text-muted)]" />
          )}

          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (!oracleMode && searchQuery.trim().length > 0) {
                setDropdownOpen(true);
              }
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              onSearchChange(nextVal);
              if (!oracleMode) {
                setDropdownOpen(nextVal.trim().length > 0);
              }
            }}
            placeholder={
              oracleMode
                ? "Interroger l'Oracle stellaire (Ctrl+I)"
                : "Rechercher poisson, insecte, voisin..."
            }
            aria-label={
              oracleMode
                ? "Question pour l'Oracle IA"
                : "Recherche rapide dans l'overlay"
            }
            className="min-w-0 flex-1 bg-transparent text-xs text-[var(--theme-text-primary)] placeholder:text-[var(--theme-text-muted)] focus:outline-none"
          />

          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                setDropdownOpen(false);
              }}
              aria-label="Effacer la recherche"
              className="flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--theme-text-muted)] transition-colors hover:bg-white/10 hover:text-[var(--theme-text-primary)]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </form>

        {!oracleMode && mode === "expanded" && (
          <div className="absolute top-full left-1/2 w-full max-w-[420px] -translate-x-1/2">
            <QuickSearchDropdown
              query={searchQuery}
              open={dropdownOpen}
              onSelect={onQuickSearchSelect}
              onAskOracle={onAskOracleFromSearch}
              onClose={() => setDropdownOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Contrôles droite : icônes rapides (dock) + Switch Thème + Mode IA + Popover + Fenêtre */}
      <div className="flex shrink-0 items-center gap-2">
        {mode === "dock" && (
          <div className="flex items-center gap-1 pr-1">
            {TAB_DEFINITIONS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onQuickTabSelect(tab.id)}
                  title={tab.label}
                  aria-label={`Ouvrir ${tab.label}`}
                  className={[
                    "flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border transition-all duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/80",
                    isActive
                      ? "border-[var(--theme-border-strong)] bg-[var(--theme-pill-active-bg)] text-[var(--theme-text-primary)]"
                      : "border-transparent text-[var(--theme-text-secondary)]/80 hover:border-white/15 hover:bg-white/5 hover:text-[var(--theme-text-primary)]",
                  ].join(" ")}
                >
                  <TabIcon tabId={tab.id} className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        )}

        {/* Bouton Switch de Thème ouvrant le mini-menu (Thèmes Été/Sakura/Halloween + Verre mat + Raccourcis) */}
        <div ref={optionsBoxRef} className="relative">
          <button
            type="button"
            data-testid="theme-switch-button"
            onClick={() => setOptionsOpen((prev) => !prev)}
            aria-expanded={optionsOpen}
            title={`Thème actif : ${themeDef.name} — Thèmes, opacité & raccourcis`}
            aria-label={`Changer de thème ou options (actuel : ${themeDef.shortName})`}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--theme-pill-border)] bg-[var(--theme-pill-bg)] text-[var(--theme-text-secondary)] transition-all duration-150 hover:border-[var(--theme-border-strong)] hover:bg-[var(--theme-pill-bg-hover)] hover:text-[var(--theme-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/80"
          >
            {theme === "summer" ? (
              <SummerShellIcon className="h-4 w-4 shrink-0" />
            ) : theme === "halloween" ? (
              <HalloweenBrandIcon className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <SakuraFlowerIcon className="h-3.5 w-3.5 shrink-0" />
            )}
          </button>

          {optionsOpen && (
            <div className="absolute top-9 right-0 z-50 w-60 rounded-xl border border-[var(--theme-popover-border)] bg-[var(--theme-popover-bg)] p-3 shadow-2xl backdrop-blur-md">
              {/* Sélecteur de thème avec aperçu pastilles */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[var(--theme-text-secondary)]">
                  Thème de l&apos;interface
                </p>
                <div className="flex flex-col gap-1.5">
                  {UI_THEME_LIST.map((item) => {
                    const selected = item.id === theme;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`theme-option-${item.id}`}
                        onClick={() => onThemeChange(item.id)}
                        className={[
                          "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors",
                          selected
                            ? "border-[var(--theme-border-strong)] bg-[var(--theme-pill-active-bg)] text-[var(--theme-text-primary)]"
                            : "border-[var(--theme-border-subtle)] bg-white/[0.03] text-[var(--theme-text-secondary)] hover:bg-white/[0.07] hover:text-[var(--theme-text-primary)]",
                        ].join(" ")}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="flex items-center -space-x-1">
                            {item.swatches.map((hex) => (
                              <span
                                key={hex}
                                className="h-3 w-3 rounded-full border border-white/30"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                          <span className="truncate font-medium">
                            {item.name}
                          </span>
                        </span>
                        {selected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--theme-gold)]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-2.5 space-y-1.5 border-t border-white/10 pt-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <label
                    htmlFor="matte-opacity-range"
                    className="font-medium text-[var(--theme-text-secondary)]"
                  >
                    Verre mat
                  </label>
                  <span className="font-mono text-[var(--theme-text-primary)]">
                    {opacityPct}%
                  </span>
                </div>
                <input
                  id="matte-opacity-range"
                  type="range"
                  min={0.62}
                  max={0.98}
                  step={0.02}
                  value={matteOpacity}
                  onChange={(e) => onMatteOpacityChange(Number(e.target.value))}
                  className="matte-opacity-slider w-full cursor-pointer"
                />
              </div>

              <div className="mt-2.5 border-t border-white/10 pt-2 text-[10.5px] leading-relaxed text-[var(--theme-text-muted)]">
                <p className="font-mono">Alt+P · Afficher / Masquer</p>
                <p className="font-mono">Ctrl+K · Recherche · Ctrl+I · IA</p>
                <p className="font-mono">Esc · Réduire en dock</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setOptionsOpen(false);
                  onOpenSettings("updates");
                }}
                className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--theme-popover-border)] bg-[var(--theme-button-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--theme-text-primary)] transition-colors hover:border-[var(--theme-border-strong)] hover:bg-[var(--theme-button-bg-hover)]"
              >
                <Settings className="h-3.5 w-3.5 text-[var(--theme-gold)]" />
                <span>Paramètres &amp; Mises à jour</span>
              </button>
            </div>
          )}
        </div>

        {/* Pilule dorée Mode IA lumineuse */}
        <button
          type="button"
          onClick={() => {
            setDropdownOpen(false);
            onToggleOracleMode();
          }}
          aria-pressed={oracleMode}
          title={
            oracleMode
              ? "Désactiver le mode Oracle IA (Ctrl+I)"
              : "Activer le mode Oracle IA (Ctrl+I)"
          }
          className={[
            "flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-all duration-200",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar",
            oracleMode ? themeDef.aiButton.active : themeDef.aiButton.inactive,
          ].join(" ")}
        >
          <StellarStarIcon
            className={["h-3.5 w-3.5", themeDef.aiButton.iconClass].join(" ")}
          />
          <span>Mode IA</span>
        </button>

        {/* Contrôles fenêtre : bascule barre ↔ fenêtre + fermer */}
        <div className="flex items-center gap-0.5 pl-0.5 text-[var(--theme-text-secondary)]">
          <button
            type="button"
            onClick={onToggleWindowMode}
            title={
              mode === "dock"
                ? "Passer en mode fenêtre (1080×700)"
                : "Passer en mode barre (820×84)"
            }
            aria-label={
              mode === "dock"
                ? "Passer en mode fenêtre"
                : "Passer en mode barre"
            }
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded transition-colors hover:bg-white/10 hover:text-[var(--theme-text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-border-strong)]"
          >
            {mode === "dock" ? (
              <PanelTopOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelTopClose className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onHideWindow}
            title="Masquer l'overlay (Alt+P)"
            aria-label="Masquer l'overlay"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded transition-colors hover:bg-white/10 hover:text-[var(--theme-text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-border-strong)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
