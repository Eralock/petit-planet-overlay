import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarSync,
  Check,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { dbClient } from "../../db/client";
import type { Task } from "../../db/types";
import { rewardPetForTask } from "../../services/pet";

const CATEGORIES = [
  "Quotidien",
  "Ferme",
  "Voisins",
  "Général",
] as const;

type CategoryFilter = "Toutes" | (typeof CATEGORIES)[number];

function todayLocalYYYYMMDD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function compareByPriority(a: Task, b: Task): number {
  return a.sortOrder - b.sortOrder || a.id.localeCompare(b.id);
}

export function TasksColumn() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categoryFilter, setCategoryFilter] =
    useState<CategoryFilter>("Toutes");
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] =
    useState<(typeof CATEGORIES)[number]>("Quotidien");
  const [newIsDaily, setNewIsDaily] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [petToast, setPetToast] = useState<{
    message: string;
    highlight?: boolean;
  } | null>(null);
  const petToastTimerRef = useRef<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dragBox, setDragBox] = useState<{
    width: number;
    left: number;
    top: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const floatingRef = useRef<HTMLDivElement | null>(null);
  const dragOverIdRef = useRef<string | null>(null);
  const dragBoxRef = useRef<{
    left: number;
    top: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const commitReorderRef = useRef<
    (sourceId: string, targetId: string) => Promise<void>
  >(async () => {});

  useEffect(() => {
    let cancelled = false;
    const today = todayLocalYYYYMMDD();

    dbClient
      .resetDailyTasksIfNeeded(today)
      .then(() => dbClient.listTasks())
      .then((list) => {
        if (cancelled) return;
        setTasks(list);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredTasks = useMemo(() => {
    if (categoryFilter === "Toutes") return tasks;
    return tasks.filter((t) => t.category === categoryFilter);
  }, [tasks, categoryFilter]);

  const activeTasks = useMemo(
    () => filteredTasks.filter((t) => !t.isDone).sort(compareByPriority),
    [filteredTasks],
  );

  const doneTasks = useMemo(
    () => filteredTasks.filter((t) => t.isDone).sort(compareByPriority),
    [filteredTasks],
  );

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;

    const id = crypto.randomUUID();
    const today = todayLocalYYYYMMDD();
    const minOrder = tasks.reduce(
      (min, t) => Math.min(min, t.sortOrder),
      0,
    );
    const optimistic: Task = {
      id,
      title,
      isDaily: newIsDaily,
      isDone: false,
      category: newCategory,
      lastResetDate: today,
      sortOrder: tasks.length === 0 ? 0 : minOrder - 1,
    };

    const prevTasks = tasks;
    setTasks((curr) => [optimistic, ...curr]);
    setNewTitle("");
    setError(null);

    try {
      const saved = await dbClient.upsertTask(optimistic);
      setTasks((curr) => curr.map((t) => (t.id === id ? saved : t)));
    } catch (err) {
      setTasks(prevTasks);
      setNewTitle(title);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const commitReorder = async (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;

    const fullActive = tasks.filter((t) => !t.isDone).sort(compareByPriority);
    const visibleActive =
      categoryFilter === "Toutes"
        ? fullActive
        : fullActive.filter((t) => t.category === categoryFilter);

    const fromIdx = visibleActive.findIndex((t) => t.id === sourceId);
    const toIdx = visibleActive.findIndex((t) => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const reorderedVisible = [...visibleActive];
    const [moved] = reorderedVisible.splice(fromIdx, 1);
    reorderedVisible.splice(toIdx, 0, moved);

    let nextActive: Task[];
    if (categoryFilter === "Toutes") {
      nextActive = reorderedVisible;
    } else {
      let cursor = 0;
      nextActive = fullActive.map((t) =>
        t.category === categoryFilter ? reorderedVisible[cursor++] : t,
      );
    }

    const orderById = new Map<string, number>();
    nextActive.forEach((t, idx) => orderById.set(t.id, idx));

    const prevTasks = tasks;
    setTasks((curr) =>
      curr.map((t) => {
        const nextOrder = orderById.get(t.id);
        return nextOrder !== undefined ? { ...t, sortOrder: nextOrder } : t;
      }),
    );
    setError(null);

    try {
      await dbClient.reorderTasks(nextActive.map((t) => t.id));
    } catch (err) {
      setTasks(prevTasks);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  commitReorderRef.current = commitReorder;

  useEffect(() => {
    if (!draggedId) return;

    const handlePointerMove = (ev: PointerEvent) => {
      const box = dragBoxRef.current;
      if (box && floatingRef.current) {
        const x = ev.clientX - box.offsetX;
        const y = ev.clientY - box.offsetY;
        floatingRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.02)`;
      }

      const container = listRef.current;
      if (!container) return;

      const containerRect = container.getBoundingClientRect();
      if (ev.clientY < containerRect.top + 24) {
        container.scrollTop -= 6;
      } else if (ev.clientY > containerRect.bottom - 24) {
        container.scrollTop += 6;
      }

      const rows = Array.from(
        container.querySelectorAll<HTMLElement>("[data-active-task-id]"),
      );
      if (rows.length === 0) return;

      let targetId = rows[rows.length - 1].dataset.activeTaskId ?? null;
      for (const row of rows) {
        const rect = row.getBoundingClientRect();
        if (ev.clientY <= rect.top + rect.height / 2) {
          targetId = row.dataset.activeTaskId ?? null;
          break;
        }
      }

      if (targetId && targetId !== dragOverIdRef.current) {
        dragOverIdRef.current = targetId;
        setDragOverId(targetId);
      }
    };

    const handlePointerUp = () => {
      const sourceId = draggedId;
      const targetId = dragOverIdRef.current;
      dragOverIdRef.current = null;
      dragBoxRef.current = null;
      setDraggedId(null);
      setDragOverId(null);
      setDragBox(null);
      if (sourceId && targetId && sourceId !== targetId) {
        void commitReorderRef.current(sourceId, targetId);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [draggedId]);

  const handleMoveStep = (taskId: string, delta: -1 | 1) => {
    const idx = activeTasks.findIndex((t) => t.id === taskId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= activeTasks.length) return;
    void commitReorder(taskId, activeTasks[targetIdx].id);
  };

  useEffect(() => {
    return () => {
      if (petToastTimerRef.current !== null) {
        window.clearTimeout(petToastTimerRef.current);
      }
    };
  }, []);

  const showPetToast = (message: string, highlight = false) => {
    setPetToast({ message, highlight });
    if (petToastTimerRef.current !== null) {
      window.clearTimeout(petToastTimerRef.current);
    }
    petToastTimerRef.current = window.setTimeout(() => {
      setPetToast(null);
      petToastTimerRef.current = null;
    }, 2500);
  };

  const handleToggleDone = async (task: Task) => {
    const prevTasks = tasks;
    const markingDone = !task.isDone;
    setTasks((curr) =>
      curr.map((t) => (t.id === task.id ? { ...t, isDone: !t.isDone } : t)),
    );
    setError(null);

    try {
      await dbClient.toggleTaskDone(task.id);
      if (markingDone) {
        const reward = await rewardPetForTask(task.id, task.title).catch(
          () => null,
        );
        if (reward?.rewarded) {
          if (reward.fed) {
            const lvlSuffix = reward.leveledUp ? ` · Niveau ${reward.level} !` : "";
            showPetToast(
              `Compagnon nourri ! (+25 satiété)${lvlSuffix}`,
              reward.leveledUp,
            );
          } else if (reward.treatsAdded > 0) {
            showPetToast(`+${reward.treatsAdded} gland en stock`);
          }
        }
      }
    } catch (err) {
      setTasks(prevTasks);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleDaily = async (task: Task) => {
    const prevTasks = tasks;
    const optimistic: Task = { ...task, isDaily: !task.isDaily };
    setTasks((curr) =>
      curr.map((t) => (t.id === task.id ? optimistic : t)),
    );
    setError(null);

    try {
      const saved = await dbClient.upsertTask(optimistic);
      setTasks((curr) => curr.map((t) => (t.id === task.id ? saved : t)));
    } catch (err) {
      setTasks(prevTasks);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const prevTasks = tasks;
    setTasks((curr) => curr.filter((t) => t.id !== taskId));
    setError(null);

    try {
      await dbClient.deleteTask(taskId);
    } catch (err) {
      setTasks(prevTasks);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const startEditing = (task: Task) => {
    setEditingId(task.id);
    setEditingTitle(task.title);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingTitle("");
  };

  const handleSaveEdit = async (task: Task) => {
    const trimmed = editingTitle.trim();
    setEditingId(null);
    setEditingTitle("");
    if (!trimmed || trimmed === task.title) return;

    const prevTasks = tasks;
    const optimistic: Task = { ...task, title: trimmed };
    setTasks((curr) =>
      curr.map((t) => (t.id === task.id ? optimistic : t)),
    );
    setError(null);

    try {
      const saved = await dbClient.upsertTask(optimistic);
      setTasks((curr) => curr.map((t) => (t.id === task.id ? saved : t)));
    } catch (err) {
      setTasks(prevTasks);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const doneCount = doneTasks.length;
  const draggedTask = useMemo(
    () => (draggedId ? activeTasks.find((t) => t.id === draggedId) ?? null : null),
    [draggedId, activeTasks],
  );

  return (
    <section className="flex min-h-0 min-w-0 flex-col rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-parchment-soft">
          Tâches ({doneCount}/{filteredTasks.length})
        </span>
        {petToast && (
          <span
            role="status"
            aria-live="polite"
            className={`truncate rounded-full border px-2 py-0.5 text-[10px] font-medium transition-opacity ${
              petToast.highlight
                ? "border-[#E3C178]/70 bg-[#E3C178]/20 text-[#FCE7B2]"
                : "border-bamboo/55 bg-bamboo/15 text-bamboo"
            }`}
          >
            {petToast.message}
          </span>
        )}
      </div>

      <div className="mb-2 flex flex-wrap gap-1">
        {(["Toutes", ...CATEGORIES] as const).map((cat) => {
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                active
                  ? "border-bamboo/60 bg-bamboo/15 text-bamboo"
                  : "border-border-subtle bg-surface-elevated text-parchment-soft hover:text-parchment"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      <form onSubmit={(e) => void handleAddTask(e)} className="mb-2 flex gap-1.5">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Nouvelle tâche…"
          className="min-w-0 flex-1 rounded-md border border-border-subtle bg-surface-elevated px-2 py-1 text-xs text-parchment placeholder:text-parchment-soft/50 focus:border-bamboo/60 focus:outline-none"
        />
        <select
          value={newCategory}
          onChange={(e) =>
            setNewCategory(e.target.value as (typeof CATEGORIES)[number])
          }
          className="rounded-md border border-border-subtle bg-surface-elevated px-1.5 py-1 text-[11px] text-parchment focus:border-bamboo/60 focus:outline-none"
        >
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <button
          type="button"
          title={newIsDaily ? "Tâche quotidienne" : "Tâche ponctuelle"}
          onClick={() => setNewIsDaily((prev) => !prev)}
          className={`rounded-md border px-1.5 py-1 text-[11px] transition ${
            newIsDaily
              ? "border-bamboo/60 bg-bamboo/15 text-bamboo"
              : "border-border-subtle bg-surface-elevated text-parchment-soft"
          }`}
        >
          <CalendarSync className="h-3.5 w-3.5" />
        </button>
        <button
          type="submit"
          className="inline-flex items-center rounded-md border border-border-subtle bg-surface-elevated px-2 py-1 text-xs font-medium text-parchment transition hover:border-bamboo/50 hover:text-bamboo"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </form>

      {error && (
        <p className="mb-2 rounded border border-red-500/40 bg-red-500/10 px-2 py-1 text-[11px] text-red-300">
          {error}
        </p>
      )}

      <div
        ref={listRef}
        className={`flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1 ${
          draggedId ? "select-none cursor-grabbing" : ""
        }`}
      >
        {loading ? (
          <p className="text-xs text-parchment-soft">Chargement…</p>
        ) : filteredTasks.length === 0 ? (
          <p className="text-xs text-parchment-soft">Aucune tâche.</p>
        ) : (
          <>
            {activeTasks.map((task, idx) => {
              const isDragging = draggedId === task.id;
              const isDropTarget =
                dragOverId === task.id &&
                draggedId !== null &&
                draggedId !== task.id;

              return (
                <div
                  key={task.id}
                  data-active-task-id={task.id}
                  className={`group flex items-start justify-between gap-1.5 rounded-md border px-2 py-1.5 text-xs transition-all duration-150 ${
                    isDragging
                      ? "border-dashed border-bamboo/45 bg-bamboo/5 opacity-30"
                      : isDropTarget
                        ? "border-border-subtle/60 border-t-2 border-t-bamboo bg-bamboo/10 ring-1 ring-bamboo/30"
                        : "border-border-subtle/60 bg-surface-elevated/50"
                  }`}
                >
                  <button
                    type="button"
                    aria-label={`Réordonner ${task.title}`}
                    title="Glisser pour réordonner (Flèches Haut/Bas au clavier)"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      const rowEl = e.currentTarget.closest(
                        "[data-active-task-id]",
                      ) as HTMLElement | null;
                      if (rowEl) {
                        const rect = rowEl.getBoundingClientRect();
                        const box = {
                          width: rect.width,
                          left: rect.left,
                          top: rect.top,
                          offsetX: e.clientX - rect.left,
                          offsetY: e.clientY - rect.top,
                        };
                        dragBoxRef.current = box;
                        setDragBox(box);
                      }
                      dragOverIdRef.current = task.id;
                      setDraggedId(task.id);
                      setDragOverId(task.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp") {
                        e.preventDefault();
                        handleMoveStep(task.id, -1);
                      } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        handleMoveStep(task.id, 1);
                      }
                    }}
                    className="mt-0.5 shrink-0 touch-none cursor-grab rounded p-0.5 text-parchment-soft/45 transition hover:text-parchment focus:text-bamboo focus:outline-none active:cursor-grabbing"
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                  </button>

                  {editingId === task.id ? (
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleDone(task)}
                        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-border-subtle bg-surface-card transition"
                      >
                        {task.isDone && (
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        )}
                      </button>
                      <input
                        type="text"
                        autoFocus
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onBlur={() => void handleSaveEdit(task)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleSaveEdit(task);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            cancelEditing();
                          }
                        }}
                        className="min-w-0 flex-1 rounded border border-bamboo/60 bg-surface-card px-1.5 py-0.5 text-xs text-parchment focus:outline-none"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleToggleDone(task)}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        startEditing(task);
                      }}
                      className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    >
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-border-subtle bg-surface-card transition">
                        {task.isDone && (
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        )}
                      </span>
                      <span className="min-w-0 whitespace-normal break-words leading-snug text-parchment">
                        {task.title}
                      </span>
                    </button>
                  )}

                  <div className="mt-0.5 flex shrink-0 items-center gap-1">
                    <div className="flex items-center opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
                      <button
                        type="button"
                        title="Modifier"
                        aria-label={`Modifier ${task.title}`}
                        onClick={() => startEditing(task)}
                        className="rounded p-0.5 text-parchment-soft/50 transition hover:text-bamboo"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Monter"
                        aria-label={`Monter ${task.title}`}
                        disabled={idx === 0}
                        onClick={() => handleMoveStep(task.id, -1)}
                        className="rounded p-0.5 text-parchment-soft/50 transition hover:text-parchment disabled:opacity-25"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Descendre"
                        aria-label={`Descendre ${task.title}`}
                        disabled={idx === activeTasks.length - 1}
                        onClick={() => handleMoveStep(task.id, 1)}
                        className="rounded p-0.5 text-parchment-soft/50 transition hover:text-parchment disabled:opacity-25"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="rounded bg-surface-card px-1.5 py-0.5 text-[10px] text-parchment-soft">
                      {task.category}
                    </span>
                    <button
                      type="button"
                      title={
                        task.isDaily
                          ? "Quotidienne (cliquer pour ponctuelle)"
                          : "Ponctuelle (cliquer pour quotidienne)"
                      }
                      onClick={() => void handleToggleDaily(task)}
                      className={`rounded p-0.5 transition ${
                        task.isDaily
                          ? "text-bamboo"
                          : "text-parchment-soft/40 hover:text-parchment"
                      }`}
                    >
                      <CalendarSync className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Supprimer"
                      onClick={() => void handleDeleteTask(task.id)}
                      className="rounded p-0.5 text-parchment-soft/40 opacity-0 transition group-hover:opacity-100 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {doneTasks.length > 0 && (
              <>
                <div className="mt-1.5 flex items-center gap-2 px-1 py-0.5">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-parchment-soft/60">
                    Terminées ({doneTasks.length})
                  </span>
                  <div className="h-px flex-1 bg-border-subtle/50" />
                </div>
                {doneTasks.map((task) => (
                  <div
                    key={task.id}
                    className="group flex items-start justify-between gap-2 rounded-md border border-border-subtle/40 bg-surface-elevated/30 px-2 py-1.5 text-xs opacity-60 transition-all duration-200"
                  >
                    {editingId === task.id ? (
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleDone(task)}
                          className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-bamboo bg-bamboo text-surface-base transition"
                        >
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        </button>
                        <input
                          type="text"
                          autoFocus
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onBlur={() => void handleSaveEdit(task)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleSaveEdit(task);
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              cancelEditing();
                            }
                          }}
                          className="min-w-0 flex-1 rounded border border-bamboo/60 bg-surface-card px-1.5 py-0.5 text-xs text-parchment focus:outline-none"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleToggleDone(task)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          startEditing(task);
                        }}
                        className="flex min-w-0 flex-1 items-start gap-2 text-left"
                      >
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-bamboo bg-bamboo text-surface-base transition">
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        </span>
                        <span className="min-w-0 whitespace-normal break-words leading-snug text-parchment-soft line-through">
                          {task.title}
                        </span>
                      </button>
                    )}

                    <div className="mt-0.5 flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        title="Modifier"
                        aria-label={`Modifier ${task.title}`}
                        onClick={() => startEditing(task)}
                        className="rounded p-0.5 text-parchment-soft/40 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 hover:text-bamboo"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <span className="rounded bg-surface-card px-1.5 py-0.5 text-[10px] text-parchment-soft">
                        {task.category}
                      </span>
                      <button
                        type="button"
                        title={
                          task.isDaily
                            ? "Quotidienne (cliquer pour ponctuelle)"
                            : "Ponctuelle (cliquer pour quotidienne)"
                        }
                        onClick={() => void handleToggleDaily(task)}
                        className={`rounded p-0.5 transition ${
                          task.isDaily
                            ? "text-bamboo"
                            : "text-parchment-soft/40 hover:text-parchment"
                        }`}
                      >
                        <CalendarSync className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Supprimer"
                        onClick={() => void handleDeleteTask(task.id)}
                        className="rounded p-0.5 text-parchment-soft/40 opacity-0 transition group-hover:opacity-100 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </div>

      {draggedTask && dragBox && (
        <div
          ref={floatingRef}
          style={{
            width: dragBox.width,
            transform: `translate3d(${dragBox.left}px, ${dragBox.top}px, 0) scale(1.02)`,
          }}
          className="pointer-events-none fixed left-0 top-0 z-50 flex items-start justify-between gap-1.5 rounded-md border border-bamboo/70 bg-surface-card/95 px-2 py-1.5 text-xs shadow-xl shadow-black/40 ring-1 ring-bamboo/30 backdrop-blur-sm"
        >
          <div className="flex min-w-0 flex-1 items-start gap-1.5">
            <span className="mt-0.5 shrink-0 p-0.5 text-bamboo">
              <GripVertical className="h-3.5 w-3.5" />
            </span>
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-border-subtle bg-surface-elevated" />
            <span className="min-w-0 whitespace-normal break-words font-medium leading-snug text-parchment">
              {draggedTask.title}
            </span>
          </div>
          <div className="mt-0.5 flex shrink-0 items-center gap-1">
            <span className="rounded bg-surface-elevated px-1.5 py-0.5 text-[10px] text-parchment-soft">
              {draggedTask.category}
            </span>
            {draggedTask.isDaily && (
              <CalendarSync className="h-3.5 w-3.5 text-bamboo" />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
