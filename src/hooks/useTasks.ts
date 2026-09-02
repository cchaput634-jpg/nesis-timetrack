import { useCallback, useEffect, useMemo, useState } from "react";
import { db } from "@/services/storage";
import { uid } from "@/lib/time";
import { useProfileContext } from "@/context/ProfileContext";
import type { Task } from "@/types";

type TaskPatch = Partial<
  Pick<Task, "title" | "category" | "urgent" | "done">
>;

/** Groupe de tâches présenté sous un même en-tête de catégorie. */
export interface TaskGroup {
  category: string;
  tasks: Task[];
}

/**
 * Gère les tâches du profil actif : CRUD + persistance D1 + vue dérivée
 * regroupée par catégorie.
 */
export function useTasks() {
  const { activeProfileId } = useProfileContext();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeProfileId) return;
    setLoading(true);
    db.getTasks(activeProfileId).then((data) => {
      setTasks(data);
      setLoading(false);
    });
  }, [activeProfileId]);

  const persist = useCallback(
    (next: Task[]) => {
      setTasks(next);
      if (activeProfileId) void db.saveTasks(activeProfileId, next);
    },
    [activeProfileId]
  );

  const addTask = useCallback(
    (draft: { title: string; category?: string; urgent?: boolean }): Task => {
      const now = Date.now();
      const task: Task = {
        id: uid(),
        title: draft.title,
        category: draft.category ?? "",
        urgent: draft.urgent ?? false,
        done: false,
        doneAt: null,
        createdAt: now,
        updatedAt: now,
      };
      persist([task, ...tasks]);
      return task;
    },
    [tasks, persist]
  );

  const updateTask = useCallback(
    (id: string, patch: TaskPatch) => {
      const now = Date.now();
      persist(
        tasks.map((t) => {
          if (t.id !== id) return t;
          const merged: Task = { ...t, ...patch, updatedAt: now };
          // Cocher/décocher met à jour doneAt automatiquement.
          if (patch.done !== undefined) {
            merged.doneAt = patch.done ? now : null;
          }
          return merged;
        })
      );
    },
    [tasks, persist]
  );

  const deleteTask = useCallback(
    (id: string) => persist(tasks.filter((t) => t.id !== id)),
    [tasks, persist]
  );

  /** Supprime toutes les tâches cochées (pratique après un ménage). */
  const clearDone = useCallback(
    () => persist(tasks.filter((t) => !t.done)),
    [tasks, persist]
  );

  /**
   * Tri : urgentes non-faites en tête, puis normales non-faites, puis
   * faites en bas. Sous chaque bloc, ordre par date de création décroissante.
   */
  const sortedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (!a.done && a.urgent !== b.urgent) return a.urgent ? -1 : 1;
      return b.createdAt - a.createdAt;
    });
  }, [tasks]);

  /** Regroupé par catégorie (dans l'ordre trié). */
  const groups = useMemo<TaskGroup[]>(() => {
    const map = new Map<string, Task[]>();
    for (const t of sortedTasks) {
      const key = t.category ?? "";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return Array.from(map, ([category, tasks]) => ({ category, tasks }));
  }, [sortedTasks]);

  /** Noms de catégories existantes (autocomplete). */
  const categoryNames = useMemo(
    () =>
      Array.from(new Set(tasks.map((t) => t.category).filter(Boolean))).sort(),
    [tasks]
  );

  /** Compteurs affichés dans la sidebar. */
  const counts = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.done).length;
    const urgent = tasks.filter((t) => t.urgent && !t.done).length;
    return { total, done, open: total - done, urgent };
  }, [tasks]);

  return {
    tasks,
    groups,
    categoryNames,
    counts,
    loading,
    addTask,
    updateTask,
    deleteTask,
    clearDone,
  };
}
