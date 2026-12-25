import { NotesQuillIcon } from "../bookmarks/BookmarkIcons";
import { NotesColumn } from "./NotesColumn";
import { TasksColumn } from "./TasksColumn";

interface NotesViewProps {
  searchQuery: string;
  focusedNoteId?: string | null;
  onClearFocusedNote?: () => void;
}

export function NotesView({
  searchQuery,
  focusedNoteId,
  onClearFocusedNote,
}: NotesViewProps) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <header className="flex shrink-0 items-center justify-between rounded-[var(--radius-card)] border border-border-subtle bg-surface-card px-4 py-2.5">
        <div className="flex items-center gap-2.5 text-bamboo">
          <NotesQuillIcon className="h-5 w-5" />
          <h2 className="font-display text-base font-semibold text-parchment">
            Carnet de Bord & Checklist
          </h2>
        </div>
        {searchQuery.trim() && (
          <span className="text-xs text-parchment-soft">
            Filtre : « {searchQuery.trim()} »
          </span>
        )}
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3">
        <NotesColumn
          searchQuery={searchQuery}
          focusedNoteId={focusedNoteId}
          onClearFocusedNote={onClearFocusedNote}
        />
        <TasksColumn />
      </div>
    </div>
  );
}
