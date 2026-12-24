import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { OverlayShell } from "./components/shell/OverlayShell";
import {
  COMPENDIUM_CATEGORIES,
  type CompendiumCategory,
  type TabId,
  type WindowMode,
} from "./theme/navigation";
import {
  loadSavedUiTheme,
  readStoredUiThemeSync,
  saveUiTheme,
  type UiThemeId,
} from "./theme/themes";
import { dbClient } from "./db/client";
import type { Entry } from "./db/types";
import type { QuickSearchSelection } from "./components/dock/QuickSearchDropdown";
import { OracleView } from "./components/ai/OracleView";
import { CompendiumView } from "./components/compendium/CompendiumView";
import { MapView } from "./components/map/MapView";
import { NeighborsView } from "./components/neighbors/NeighborsView";
import { NotesView } from "./components/notes/NotesView";
import {
  SettingsModal,
  type SettingsSection,
} from "./components/settings/SettingsModal";

const COMPENDIUM_CATEGORY_SET = new Set<string>(
  COMPENDIUM_CATEGORIES.map((c) => c.id),
);
const MATTE_OPACITY_SETTING_KEY = "ui.matte_opacity";
const MATTE_OPACITY_LOCAL_KEY = "pp.ui.matte_opacity";
const DEFAULT_MATTE_OPACITY = 0.88;

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function clampMatteOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MATTE_OPACITY;
  return Math.min(0.98, Math.max(0.62, Math.round(value * 100) / 100));
}

export default function App() {
  const [mode, setMode] = useState<WindowMode>(() =>
    isTauriRuntime() ? "dock" : "expanded",
  );
  const [activeTab, setActiveTab] = useState<TabId>("compendium");
  const [compendiumCategory, setCompendiumCategory] =
    useState<CompendiumCategory>("fish");
  const [searchQuery, setSearchQuery] = useState("");
  const [oracleMode, setOracleMode] = useState(false);
  const [oracleQuestion, setOracleQuestion] = useState<string | null>(null);
  const [oracleSubmitNonce, setOracleSubmitNonce] = useState(0);
  const [matteOpacity, setMatteOpacity] = useState<number>(DEFAULT_MATTE_OPACITY);
  const [uiTheme, setUiTheme] = useState<UiThemeId>(() =>
    readStoredUiThemeSync(),
  );
  const [previewHidden, setPreviewHidden] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] =
    useState<SettingsSection>("updates");

  const [focusedEntryId, setFocusedEntryId] = useState<string | null>(null);
  const [focusedMapZone, setFocusedMapZone] = useState<string | null>(null);
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);
  const [windowError, setWindowError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const opacitySaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const isTauri =
      typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

    async function loadMatteOpacity() {
      if (isTauri) {
        try {
          const raw = await dbClient.getSetting(MATTE_OPACITY_SETTING_KEY);
          if (active && raw !== null) {
            setMatteOpacity(clampMatteOpacity(Number.parseFloat(raw)));
          }
          return;
        } catch {
          // fallback silencieux vers la valeur par défaut
        }
      }
      try {
        const raw = window.localStorage.getItem(MATTE_OPACITY_LOCAL_KEY);
        if (active && raw !== null) {
          setMatteOpacity(clampMatteOpacity(Number.parseFloat(raw)));
        }
      } catch {
        // localStorage indisponible
      }
    }

    void loadMatteOpacity();
    void loadSavedUiTheme(isTauri).then((savedTheme) => {
      if (active) {
        setUiTheme(savedTheme);
      }
    });
    return () => {
      active = false;
      if (opacitySaveTimerRef.current !== null) {
        window.clearTimeout(opacitySaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = uiTheme;
  }, [uiTheme]);

  const handleThemeChange = useCallback((nextTheme: UiThemeId) => {
    setUiTheme(nextTheme);
    void saveUiTheme(nextTheme, isTauriRuntime());
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--matte-opacity",
      matteOpacity.toFixed(2),
    );
  }, [matteOpacity]);

  const handleMatteOpacityChange = useCallback((nextValue: number) => {
    const clamped = clampMatteOpacity(nextValue);
    setMatteOpacity(clamped);

    if (opacitySaveTimerRef.current !== null) {
      window.clearTimeout(opacitySaveTimerRef.current);
    }
    opacitySaveTimerRef.current = window.setTimeout(() => {
      const serialized = clamped.toFixed(2);
      const isTauri =
        typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
      if (isTauri) {
        void dbClient
          .setSetting(MATTE_OPACITY_SETTING_KEY, serialized)
          .catch(() => {});
      }
      try {
        window.localStorage.setItem(MATTE_OPACITY_LOCAL_KEY, serialized);
      } catch {
        // ignore storage errors
      }
    }, 150);
  }, []);

  const applyWindowMode = useCallback(
    async (next: WindowMode) => {
      if (next === mode) return;
      try {
        await invoke<string>("set_window_mode", { mode: next });
        setMode(next);
        setWindowError(null);
      } catch (err) {
        // Permet de tester le shell dans un navigateur standard hors runtime Tauri
        const isBrowserPreview =
          typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
        if (isBrowserPreview) {
          setMode(next);
          setWindowError(null);
        } else {
          setWindowError(err instanceof Error ? err.message : String(err));
        }
      }
    },
    [mode],
  );

  const handleToggleWindowMode = () => {
    void applyWindowMode(mode === "dock" ? "expanded" : "dock");
  };

  const handleMinimizeToDock = useCallback(() => {
    void applyWindowMode("dock");
  }, [applyWindowMode]);

  const handleHideWindow = useCallback(async () => {
    if (isTauriRuntime()) {
      try {
        await getCurrentWindow().hide();
      } catch (err) {
        setWindowError(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    setPreviewHidden(true);
  }, []);

  const handleQuickTabSelect = (tab: TabId) => {
    setActiveTab(tab);
    if (tab === "ai") {
      setOracleMode(true);
    }
    if (mode === "dock") {
      void applyWindowMode("expanded");
    }
  };

  const handleToggleOracleMode = () => {
    setOracleMode((prev) => !prev);
  };

  const handleOpenSettings = useCallback(
    (section: SettingsSection = "updates") => {
      setSettingsSection(section);
      setSettingsOpen(true);
      if (mode === "dock") {
        void applyWindowMode("expanded");
      }
    },
    [mode, applyWindowMode],
  );

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (!oracleMode && value.trim().length > 0 && mode === "dock") {
      void applyWindowMode("expanded");
    }
  };

  const handleOpenMapZone = useCallback(
    (zoneName: string) => {
      setFocusedMapZone(zoneName);
      setActiveTab("map");
      if (mode === "dock") {
        void applyWindowMode("expanded");
      }
    },
    [mode, applyWindowMode],
  );

  const openEntry = useCallback(
    (entry: Entry) => {
      if (
        entry.category === "neighbor" ||
        entry.category === "zone" ||
        entry.category === "islet"
      ) {
        setActiveTab("neighbors");
        setFocusedEntryId(entry.id);
      } else {
        if (COMPENDIUM_CATEGORY_SET.has(entry.category)) {
          setCompendiumCategory(entry.category as CompendiumCategory);
        }
        setActiveTab("compendium");
        setFocusedEntryId(entry.id);
      }
      setSearchQuery("");
      if (mode === "dock") {
        void applyWindowMode("expanded");
      }
    },
    [mode, applyWindowMode],
  );

  const handleQuickSearchSelect = useCallback(
    (selection: QuickSearchSelection) => {
      if (selection.kind === "compendium" || selection.kind === "neighbor") {
        openEntry(selection.entry);
        return;
      }
      if (selection.kind === "map") {
        setSearchQuery("");
        handleOpenMapZone(selection.mapName);
        return;
      }
      if (selection.kind === "note") {
        setSearchQuery("");
        setFocusedNoteId(selection.noteId);
        setActiveTab("notes");
        if (mode === "dock") {
          void applyWindowMode("expanded");
        }
      }
    },
    [openEntry, handleOpenMapZone, mode, applyWindowMode],
  );

  const triggerOracleQuestion = useCallback(
    (question: string) => {
      const trimmed = question.trim();
      if (!trimmed) return;
      setOracleMode(true);
      setActiveTab("ai");
      setOracleQuestion(trimmed);
      setOracleSubmitNonce((n) => n + 1);
      if (mode === "dock") {
        void applyWindowMode("expanded");
      }
    },
    [mode, applyWindowMode],
  );

  const handleSearchSubmit = () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    if (oracleMode) {
      triggerOracleQuestion(trimmed);
      setSearchQuery("");
      return;
    }
    if (mode === "dock") {
      void applyWindowMode("expanded");
    }
  };

  const clearFocusedEntry = useCallback(() => setFocusedEntryId(null), []);
  const clearFocusedNote = useCallback(() => setFocusedNoteId(null), []);

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();

      // Ctrl+K : focus recherche dock
      if ((event.ctrlKey || event.metaKey) && !event.altKey && key === "k") {
        event.preventDefault();
        setPreviewHidden(false);
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        });
        return;
      }

      // Ctrl+I : bascule mode Oracle IA
      if ((event.ctrlKey || event.metaKey) && !event.altKey && key === "i") {
        event.preventDefault();
        setPreviewHidden(false);
        setOracleMode((prev) => !prev);
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
        });
        return;
      }

      // Alt+P : fallback navigateur (hors Tauri où le raccourci global OS gère hide/show)
      if (event.altKey && !event.ctrlKey && !event.metaKey && key === "p") {
        const isBrowserPreview =
          typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
        if (isBrowserPreview) {
          event.preventDefault();
          setPreviewHidden((prev) => !prev);
        }
        return;
      }

      // Esc : replier en dock si aucune modale ni dropdown n'a consommé la touche
      if (event.key === "Escape" && !event.defaultPrevented) {
        if (document.querySelector('[role="dialog"]')) {
          return;
        }
        if (mode === "expanded") {
          event.preventDefault();
          void applyWindowMode("dock");
        }
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [mode, applyWindowMode]);

  if (previewHidden) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-transparent">
        <button
          type="button"
          onClick={() => setPreviewHidden(false)}
          className="surface-matte cursor-pointer rounded-full border border-bamboo/50 px-3.5 py-1.5 text-xs font-medium text-parchment focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/85"
        >
          Afficher Petit Planet (Alt+P)
        </button>
      </div>
    );
  }

  const isPreviewCanvas =
    !isTauriRuntime() &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "1";

  const shellNode = (
    <OverlayShell
      mode={mode}
      theme={uiTheme}
      activeTab={activeTab}
      searchQuery={searchQuery}
      oracleMode={oracleMode}
      matteOpacity={matteOpacity}
      windowError={windowError}
      searchInputRef={searchInputRef}
      onThemeChange={handleThemeChange}
      onSelectTab={setActiveTab}
      onSearchChange={handleSearchChange}
      onSearchSubmit={handleSearchSubmit}
      onToggleOracleMode={handleToggleOracleMode}
      onMatteOpacityChange={handleMatteOpacityChange}
      onQuickTabSelect={handleQuickTabSelect}
      onToggleWindowMode={handleToggleWindowMode}
      onMinimizeToDock={handleMinimizeToDock}
      onHideWindow={() => {
        void handleHideWindow();
      }}
      onOpenSettings={handleOpenSettings}
      onQuickSearchSelect={handleQuickSearchSelect}
      onAskOracleFromSearch={triggerOracleQuestion}
    >
      {activeTab === "compendium" && (
        <CompendiumView
          theme={uiTheme}
          category={compendiumCategory}
          searchQuery={oracleMode ? "" : searchQuery}
          focusedEntryId={focusedEntryId}
          onClearFocusedEntry={clearFocusedEntry}
          onSelectCategory={setCompendiumCategory}
        />
      )}

      {activeTab === "neighbors" && (
        <NeighborsView
          searchQuery={oracleMode ? "" : searchQuery}
          focusedEntryId={focusedEntryId}
          onClearFocusedEntry={clearFocusedEntry}
          onOpenMapZone={handleOpenMapZone}
        />
      )}

      {activeTab === "map" && (
        <MapView
          searchQuery={oracleMode ? "" : searchQuery}
          focusedZone={focusedMapZone}
        />
      )}

      <div className={activeTab === "notes" ? "h-full" : "hidden"}>
        <NotesView
          searchQuery={oracleMode ? "" : searchQuery}
          focusedNoteId={focusedNoteId}
          onClearFocusedNote={clearFocusedNote}
        />
      </div>

      <div className={activeTab === "ai" ? "h-full" : "hidden"}>
        <OracleView
          oracleMode={oracleMode}
          pendingQuestion={oracleQuestion}
          submitNonce={oracleSubmitNonce}
          onEnableOracle={() => setOracleMode(true)}
          onOpenLocalEntry={openEntry}
          onOpenMapZone={handleOpenMapZone}
        />
      </div>

      <SettingsModal
        open={settingsOpen}
        initialSection={settingsSection}
        matteOpacity={matteOpacity}
        onMatteOpacityChange={handleMatteOpacityChange}
        onClose={() => setSettingsOpen(false)}
      />
    </OverlayShell>
  );

  if (isPreviewCanvas) {
    return (
      <div
        className="flex h-screen w-screen items-center justify-center overflow-hidden"
        style={{
          background:
            uiTheme === "halloween"
              ? "radial-gradient(circle at 38% 12%, #6d535c 0%, #3e2845 36%, #241932 72%, #171022 100%)"
              : "radial-gradient(circle at 22% 22%, #c9b5d4 0%, #d8c7d1 30%, #e7d9cf 58%, #bcd0c7 100%)",
        }}
      >
        <div
          className="transition-all duration-300"
          style={{
            width: mode === "expanded" ? "1080px" : "820px",
            height: mode === "expanded" ? "700px" : "84px",
          }}
        >
          {shellNode}
        </div>
      </div>
    );
  }

  return shellNode;
}
