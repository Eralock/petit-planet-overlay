import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import {
  GripVertical,
  Maximize2,
  Minimize2,
  Minus,
  Search,
  Settings,
  SlidersHorizontal,
  Sprout,
  X,
} from "lucide-react";
import {
  TAB_DEFINITIONS,
  type TabId,
  type WindowMode,
} from "../../theme/navigation";
import { StellarStarIcon, TabIcon } from "../bookmarks/BookmarkIcons";
import {
  QuickSearchDropdown,
  type QuickSearchSelection,
} from "./QuickSearchDropdown";

interface FloatingDockProps {
  mode: WindowMode;
  activeTab: TabId;
  searchQuery: string;
  oracleMode: boolean;
  matteOpacity: number;
  searchInputRef: RefObject<HTMLInputElement | null>;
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

export function FloatingDock({
  mode,
  activeTab,
  searchQuery,
  oracleMode,
  matteOpacity,
  searchInputRef,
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
}: FloatingDockProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const optionsBoxRef = useRef<HTMLDivElement | null>(null);
  const opacityPct = Math.round(matteOpacity * 100);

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
        "relative z-30 flex h-[50px] shrink-0 items-center justify-between gap-3 px-4 transition-colors duration-200",
        mode === "expanded" ? "border-b border-[#D4BC82]/22" : "",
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
          className="flex h-6 w-4 cursor-grab items-center justify-center rounded text-[#A3B6AF]/70 hover:text-[#F6F1E7] active:cursor-grabbing"
        >
          <GripVertical className="pointer-events-none h-3.5 w-3.5" />
        </span>

        <Sprout
          className="pointer-events-none h-4 w-4 text-[#8DBB99]"
          aria-hidden="true"
        />

        <span
          data-tauri-drag-region
          className="pointer-events-none font-display text-[19px] font-semibold tracking-wide text-[#F6F1E7]"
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
            "flex h-8 w-full max-w-[330px] items-center gap-2 rounded-full border px-3.5 transition-all duration-200 ease-[var(--ease-botanical)]",
            oracleMode
              ? "oracle-dock-ring"
              : "border-[#A6C4BA]/22 bg-[#324B46]/85 focus-within:border-[#D4BC82]/60",
          ].join(" ")}
        >
          {oracleMode ? (
            <StellarStarIcon className="h-3.5 w-3.5 shrink-0 text-[#E8C057]" />
          ) : (
            <Search className="h-3.5 w-3.5 shrink-0 text-[#A3B6AF]" />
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
            className="min-w-0 flex-1 bg-transparent text-xs text-[#F6F1E7] placeholder:text-[#A3B6AF] focus:outline-none"
          />

          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                setDropdownOpen(false);
              }}
              aria-label="Effacer la recherche"
              className="flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#A3B6AF] transition-colors hover:bg-white/10 hover:text-[#F6F1E7]"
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

      {/* Contrôles droite : icônes rapides en mode dock + Mode IA séparé + Options + Fenêtre */}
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
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bamboo/80",
                    isActive
                      ? "border-[#D4BC82]/55 bg-[#334E48]/90 text-[#F6F1E7]"
                      : "border-transparent text-[#D7D2C6]/80 hover:border-white/15 hover:bg-white/5 hover:text-[#F6F1E7]",
                  ].join(" ")}
                >
                  <TabIcon tabId={tab.id} className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        )}

        {/* Pilule dorée Mode IA séparée */}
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
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C057]",
            oracleMode
              ? "border-[#FAF0C8] bg-gradient-to-b from-[#DFC078] to-[#B79348] text-[#221D12] shadow-[0_0_16px_rgba(227,193,120,0.55)]"
              : "border-[#EED9A4]/85 bg-gradient-to-b from-[#C9AA67] to-[#9E8146] text-[#FFF9EC] shadow-[0_0_14px_rgba(227,193,120,0.35)] hover:brightness-110",
          ].join(" ")}
        >
          <StellarStarIcon className="h-3.5 w-3.5" />
          <span>Mode IA</span>
        </button>

        {/* Popover discret d'options (Verre mat & raccourcis) */}
        <div ref={optionsBoxRef} className="relative">
          <button
            type="button"
            onClick={() => setOptionsOpen((prev) => !prev)}
            aria-expanded={optionsOpen}
            aria-label="Options d'affichage et raccourcis"
            title="Opacité verre mat & raccourcis"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#A3B6AF] transition-colors hover:bg-white/10 hover:text-[#F6F1E7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/80"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          {optionsOpen && (
            <div className="absolute top-9 right-0 z-50 w-56 rounded-xl border border-[#D4BC82]/45 bg-[#223633]/95 p-3 shadow-xl backdrop-blur-md">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <label
                    htmlFor="matte-opacity-range"
                    className="font-medium text-[#D7D2C6]"
                  >
                    Verre mat
                  </label>
                  <span className="font-mono text-[#F6F1E7]">{opacityPct}%</span>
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

              <div className="mt-2.5 border-t border-white/10 pt-2 text-[10.5px] leading-relaxed text-[#A3B6AF]">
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
                className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D4BC82]/45 bg-[#2D4742] px-2.5 py-1.5 text-[11px] font-medium text-[#F6F1E7] transition-colors hover:border-[#D4BC82]/75 hover:bg-[#36554F]"
              >
                <Settings className="h-3.5 w-3.5 text-[#E3C178]" />
                <span>Paramètres & Mises à jour</span>
              </button>
            </div>
          )}
        </div>

        {/* Contrôles fenêtre minimalistes : — ⛶ × */}
        <div className="flex items-center gap-0.5 pl-0.5 text-[#D7D2C6]">
          <button
            type="button"
            onClick={onMinimizeToDock}
            title="Réduire en dock (Esc)"
            aria-label="Réduire en dock"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded transition-colors hover:bg-white/10 hover:text-[#F6F1E7]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleWindowMode}
            title={
              mode === "dock"
                ? "Déplier l'overlay (1080×700)"
                : "Réduire en dock (820×84)"
            }
            aria-label={
              mode === "dock" ? "Déplier l'overlay" : "Restaurer en dock"
            }
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded transition-colors hover:bg-white/10 hover:text-[#F6F1E7]"
          >
            {mode === "dock" ? (
              <Maximize2 className="h-3 w-3" />
            ) : (
              <Minimize2 className="h-3 w-3" />
            )}
          </button>

          <button
            type="button"
            onClick={onHideWindow}
            title="Masquer l'overlay (Alt+P)"
            aria-label="Masquer l'overlay"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded transition-colors hover:bg-white/10 hover:text-[#F6F1E7]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
