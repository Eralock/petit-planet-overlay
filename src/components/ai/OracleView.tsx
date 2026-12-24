import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  ExternalLink,
  Loader2,
  Send,
  Settings2,
  Trash2,
} from "lucide-react";
import type { Entry } from "../../db/types";
import {
  askOracle,
  DEFAULT_AI_SETTINGS,
  loadAiSettings,
  type AiSettings,
  type AiSource,
  type OracleAnswer,
} from "../../services/ai";
import { StellarStarIcon } from "../bookmarks/BookmarkIcons";
import { AiSettingsPanel } from "./AiSettingsPanel";
import { ExtractedEntryCard } from "./ExtractedEntryCard";

interface OracleViewProps {
  oracleMode: boolean;
  pendingQuestion: string | null;
  submitNonce: number;
  onEnableOracle: () => void;
  onOpenLocalEntry?: (entry: Entry) => void;
  onOpenMapZone?: (zoneOrMapName: string) => void;
}

const SUGGESTIONS = [
  "Quels poissons apparaissent le matin ou par temps de pluie ?",
  "Où trouver les insectes rares en été ?",
  "Quels cadeaux préfèrent les voisins de la planète ?",
];

export function OracleView({
  oracleMode,
  pendingQuestion,
  submitNonce,
  onEnableOracle,
  onOpenLocalEntry,
  onOpenMapZone,
}: OracleViewProps) {
  const [settings, setSettings] = useState<AiSettings>(DEFAULT_AI_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [history, setHistory] = useState<OracleAnswer[]>([]);
  const [promptInput, setPromptInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeQuestion, setActiveQuestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lastHandledNonceRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<AiSettings>(settings);
  settingsRef.current = settings;

  useEffect(() => {
    let cancelled = false;
    void loadAiSettings().then((loaded) => {
      if (!cancelled) {
        setSettings(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const runQuery = useCallback(async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;

    setLoading(true);
    setActiveQuestion(trimmed);
    setError(null);
    try {
      const answer = await askOracle(trimmed, settingsRef.current);
      setHistory((prev) => [...prev, answer]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setActiveQuestion(null);
    }
  }, []);

  // Déclenchement automatique quand le joueur valide une question depuis le FloatingDock
  useEffect(() => {
    if (submitNonce > lastHandledNonceRef.current && pendingQuestion?.trim()) {
      lastHandledNonceRef.current = submitNonce;
      void runQuery(pendingQuestion);
    }
  }, [pendingQuestion, submitNonce, runQuery]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [history.length, loading]);

  const handleLocalSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = promptInput.trim();
    if (!q || loading) return;
    setPromptInput("");
    void runQuery(q);
  };

  const handleSourceClick = (source: AiSource, ragEntries: Entry[]) => {
    if (source.kind === "local" && source.entryId && onOpenLocalEntry) {
      const found = ragEntries.find((e) => e.id === source.entryId);
      if (found) {
        onOpenLocalEntry(found);
      }
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Barre d'état Oracle + bouton Paramètres IA */}
      <div
        className={[
          "flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border px-3.5 py-2.5 transition-colors",
          oracleMode
            ? "border-stellar/60 bg-[#25241B]/75"
            : "border-border-subtle bg-surface-card",
        ].join(" ")}
      >
        <div className="flex items-center gap-2">
          <StellarStarIcon className="h-4 w-4 text-stellar" />
          <span className="font-display text-base font-semibold text-parchment">
            Oracle Stellaire
          </span>
          <span className="rounded-full border border-stellar/40 bg-stellar/10 px-2 py-0.5 font-mono text-[10px] text-stellar">
            {settings.provider} · {settings.model}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!oracleMode && (
            <button
              type="button"
              onClick={onEnableOracle}
              className="cursor-pointer rounded-md border border-stellar/55 bg-stellar/15 px-2.5 py-1 text-[11px] font-medium text-stellar transition-colors hover:bg-stellar/25"
            >
              Activer dock IA
            </button>
          )}

          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              title="Effacer l'historique de session"
              className="flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-surface-card px-2 py-1 text-[11px] text-parchment-muted transition-colors hover:border-plum/50 hover:text-plum"
            >
              <Trash2 className="h-3 w-3" />
              <span>Vider</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-expanded={settingsOpen}
            className={[
              "flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
              settingsOpen
                ? "border-stellar/75 bg-stellar/20 text-stellar"
                : "border-border-subtle bg-surface-card text-parchment-soft hover:border-stellar/50 hover:text-parchment",
            ].join(" ")}
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Paramètres IA</span>
          </button>
        </div>
      </div>

      {/* Mini panneau Paramètres IA */}
      {settingsOpen && (
        <AiSettingsPanel
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Historique de session */}
      <div className="herbarium-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {history.length === 0 && !loading && (
          <div className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-4 text-xs">
            <p className="text-parchment-soft">
              Interroge l'Oracle depuis le dock (bouton étoile IA) ou ci-dessous.
              Les 8 fiches SQLite les plus pertinentes sont injectées en contexte local.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void runQuery(s)}
                  className="cursor-pointer rounded-full border border-stellar/35 bg-stellar/10 px-2.5 py-1 text-[11px] text-parchment-soft transition-colors hover:border-stellar/70 hover:text-parchment"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {history.map((item) => (
          <article
            key={item.id}
            className="rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-3.5 text-xs"
          >
            {/* Question */}
            <div className="mb-2 flex items-start justify-between gap-2 border-b border-border-subtle/70 pb-2">
              <p className="font-semibold text-parchment">{item.question}</p>
              <span className="shrink-0 font-mono text-[10px] text-parchment-muted">
                RAG {item.ragEntries.length}
              </span>
            </div>

            {/* Notice fallback local SQLite */}
            {item.isLocalFallback && item.fallbackNotice && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-stellar/45 bg-stellar/10 px-2.5 py-1.5 text-[11px] text-stellar">
                <span>{item.fallbackNotice}</span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="shrink-0 cursor-pointer rounded border border-stellar/55 bg-stellar/15 px-2 py-0.5 text-[10px] font-semibold hover:bg-stellar/25"
                >
                  Paramètres IA
                </button>
              </div>
            )}

            {/* Réponse */}
            <div className="whitespace-pre-wrap leading-relaxed text-parchment-soft select-text">
              {item.answerText}
            </div>

            {/* Sources citées */}
            {item.sources.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border-subtle/60 pt-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-parchment-muted">
                  Sources :
                </span>
                {item.sources.map((src, idx) =>
                  src.kind === "local" ? (
                    <button
                      key={`local-${src.entryId ?? idx}`}
                      type="button"
                      onClick={() => handleSourceClick(src, item.ragEntries)}
                      className="flex cursor-pointer items-center gap-1 rounded-full border border-bamboo/40 bg-celadon/25 px-2 py-0.5 text-[11px] text-parchment-soft transition-colors hover:border-bamboo/75 hover:text-parchment"
                    >
                      <BookOpen className="h-3 w-3 text-bamboo" />
                      <span>{src.title}</span>
                    </button>
                  ) : (
                    <a
                      key={`web-${src.url}-${idx}`}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 rounded-full border border-stellar/40 bg-stellar/10 px-2 py-0.5 text-[11px] text-stellar hover:bg-stellar/20"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span className="max-w-[200px] truncate">{src.title}</span>
                    </a>
                  ),
                )}
              </div>
            )}

            {/* Fiche structurée éditable */}
            {item.extractedEntry && (
              <ExtractedEntryCard
                initialEntry={item.extractedEntry}
                onOpenMapZone={onOpenMapZone}
              />
            )}
          </article>
        ))}

        {loading && (
          <div className="flex items-center gap-2.5 rounded-[var(--radius-card)] border border-stellar/45 bg-[#25241B]/70 px-3.5 py-3 text-xs text-stellar">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>
              Consultation de l'Oracle ({settings.model})
              {activeQuestion ? ` — « ${activeQuestion} »` : "..."}
            </span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-[var(--radius-card)] border border-plum/55 bg-plum/12 px-3.5 py-2.5 text-xs text-plum">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">
              <p className="font-semibold">Erreur Oracle IA</p>
              <p className="mt-0.5 text-parchment-soft">{error}</p>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Champ d'envoi direct dans la vue Oracle */}
      <form
        onSubmit={handleLocalSubmit}
        className="flex shrink-0 items-center gap-2 rounded-lg border border-stellar/45 bg-ink-deep/75 px-3 py-2 focus-within:border-stellar/80"
      >
        <input
          type="text"
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          placeholder="Poser une question à l'Oracle Stellaire..."
          disabled={loading}
          className="min-w-0 flex-1 bg-transparent text-xs text-parchment placeholder:text-parchment-muted/75 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !promptInput.trim()}
          className="flex cursor-pointer items-center gap-1 rounded-md border border-stellar/70 bg-stellar/20 px-2.5 py-1 text-xs font-semibold text-stellar transition-colors hover:bg-stellar/30 disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Envoyer</span>
        </button>
      </form>
    </div>
  );
}
