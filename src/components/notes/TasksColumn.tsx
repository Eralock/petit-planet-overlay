import { useEffect, useMemo, useState } from "react";
import { CalendarSync, Check, Plus, Trash2 } from "lucide-react";
import { dbClient } from "../../db/client";
import type { Task } from "../../db/types";

const CATEGORIES = [
  "Quotidien",
  "Ferme",
  "Pêche",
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

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;

    const id = crypto.randomUUID();
    const today = todayLocalYYYYMMDD();
    const optimistic: Task = {
      id,
      title,
      isDaily: newIsDaily,
      isDone: false,
      category: newCategory,
      lastResetDate: today,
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

  const handleToggleDone = async (task: Task) => {
    const prevTasks = tasks;
    setTasks((curr) =>
      curr.map((t) => (t.id === task.id ? { ...t, isDone: !t.isDone } : t)),
    );
    setError(null);

    try {
      await dbClient.toggleTaskDone(task.id);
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

  const doneCount = filteredTasks.filter((t) => t.isDone).length;

  return (
    <section className="flex min-h-0 flex-col rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-parchment-soft">
          Tâches ({doneCount}/{filteredTasks.length})
        </span>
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

      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
        {loading ? (
          <p className="text-xs text-parchment-soft">Chargement…</p>
        ) : filteredTasks.length === 0 ? (
          <p className="text-xs text-parchment-soft">Aucune tâche.</p>
        ) : (
          filteredTasks.map((task) => (
            <div
              key={task.id}
              className="group flex items-center justify-between gap-2 rounded-md border border-border-subtle/60 bg-surface-elevated/50 px-2 py-1.5 text-xs"
            >
              <button
                type="button"
                onClick={() => void handleToggleDone(task)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                    task.isDone
                      ? "border-bamboo bg-bamboo text-surface-base"
                      : "border-border-subtle bg-surface-card"
                  }`}
                >
                  {task.isDone && <Check className="h-3 w-3 stroke-[2.5]" />}
                </span>
                <span
                  className={`truncate ${
                    task.isDone
                      ? "text-parchment-soft/50 line-through"
                      : "text-parchment"
                  }`}
                >
                  {task.title}
                </span>
              </button>

              <div className="flex shrink-0 items-center gap-1.5">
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
          ))
        )}
      </div>
    </section>
  );
}
