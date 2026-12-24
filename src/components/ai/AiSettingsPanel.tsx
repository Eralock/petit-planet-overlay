import { useState, type FormEvent } from "react";
import {
  Check,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  RefreshCw,
  Save,
  Server,
  Sparkles,
} from "lucide-react";
import {
  listAiModels,
  MODEL_PRESETS,
  saveAiSettings,
  type AiProvider,
  type AiSettings,
} from "../../services/ai";

interface AiSettingsPanelProps {
  settings: AiSettings;
  onChange: (next: AiSettings) => void;
  onClose: () => void;
}

const PROVIDERS: Array<{
  id: AiProvider;
  label: string;
  hint: string;
  keyPlaceholder: string;
}> = [
  {
    id: "gemini",
    label: "Gemini",
    hint: "Google AI Studio",
    keyPlaceholder: "AIza...",
  },
  {
    id: "groq",
    label: "Groq",
    hint: "Inférence rapide",
    keyPlaceholder: "gsk_...",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    hint: "Multi-modèles (:free)",
    keyPlaceholder: "sk-or-...",
  },
  {
    id: "openai",
    label: "OpenAI",
    hint: "Chat Completions",
    keyPlaceholder: "sk-...",
  },
];

export function AiSettingsPanel({
  settings,
  onChange,
  onClose,
}: AiSettingsPanelProps) {
  const [draft, setDraft] = useState<AiSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [remoteModels, setRemoteModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const handleSelectProvider = (provider: AiProvider) => {
    const presets = MODEL_PRESETS[provider];
    const nextModel = presets.includes(draft.model) ? draft.model : presets[0];
    setRemoteModels([]);
    setModelsError(null);
    setDraft((prev) => ({
      ...prev,
      provider,
      model: nextModel,
    }));
  };

  const handleLoadModels = async () => {
    setLoadingModels(true);
    setModelsError(null);
    try {
      const models = await listAiModels(draft.provider, draft.apiKey);
      setRemoteModels(models);
      if (models.length > 0 && !models.includes(draft.model)) {
        setDraft((prev) => ({ ...prev, model: models[0] }));
      }
    } catch (err) {
      setModelsError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedFeedback(false);
    try {
      const saved = await saveAiSettings(draft);
      onChange(saved);
      setSavedFeedback(true);
      window.setTimeout(() => setSavedFeedback(false), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const presets = MODEL_PRESETS[draft.provider];
  const activeProviderMeta =
    PROVIDERS.find((p) => p.id === draft.provider) ?? PROVIDERS[0];

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[var(--radius-card)] border border-stellar/45 bg-ink-deep/80 p-3.5 text-xs shadow-md"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-stellar">
          <Server className="h-3.5 w-3.5" />
          <span className="font-semibold tracking-wide">Paramètres Oracle IA</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer text-[11px] text-parchment-muted hover:text-parchment"
        >
          Fermer
        </button>
      </div>

      {/* Choix du fournisseur */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {PROVIDERS.map((p) => {
          const active = draft.provider === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectProvider(p.id)}
              className={[
                "flex cursor-pointer flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors",
                active
                  ? "border-stellar/75 bg-stellar/15 text-parchment"
                  : "border-border-subtle bg-surface-card text-parchment-soft hover:border-stellar/40",
              ].join(" ")}
            >
              <span className="font-semibold">{p.label}</span>
              <span className="mt-0.5 text-[10px] text-parchment-muted">
                {p.hint}
              </span>
            </button>
          );
        })}
      </div>

      {/* Modèle + Clé API */}
      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-parchment-soft">Modèle</span>
            <button
              type="button"
              onClick={handleLoadModels}
              disabled={loadingModels}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-stellar/40 bg-stellar/10 px-1.5 py-0.5 text-[10px] font-medium text-stellar transition-colors hover:bg-stellar/20 disabled:opacity-50"
            >
              {loadingModels ? (
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
              ) : (
                <RefreshCw className="h-2.5 w-2.5" />
              )}
              <span>Charger modèles</span>
            </button>
          </div>

          {remoteModels.length > 0 ? (
            <select
              value={draft.model}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, model: e.target.value }))
              }
              aria-label="Sélectionner un modèle"
              className="rounded-md border border-stellar/50 bg-surface-card px-2 py-1.5 font-mono text-xs text-parchment focus:border-stellar/70 focus:outline-none"
            >
              {remoteModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={draft.model}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, model: e.target.value }))
              }
              placeholder={presets[0]}
              className="rounded-md border border-border-subtle bg-surface-card px-2.5 py-1.5 text-xs text-parchment focus:border-stellar/70 focus:outline-none"
            />
          )}

          {modelsError && (
            <span className="text-[10px] text-plum">{modelsError}</span>
          )}

          <div className="mt-0.5 flex flex-wrap gap-1">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, model: preset }))}
                className={[
                  "cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors",
                  draft.model === preset
                    ? "border-stellar/65 bg-stellar/20 text-stellar"
                    : "border-border-subtle bg-ink-deep/60 text-parchment-muted hover:text-parchment",
                ].join(" ")}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Clé API */}
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-parchment-soft">
            Clé API (stockée localement dans SQLite)
          </span>
          <div className="flex items-center gap-1 rounded-md border border-border-subtle bg-surface-card px-2 py-1 focus-within:border-stellar/70">
            <input
              type={showKey ? "text" : "password"}
              value={draft.apiKey}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, apiKey: e.target.value }))
              }
              placeholder={activeProviderMeta.keyPlaceholder}
              className="min-w-0 flex-1 bg-transparent py-0.5 font-mono text-xs text-parchment focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? "Masquer la clé" : "Afficher la clé"}
              className="cursor-pointer p-0.5 text-parchment-muted hover:text-parchment"
            >
              {showKey ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </label>
      </div>

      {/* Grounding Gemini (désactivé par défaut pour préserver le Free Tier) */}
      {draft.provider === "gemini" && (
        <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-card px-3 py-2">
          <span className="flex items-center gap-2 text-parchment-soft">
            <Globe className="h-3.5 w-3.5 shrink-0 text-stellar" />
            <span>
              Google Search grounding{" "}
              <span className="text-[10px] text-parchment-muted">
                (désactivé par défaut pour préserver le quota Free Tier)
              </span>
            </span>
          </span>
          <input
            type="checkbox"
            checked={draft.useGoogleSearch}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                useGoogleSearch: e.target.checked,
              }))
            }
            className="h-3.5 w-3.5 accent-stellar"
          />
        </label>
      )}

      {error && (
        <p className="mt-2 rounded border border-plum/50 bg-plum/10 px-2.5 py-1.5 text-[11px] text-plum">
          {error}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-[10px] text-parchment-muted">
          <Sparkles className="h-3 w-3 text-stellar/80" />
          Sans clé ou sur HTTP 429, fallback SQLite FTS5 automatique
        </span>
        <button
          type="submit"
          disabled={saving}
          className="flex cursor-pointer items-center gap-1.5 rounded-md border border-stellar/70 bg-stellar/20 px-3 py-1.5 text-xs font-semibold text-stellar transition-colors hover:bg-stellar/30 disabled:opacity-50"
        >
          {savedFeedback ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Enregistré</span>
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Enregistrement..." : "Sauvegarder"}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
