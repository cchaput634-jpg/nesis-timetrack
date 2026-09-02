import { useState, useRef, useEffect } from "react";
import {
  Plus,
  Trash2,
  Flame,
  FolderOpen,
  ListTodo,
  Eraser,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useTasks } from "@/hooks/useTasks";
import type { Task } from "@/types";

/** Écran « Tâches » : liste regroupée par catégorie, à cocher, urgence. */
export function TasksScreen() {
  const {
    groups,
    categoryNames,
    counts,
    addTask,
    updateTask,
    deleteTask,
    clearDone,
  } = useTasks();
  const [showDone, setShowDone] = useState(true);

  return (
    <div className="flex flex-col gap-5">
      {/* Barre d'ajout rapide, toujours en haut. */}
      <QuickAdd
        onAdd={(draft) => addTask(draft)}
        categoryNames={categoryNames}
      />

      {/* Résumé compact + filtres */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-3 text-muted-foreground">
          <span>
            <span className="font-semibold text-foreground">
              {counts.open}
            </span>{" "}
            à faire
          </span>
          {counts.urgent > 0 && (
            <span className="inline-flex items-center gap-1 text-rose-600">
              <Flame className="h-3.5 w-3.5" />
              <span className="font-semibold">{counts.urgent}</span> urgent
              {counts.urgent > 1 ? "es" : "e"}
            </span>
          )}
          {counts.done > 0 && (
            <span>
              <span className="font-semibold text-foreground">
                {counts.done}
              </span>{" "}
              fait{counts.done > 1 ? "es" : "e"}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showDone}
              onChange={(e) => setShowDone(e.target.checked)}
              className="h-3.5 w-3.5 accent-primary"
            />
            Afficher les tâches faites
          </label>
          {counts.done > 0 && (
            <Button size="sm" variant="ghost" onClick={clearDone}>
              <Eraser className="h-3.5 w-3.5" />
              Vider les faites
            </Button>
          )}
        </div>
      </div>

      {/* État vide */}
      {counts.total === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <ListTodo className="h-8 w-8 text-muted-foreground opacity-40" />
            <p className="text-sm text-muted-foreground">
              Aucune tâche pour l'instant. Utilisez la barre d'ajout ci-dessus
              pour créer votre première tâche.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Groupes par catégorie */}
      {groups.map((group) => {
        const visible = showDone
          ? group.tasks
          : group.tasks.filter((t) => !t.done);
        if (visible.length === 0) return null;
        return (
          <section
            key={group.category || "__none__"}
            className="flex flex-col gap-2"
          >
            <header className="flex items-center gap-2 border-b pb-1.5">
              <FolderOpen className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {group.category || "Sans catégorie"}
              </h2>
              <span className="text-xs text-muted-foreground">
                · {visible.length}
              </span>
            </header>
            <ul className="flex flex-col gap-1.5">
              <AnimatePresence initial={false}>
                {visible.map((task) => (
                  <motion.li
                    key={task.id}
                    layout
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.15 }}
                  >
                    <TaskRow
                      task={task}
                      categoryNames={categoryNames}
                      onUpdate={updateTask}
                      onDelete={deleteTask}
                    />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Barre d'ajout rapide                                                */
/* ------------------------------------------------------------------ */

function QuickAdd({
  onAdd,
  categoryNames,
}: {
  onAdd: (draft: { title: string; category: string; urgent: boolean }) => void;
  categoryNames: string[];
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [urgent, setUrgent] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    onAdd({ title: t, category: category.trim(), urgent });
    setTitle("");
    // On garde la catégorie et le flag urgent : ergonomique pour saisir
    // plusieurs tâches d'affilée dans le même bucket.
  };

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-2 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nouvelle tâche…"
            className="flex-1 min-w-[200px]"
            autoFocus
          />
          <Input
            list="task-categories"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Catégorie (facultatif)"
            className="w-40 sm:w-52"
          />
          <datalist id="task-categories">
            {categoryNames.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <button
            type="button"
            onClick={() => setUrgent((v) => !v)}
            aria-pressed={urgent}
            className={cn(
              "flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors",
              urgent
                ? "border-rose-500 bg-rose-50 text-rose-700"
                : "border-input bg-background text-muted-foreground hover:bg-accent"
            )}
            title={urgent ? "Marquée comme urgente" : "Marquer urgente"}
          >
            <Flame className="h-4 w-4" />
            Urgent
          </button>
          <Button type="submit" disabled={!title.trim()}>
            <Plus className="h-4 w-4" />
            Ajouter
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Ligne de tâche                                                      */
/* ------------------------------------------------------------------ */

type TaskPatch = Parameters<ReturnType<typeof useTasks>["updateTask"]>[1];

function TaskRow({
  task,
  categoryNames,
  onUpdate,
  onDelete,
}: {
  task: Task;
  categoryNames: string[];
  onUpdate: (id: string, patch: TaskPatch) => void;
  onDelete: (id: string) => void;
}) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);
  const [editingCategory, setEditingCategory] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState(task.category);
  const titleRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingTitle) titleRef.current?.select();
  }, [editingTitle]);

  useEffect(() => {
    if (editingCategory) categoryRef.current?.select();
  }, [editingCategory]);

  const commitTitle = () => {
    const t = titleDraft.trim();
    if (t && t !== task.title) onUpdate(task.id, { title: t });
    else setTitleDraft(task.title);
    setEditingTitle(false);
  };
  const commitCategory = () => {
    const c = categoryDraft.trim();
    if (c !== (task.category ?? "")) onUpdate(task.id, { category: c });
    setEditingCategory(false);
  };

  return (
    <div
      className={cn(
        "group flex items-center gap-2 rounded-lg border bg-card px-2.5 py-2 transition-colors",
        task.done && "opacity-60"
      )}
    >
      {/* Case à cocher */}
      <input
        type="checkbox"
        checked={task.done}
        onChange={(e) => onUpdate(task.id, { done: e.target.checked })}
        aria-label={task.done ? "Marquer comme à faire" : "Marquer comme faite"}
        className="h-4 w-4 shrink-0 cursor-pointer accent-primary"
      />

      {/* Titre (clic pour éditer) */}
      <div className="min-w-0 flex-1">
        {editingTitle ? (
          <Input
            ref={titleRef}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitTitle();
              else if (e.key === "Escape") {
                setTitleDraft(task.title);
                setEditingTitle(false);
              }
            }}
            className="h-7 border-0 px-1 py-0 text-sm shadow-none focus-visible:ring-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setTitleDraft(task.title);
              setEditingTitle(true);
            }}
            className={cn(
              "block w-full truncate text-left text-sm",
              task.done && "line-through text-muted-foreground"
            )}
          >
            {task.title}
          </button>
        )}
      </div>

      {/* Catégorie (chip, clic pour éditer) */}
      {editingCategory ? (
        <Input
          ref={categoryRef}
          list="task-categories"
          value={categoryDraft}
          onChange={(e) => setCategoryDraft(e.target.value)}
          onBlur={commitCategory}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitCategory();
            else if (e.key === "Escape") {
              setCategoryDraft(task.category);
              setEditingCategory(false);
            }
          }}
          className="h-7 w-32 border-0 px-1 py-0 text-xs shadow-none focus-visible:ring-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setCategoryDraft(task.category);
            setEditingCategory(true);
          }}
          className="hidden shrink-0 rounded-full border border-input px-2 py-0.5 text-xs text-muted-foreground hover:bg-accent sm:inline-block"
          title="Changer la catégorie"
        >
          {task.category || "sans catégorie"}
        </button>
      )}
      {/* Datalist partagé avec le QuickAdd. */}
      <datalist id="task-categories">
        {categoryNames.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {/* Toggle urgent */}
      <button
        type="button"
        onClick={() => onUpdate(task.id, { urgent: !task.urgent })}
        aria-pressed={task.urgent}
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors",
          task.urgent
            ? "bg-rose-100 text-rose-600 hover:bg-rose-200"
            : "text-muted-foreground hover:bg-accent hover:text-foreground"
        )}
        title={task.urgent ? "Retirer l'urgence" : "Marquer urgent"}
      >
        <Flame className="h-4 w-4" />
      </button>

      {/* Supprimer */}
      <button
        type="button"
        onClick={() => onDelete(task.id)}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive"
        aria-label="Supprimer la tâche"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}
