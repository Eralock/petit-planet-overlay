import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import {
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Heart,
  Keyboard,
  Loader2,
  Palette,
  RefreshCw,
  RotateCw,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { dbClient } from "../../db/client";
import type { SyncProgress, SyncReport } from "../../db/types";
import {
  DEFAULT_AI_SETTINGS,
  loadAiSettings,
  type AiSettings,
} from "../../services/ai";
import {
  PET_XP_PER_LEVEL,
  createDefaultPetCare,
  feedPetManual,
  loadPetCare,
  loadPetSettings,
  onPetCareChanged,
  onPetSettingsChanged,
  savePetCare,
  savePetSettings,
  type PetCareState,
} from "../../services/pet";
import {
  DEFAULT_PET_SETTINGS,
  type PetBehavior,
  type PetSettings,
} from "../pet/petStateMachine";
import { PetSprite } from "../pet/PetSprite";
import { AiSettingsPanel } from "../ai/AiSettingsPanel";

export type SettingsSection = "appearance" | "pet" | "ai" | "data" | "updates";

interface SettingsModalProps {
  open: boolean;
  initialSection?: SettingsSection;
  matteOpacity: number;
  onMatteOpacityChange: (value: number) => void;
  onClose: () => void;
}

const GITHUB_RELEASES_URL =
  "https://github.com/Eralock/petit-planet-overlay/releases";

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  icon: typeof Palette;
}> = [
  { id: "appearance", label: "Apparence", icon: Palette },
  { id: "pet", label: "Compagnon bureau", icon: Heart },
  { id: "ai", label: "Oracle IA", icon: Sparkles },
  { id: "data", label: "Données", icon: Database },
  { id: "updates", label: "Mises à jour", icon: Download },
];

type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "up-to-date"; checkedAt: string }
  | { status: "available"; version: string; body: string; date?: string }
  | { status: "downloading"; version: string; pct: number }
  | { status: "installed"; version: string }
  | { status: "error"; message: string };

function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function SettingsModal({
  open,
  initialSection = "updates",
  matteOpacity,
  onMatteOpacityChange,
  onClose,
}: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [appVersion, setAppVersion] = useState("0.1.0");
  const [aiSettings, setAiSettings] = useState<AiSettings>(DEFAULT_AI_SETTINGS);
  const [petSettings, setPetSettings] =
    useState<PetSettings>(DEFAULT_PET_SETTINGS);
  const [petCare, setPetCare] = useState<PetCareState>(() =>
    createDefaultPetCare(),
  );
  const [feedingPet, setFeedingPet] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateState>({ status: "idle" });
  const [pendingUpdate, setPendingUpdate] = useState<Update | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [syncReport, setSyncReport] = useState<SyncReport | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setSection(initialSection);
  }, [open, initialSection]);

  useEffect(() => {
    if (!open) return;
    if (isTauri()) {
      void getVersion()
        .then(setAppVersion)
        .catch(() => setAppVersion("0.1.0"));
    }
    void loadAiSettings()
      .then(setAiSettings)
      .catch(() => setAiSettings(DEFAULT_AI_SETTINGS));
    void loadPetSettings()
      .then(setPetSettings)
      .catch(() => setPetSettings(DEFAULT_PET_SETTINGS));
    void loadPetCare()
      .then(setPetCare)
      .catch(() => setPetCare(createDefaultPetCare()));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let unlistenSettings: (() => void) | null = null;
    let unlistenCare: (() => void) | null = null;
    void onPetSettingsChanged((updated) => {
      setPetSettings(updated);
    }).then((fn) => {
      unlistenSettings = fn;
    });
    void onPetCareChanged((updatedCare) => {
      setPetCare(updatedCare);
    }).then((fn) => {
      unlistenCare = fn;
    });
    return () => {
      if (unlistenSettings) unlistenSettings();
      if (unlistenCare) unlistenCare();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !isTauri()) return;
    let unlisten: (() => void) | null = null;
    void dbClient.onSyncProgress((progress) => {
      setSyncProgress(progress);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [open]);

  if (!open) return null;

  const opacityPct = Math.round(matteOpacity * 100);

  const handleCheckUpdate = async () => {
    if (!isTauri()) {
      setUpdateState({
        status: "error",
        message: "La mise à jour automatique nécessite l'application desktop.",
      });
      return;
    }
    setUpdateState({ status: "checking" });
    setPendingUpdate(null);
    try {
      const update = await check();
      if (update) {
        setPendingUpdate(update);
        setUpdateState({
          status: "available",
          version: update.version,
          body: update.body ?? "Nouvelle version disponible sur GitHub.",
          date: update.date,
        });
      } else {
        setUpdateState({
          status: "up-to-date",
          checkedAt: new Date().toLocaleTimeString("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
      }
    } catch (err) {
      setUpdateState({
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleInstallUpdate = async () => {
    if (!pendingUpdate) return;
    const version = pendingUpdate.version;
    let totalBytes = 0;
    let downloadedBytes = 0;
    setUpdateState({ status: "downloading", version, pct: 0 });
    try {
      await pendingUpdate.downloadAndInstall((event) => {
        if (event.event === "Started") {
          totalBytes = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloadedBytes += event.data.chunkLength;
          const pct =
            totalBytes > 0
              ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
              : 0;
          setUpdateState({ status: "downloading", version, pct });
        } else if (event.event === "Finished") {
          setUpdateState({ status: "installed", version });
        }
      });
      setUpdateState({ status: "installed", version });
    } catch (err) {
      setUpdateState({
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleRelaunch = async () => {
    try {
      await relaunch();
    } catch (err) {
      setUpdateState({
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleSyncWikis = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncError(null);
    setSyncReport(null);
    try {
      const report = await dbClient.syncWikis(false);
      setSyncReport(report);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenReleases = async () => {
    if (isTauri()) {
      await invoke("open_external_url", { url: GITHUB_RELEASES_URL }).catch(
        () => undefined,
      );
    } else {
      window.open(GITHUB_RELEASES_URL, "_blank", "noopener,noreferrer");
    }
  };

  const handleUpdatePetSettings = (patch: Partial<PetSettings>) => {
    setPetSettings((prev) => {
      const optimistic = { ...prev, ...patch };
      void savePetSettings(patch, prev)
        .then(setPetSettings)
        .catch(() => undefined);
      return optimistic;
    });
  };

  const handleToggleAutoFeed = () => {
    const nextAuto = !petCare.autoFeedOnTask;
    setPetCare((prev) => ({ ...prev, autoFeedOnTask: nextAuto }));
    void savePetCare({ autoFeedOnTask: nextAuto }, petCare)
      .then(setPetCare)
      .catch(() => undefined);
  };

  const handleFeedPetManual = async () => {
    if (feedingPet || petCare.treats <= 0) return;
    setFeedingPet(true);
    try {
      const res = await feedPetManual();
      setPetCare(res.care);
    } finally {
      setFeedingPet(false);
    }
  };

  const modal = (
    <div
      className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-full w-full max-w-[660px] flex-col overflow-hidden rounded-2xl border border-[var(--theme-popover-border)] bg-[var(--theme-popover-bg)] text-[var(--theme-text-primary)] shadow-[0_20px_60px_rgba(0,0,0,0.6)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Settings className="h-4 w-4 text-[#E3C178]" />
            <h2
              id="settings-modal-title"
              className="font-display text-lg font-semibold tracking-wide text-[#F6F1E7]"
            >
              Paramètres
            </h2>
            <span className="rounded-full border border-[#D4BC82]/35 bg-[#2A423E] px-2 py-0.5 font-mono text-[10px] text-[#E3C178]">
              v{appVersion}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les paramètres"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#B8C6C0] transition-colors hover:bg-white/10 hover:text-[#F6F1E7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1">
          {/* Sidebar */}
          <nav
            aria-label="Sections des paramètres"
            className="flex w-[164px] shrink-0 flex-col gap-1 border-r border-white/10 bg-[var(--theme-ink-deep)]/65 p-2.5"
          >
            {SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={[
                    "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors",
                    active
                      ? "border-[var(--theme-border-strong)] bg-[var(--theme-button-bg)] text-[var(--theme-text-primary)]"
                      : "border-transparent text-[var(--theme-text-muted)] hover:bg-white/5 hover:text-[var(--theme-text-primary)]",
                  ].join(" ")}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--theme-gold)]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Content */}
          <div className="herbarium-scroll min-h-0 flex-1 overflow-y-auto p-5 text-xs">
            {section === "appearance" && (
              <div className="space-y-5">
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#182725]/55 p-4">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="settings-matte-opacity"
                      className="font-medium text-[#F6F1E7]"
                    >
                      Opacité du verre mat
                    </label>
                    <span className="font-mono text-[#E3C178]">
                      {opacityPct}%
                    </span>
                  </div>
                  <input
                    id="settings-matte-opacity"
                    type="range"
                    min={0.62}
                    max={0.98}
                    step={0.02}
                    value={matteOpacity}
                    onChange={(e) =>
                      onMatteOpacityChange(Number(e.target.value))
                    }
                    className="matte-opacity-slider w-full cursor-pointer"
                  />
                  <p className="text-[11px] text-[#A9BAB4]">
                    Ajuste la lisibilité de l'overlay au-dessus du jeu (persisté
                    automatiquement).
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-white/10 bg-[#182725]/55 p-4">
                  <div className="flex items-center gap-2 font-medium text-[#F6F1E7]">
                    <Keyboard className="h-3.5 w-3.5 text-[#88B390]" />
                    <span>Raccourcis clavier</span>
                  </div>
                  <ul className="space-y-1.5 font-mono text-[11px] text-[#CBD6D1]">
                    <li>Alt + P · Afficher / Masquer l'overlay</li>
                    <li>Ctrl + K · Focus sur la barre de recherche</li>
                    <li>Ctrl + I · Basculer le mode Oracle IA</li>
                    <li>Esc · Fermer / Réduire en dock</li>
                  </ul>
                </div>
              </div>
            )}

            {section === "pet" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-[#D4BC82]/30 bg-[#182725]/60 p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#0F1B1C]/80">
                      <PetSprite
                        state={
                          petSettings.behavior === "auto"
                            ? "idle"
                            : petSettings.behavior
                        }
                        expression={
                          petSettings.behavior === "sleep" ? "sleep" : "normal"
                        }
                        facing={1}
                      />
                    </div>
                    <div>
                      <h3 className="font-medium text-[#F6F1E7]">
                        Afficher le compagnon bureau
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#A9BAB4]">
                        Fenêtre transparente au-dessus du jeu sans jamais voler
                        le focus.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={petSettings.enabled}
                    aria-label="Afficher le compagnon bureau"
                    onClick={() =>
                      handleUpdatePetSettings({ enabled: !petSettings.enabled })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                      petSettings.enabled
                        ? "border-[#88B390] bg-[#3B644F]"
                        : "border-white/15 bg-white/10"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-[#F6F1E7] shadow transition-transform ${
                        petSettings.enabled ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-3 rounded-xl border border-[#D4BC82]/25 bg-[#182725]/60 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="font-medium text-[#F6F1E7]">
                        Soin & progression
                      </h4>
                      <p className="mt-0.5 text-[11px] text-[#A9BAB4]">
                        Valide tes tâches pour nourrir ton compagnon ou stocker
                        des glands dorés.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#E3C178]/50 bg-[#2C2414]/80 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#F6D782]">
                      Niv. {petCare.level} · {petCare.xp % PET_XP_PER_LEVEL}/
                      {PET_XP_PER_LEVEL} XP
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5 rounded-lg border border-white/10 bg-black/20 p-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#D4DFDA]">Satiété</span>
                        <span className="font-mono text-[#E3C178]">
                          {petCare.hunger}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            petCare.hunger < 25
                              ? "bg-[#E99667]"
                              : "bg-[#88B390]"
                          }`}
                          style={{ width: `${petCare.hunger}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/20 p-2.5">
                      <div>
                        <span className="block text-[11px] text-[#D4DFDA]">
                          Glands en stock
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#F2C655]">
                          {petCare.treats}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={petCare.treats <= 0 || feedingPet}
                        onClick={() => void handleFeedPetManual()}
                        className="cursor-pointer rounded-lg border border-[#E3C178]/55 bg-[#2F4D44] px-3 py-1.5 text-xs font-medium text-[#FFF6E5] transition-colors hover:bg-[#3A5F54] disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-white/35"
                      >
                        Donner un gland
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-3">
                    <div>
                      <span className="font-medium text-[#F6F1E7]">
                        Nourrir automatiquement en validant une tâche
                      </span>
                      <p className="mt-0.5 text-[11px] text-[#A9BAB4]">
                        Sinon, chaque tâche validée ajoute +1 gland dans ton
                        stock.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={petCare.autoFeedOnTask}
                      aria-label="Nourrir automatiquement en validant une tâche"
                      onClick={handleToggleAutoFeed}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                        petCare.autoFeedOnTask
                          ? "border-[#88B390] bg-[#3B644F]"
                          : "border-white/15 bg-white/10"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-[#F6F1E7] shadow transition-transform ${
                          petCare.autoFeedOnTask
                            ? "translate-x-5"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="space-y-4 rounded-xl border border-white/10 bg-[#182725]/55 p-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="settings-pet-scale"
                        className="font-medium text-[#F6F1E7]"
                      >
                        Taille
                      </label>
                      <span className="font-mono text-[#E3C178]">
                        {Math.round(petSettings.scale * 100)}%
                      </span>
                    </div>
                    <input
                      id="settings-pet-scale"
                      type="range"
                      min={0.65}
                      max={1.35}
                      step={0.05}
                      value={petSettings.scale}
                      onChange={(e) =>
                        handleUpdatePetSettings({
                          scale: Number(e.target.value),
                        })
                      }
                      className="matte-opacity-slider w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2 border-t border-white/10 pt-3">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="settings-pet-speed"
                        className="font-medium text-[#F6F1E7]"
                      >
                        Vitesse de déplacement
                      </label>
                      <span className="font-mono text-[#E3C178]">
                        {petSettings.speed.toFixed(1)}x
                      </span>
                    </div>
                    <input
                      id="settings-pet-speed"
                      type="range"
                      min={0.5}
                      max={1.8}
                      step={0.1}
                      value={petSettings.speed}
                      onChange={(e) =>
                        handleUpdatePetSettings({
                          speed: Number(e.target.value),
                        })
                      }
                      className="matte-opacity-slider w-full cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-white/10 bg-[#182725]/55 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="font-medium text-[#F6F1E7]">
                        Mode clic-à-travers
                      </span>
                      <p className="mt-0.5 text-[11px] text-[#A9BAB4]">
                        Laisse passer les clics vers le jeu (désactivable ici à
                        tout moment).
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={petSettings.clickThrough}
                      aria-label="Mode clic-à-travers"
                      onClick={() =>
                        handleUpdatePetSettings({
                          clickThrough: !petSettings.clickThrough,
                        })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                        petSettings.clickThrough
                          ? "border-[#E3C178] bg-[#6E592C]"
                          : "border-white/15 bg-white/10"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-[#F6F1E7] shadow transition-transform ${
                          petSettings.clickThrough
                            ? "translate-x-5"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="space-y-2 border-t border-white/10 pt-3">
                    <span className="block font-medium text-[#F6F1E7]">
                      Comportement forcé
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: "auto", label: "Libre" },
                          { id: "sit", label: "Assise" },
                          { id: "sleep", label: "Endormie" },
                        ] as ReadonlyArray<{ id: PetBehavior; label: string }>
                      ).map((opt) => {
                        const active = petSettings.behavior === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              handleUpdatePetSettings({ behavior: opt.id })
                            }
                            className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-center text-xs font-medium transition-colors ${
                              active
                                ? "border-[#E3C178]/75 bg-[#2F4D44] text-[#FFF6E5]"
                                : "border-white/10 bg-white/5 text-[#B8C6C0] hover:bg-white/10 hover:text-[#F6F1E7]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === "ai" && (
              <AiSettingsPanel
                settings={aiSettings}
                onChange={setAiSettings}
                onClose={() => setSection("updates")}
              />
            )}

            {section === "data" && (
              <div className="space-y-4">
                <div className="space-y-3 rounded-xl border border-white/10 bg-[#182725]/55 p-4">
                  <div>
                    <h3 className="font-medium text-[#F6F1E7]">
                      Synchronisation des wikis Petit Planet
                    </h3>
                    <p className="mt-1 text-[11px] text-[#A9BAB4]">
                      Met à jour localement la base SQLite (poissons, insectes,
                      rivagiers, voisins, cultures, recettes et îlots).
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void handleSyncWikis()}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#88B390]/60 bg-[#2F4D40] px-3.5 py-2 text-xs font-medium text-[#F6F1E7] transition-colors hover:bg-[#3A5F4F] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {syncing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {syncing ? "Synchronisation..." : "Synchroniser les wikis"}
                    </span>
                  </button>

                  {syncing && syncProgress && (
                    <div className="space-y-1 text-[11px] text-[#CBD6D1]">
                      <div className="flex justify-between font-mono">
                        <span>{syncProgress.source}</span>
                        <span>
                          {syncProgress.processed} / {syncProgress.total}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-[#88B390] transition-all"
                          style={{
                            width: `${
                              syncProgress.total > 0
                                ? Math.min(
                                    100,
                                    Math.round(
                                      (syncProgress.processed /
                                        syncProgress.total) *
                                        100,
                                    ),
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {syncReport && (
                    <p className="rounded-lg border border-[#88B390]/40 bg-[#253D34] px-3 py-2 text-[11px] text-[#D8EBDF]">
                      Sync terminée : {syncReport.totalUpserted} entrées mises à
                      jour.
                    </p>
                  )}

                  {syncError && (
                    <p className="rounded-lg border border-[#E28F88]/45 bg-[#3D2527] px-3 py-2 text-[11px] text-[#F4CFCB]">
                      {syncError}
                    </p>
                  )}
                </div>
              </div>
            )}

            {section === "updates" && (
              <div className="space-y-4">
                <div className="space-y-3 rounded-xl border border-[#D4BC82]/35 bg-[#182725]/60 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-medium text-[#F6F1E7]">
                        Mise à jour automatique
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#A9BAB4]">
                        Version installée :{" "}
                        <span className="font-mono text-[#E3C178]">
                          v{appVersion}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCheckUpdate()}
                      disabled={
                        updateState.status === "checking" ||
                        updateState.status === "downloading"
                      }
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#D4BC82]/65 bg-gradient-to-b from-[#C9AA67] to-[#9E8146] px-3.5 py-2 text-xs font-semibold text-[#221D12] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {updateState.status === "checking" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      <span>Vérifier & mettre à jour</span>
                    </button>
                  </div>

                  {updateState.status === "up-to-date" && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#88B390]/45 bg-[#243B32] px-3 py-2 text-[11px] text-[#D8EBDF]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#88B390]" />
                      <span>
                        Tu es à jour (v{appVersion}) · vérifié à{" "}
                        {updateState.checkedAt}.
                      </span>
                    </div>
                  )}

                  {updateState.status === "available" && (
                    <div className="space-y-2.5 rounded-lg border border-[#E3C178]/50 bg-[#2E291D]/80 p-3">
                      <p className="font-medium text-[#F5E3B3]">
                        Nouvelle version disponible : v{updateState.version}
                      </p>
                      <p className="whitespace-pre-line text-[11px] text-[#E6DFCE]">
                        {updateState.body}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleInstallUpdate()}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#EED9A4] bg-[#C9AA67] px-3 py-1.5 text-xs font-semibold text-[#221D12] hover:brightness-110"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Télécharger et installer</span>
                      </button>
                    </div>
                  )}

                  {updateState.status === "downloading" && (
                    <div className="space-y-1.5 rounded-lg border border-[#D4BC82]/40 bg-[#22332F] p-3">
                      <div className="flex justify-between font-mono text-[11px] text-[#E3C178]">
                        <span>Téléchargement v{updateState.version}...</span>
                        <span>{updateState.pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#88B390] to-[#E3C178] transition-all"
                          style={{ width: `${updateState.pct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {updateState.status === "installed" && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-[#88B390]/55 bg-[#243B32] p-3 text-[11px] text-[#D8EBDF]">
                      <span>
                        v{updateState.version} installée. Redémarre pour
                        appliquer.
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRelaunch()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#88B390] bg-[#365949] px-2.5 py-1 font-medium text-[#F6F1E7] hover:bg-[#416B58]"
                      >
                        <RotateCw className="h-3 w-3" />
                        <span>Redémarrer</span>
                      </button>
                    </div>
                  )}

                  {updateState.status === "error" && (
                    <p className="rounded-lg border border-[#E28F88]/45 bg-[#3D2527] px-3 py-2 text-[11px] text-[#F4CFCB]">
                      {updateState.message}
                    </p>
                  )}

                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px] text-[#A9BAB4]">
                    <span>Source : GitHub Releases (Eralock)</span>
                    <button
                      type="button"
                      onClick={() => void handleOpenReleases()}
                      className="inline-flex cursor-pointer items-center gap-1 text-[#E3C178] hover:underline"
                    >
                      <span>Voir les releases</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <p className="rounded-xl border border-white/8 bg-[#182725]/45 px-3.5 py-2.5 text-[10.5px] leading-relaxed text-[#A9BAB4]">
                  Outil compagnon fan-made non officiel, gratuit et sans but
                  lucratif. Non affilié à HoYoverse / Cognosphere.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const modalRoot =
    typeof document !== "undefined"
      ? document.getElementById("overlay-modal-root")
      : null;

  return modalRoot ? createPortal(modal, modalRoot) : modal;
}
