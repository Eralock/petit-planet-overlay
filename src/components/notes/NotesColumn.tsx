import { useEffect, useMemo, useRef, useState } from "react";
import { Pin, Plus, Trash2 } from "lucide-react";
import { dbClient } from "../../db/client";
import type { Note } from "../../db/types";

interface NotesColumnProps {
  searchQuery: string;
  focusedNoteId?: string | null;
  onClearFocusedNote?: () => void;
}

function sortNotes(items: Note[]): Note[] {
  return [...items].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function NotesColumn({
  searchQuery,
  focusedNoteId,
  onClearFocusedNote,
}: NotesColumnProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [contentDraft, setContentDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notesRef = useRef<Note[]>(notes);
  notesRef.current = notes;

  useEffect(() => {
    let cancelled = false;
    dbClient
      .listNotes()
      .then((list) => {
        if (cancelled) return;
        const sorted = sortNotes(list);
        setNotes(sorted);
        if (sorted.length > 0) {
          setSelectedId(sorted[0].id);
          setTitleDraft(sorted[0].title);
          setContentDraft(sorted[0].content);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q),
    );
  }, [notes, searchQuery]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? null,
    [notes, selectedId],
  );

  const selectNote = (note: Note) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setSelectedId(note.id);
    setTitleDraft(note.title);
    setContentDraft(note.content);
  };

  useEffect(() => {
    if (!focusedNoteId) return;
    const target = notes.find((n) => n.id === focusedNoteId);
    if (target) {
      selectNote(target);
      onClearFocusedNote?.();
    }
  }, [focusedNoteId, notes, onClearFocusedNote]);

  const scheduleSave = (
    noteId: string,
    nextTitle: string,
    nextContent: string,
  ) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    const prevNotes = notesRef.current;
    const target = prevNotes.find((n) => n.id === noteId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    const optimistic: Note = {
      ...target,
      title: nextTitle,
      content: nextContent,
      updatedAt: nowIso,
    };

    setNotes((curr) =>
      sortNotes(curr.map((n) => (n.id === noteId ? optimistic : n))),
    );

    saveTimerRef.current = setTimeout(async () => {
      setSaving(true);
      setError(null);
      try {
        const saved = await dbClient.upsertNote({
          id: noteId,
          title: nextTitle.trim() || "Sans titre",
          content: nextContent,
          isPinned: target.isPinned,
          updatedAt: nowIso,
        });
        setNotes((curr) =>
          sortNotes(curr.map((n) => (n.id === noteId ? saved : n))),
        );
      } catch (err) {
        setNotes(prevNotes);
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setSaving(false);
      }
    }, 400);
  };

  const handleCreateNote = async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const optimistic: Note = {
      id,
      title: "Nouvelle note",
      content: "",
      isPinned: false,
      updatedAt: nowIso,
    };
    const prevNotes = notes;
    setNotes((curr) => sortNotes([optimistic, ...curr]));
    setSelectedId(id);
    setTitleDraft(optimistic.title);
    setContentDraft("");
    setError(null);

    try {
      const saved = await dbClient.upsertNote(optimistic);
      setNotes((curr) =>
        sortNotes(curr.map((n) => (n.id === id ? saved : n))),
      );
    } catch (err) {
      setNotes(prevNotes);
      setSelectedId(prevNotes[0]?.id ?? null);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleTogglePin = async (note: Note) => {
    const prevNotes = notes;
    const optimistic: Note = { ...note, isPinned: !note.isPinned };
    setNotes((curr) =>
      sortNotes(curr.map((n) => (n.id === note.id ? optimistic : n))),
    );
    setError(null);

    try {
      const saved = await dbClient.upsertNote({
        id: note.id,
        title: note.title,
        content: note.content,
        isPinned: !note.isPinned,
        updatedAt: note.updatedAt,
      });
      setNotes((curr) =>
        sortNotes(curr.map((n) => (n.id === note.id ? saved : n))),
      );
    } catch (err) {
      setNotes(prevNotes);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const prevNotes = notes;
    const remaining = prevNotes.filter((n) => n.id !== noteId);
    setNotes(remaining);
    if (selectedId === noteId) {
      const next = remaining[0] ?? null;
      setSelectedId(next?.id ?? null);
      setTitleDraft(next?.title ?? "");
      setContentDraft(next?.content ?? "");
    }
    setError(null);

    try {
      await dbClient.deleteNote(noteId);
    } catch (err) {
      setNotes(prevNotes);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <section className="flex min-h-0 min-w-0 flex-col rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-parchment-soft">
          Notes ({filteredNotes.length})
        </span>
        <div className="flex items-center gap-2">
          {saving && (
            <span className="text-[11px] text-bamboo">Sauvegarde…</span>
          )}
          <button
            type="button"
            onClick={() => void handleCreateNote()}
            className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-elevated px-2 py-1 text-xs font-medium text-parchment transition hover:border-bamboo/50 hover:text-bamboo"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouvelle
          </button>
        </div>
      </div>

      {error && (
        <p className="mb-2 rounded border border-red-500/40 bg-red-500/10 px-2 py-1 text-[11px] text-red-300">
          {error}
        </p>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[150px_1fr] gap-2.5">
        <div className="flex min-h-0 flex-col gap-1 overflow-y-auto pr-1">
          {loading ? (
            <p className="text-xs text-parchment-soft">Chargement…</p>
          ) : filteredNotes.length === 0 ? (
            <p className="text-xs text-parchment-soft">Aucune note.</p>
          ) : (
            filteredNotes.map((note) => {
              const active = note.id === selectedId;
              return (
                <div
                  key={note.id}
                  onClick={() => selectNote(note)}
                  className={`group flex cursor-pointer items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-xs transition ${
                    active
                      ? "border-bamboo/60 bg-surface-elevated text-parchment"
                      : "border-transparent bg-surface-elevated/40 text-parchment-soft hover:border-border-subtle hover:text-parchment"
                  }`}
                >
                  <span className="truncate font-medium">
                    {note.title || "Sans titre"}
                  </span>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      title={note.isPinned ? "Désépingler" : "Épingler"}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleTogglePin(note);
                      }}
                      className={`rounded p-0.5 transition ${
                        note.isPinned
                          ? "text-bamboo"
                          : "text-parchment-soft/50 opacity-0 group-hover:opacity-100 hover:text-parchment"
                      }`}
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Supprimer"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteNote(note.id);
                      }}
                      className="rounded p-0.5 text-parchment-soft/50 opacity-0 transition group-hover:opacity-100 hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex min-h-0 flex-col gap-2">
          {selectedNote ? (
            <>
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitleDraft(val);
                  scheduleSave(selectedNote.id, val, contentDraft);
                }}
                placeholder="Titre de la note…"
                className="rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-xs font-semibold text-parchment placeholder:text-parchment-soft/50 focus:border-bamboo/60 focus:outline-none"
              />
              <textarea
                value={contentDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setContentDraft(val);
                  scheduleSave(selectedNote.id, titleDraft, val);
                }}
                placeholder="Écrire ici… (sauvegarde auto)"
                className="min-h-0 flex-1 resize-none rounded-md border border-border-subtle bg-surface-elevated p-2.5 text-xs leading-relaxed text-parchment placeholder:text-parchment-soft/50 focus:border-bamboo/60 focus:outline-none"
              />
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-border-subtle text-xs text-parchment-soft">
              Sélectionne ou crée une note.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
