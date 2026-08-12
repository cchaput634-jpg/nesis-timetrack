import { useEffect, useRef, useState } from "react";
import {
  Trash2,
  Clock,
  Pencil,
  Check,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  FolderInput,
  GripVertical,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toggleTaskCheckbox } from "@/lib/tasks";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { Note } from "@/types";
import { RichTextEditor } from "@/components/RichTextEditor";

type NotePatch = Partial<Pick<Note, "title" | "contentHtml" | "groupName">>;

interface NoteCardProps {
  note: Note;
  /** Ouvre la note directement en édition (ex. juste après création). */
  startEditing?: boolean;
  /** Noms de groupes existants (autocomplete). */
  groupNames: string[];
  /** true si la note peut monter dans son groupe (pas déjà en haut). */
  canMoveUp: boolean;
  /** true si la note peut descendre dans son groupe (pas déjà en bas). */
  canMoveDown: boolean;
  onUpdate: (id: string, patch: NotePatch) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
}

/**
 * Carte d'une note occupant toute la largeur.
 * Par défaut en **mode lecture** ; on bascule en édition via « Modifier »,
 * et « Terminé » repasse en lecture. En lecture, deux flèches ↑↓ permettent
 * de réordonner la note dans son groupe.
 */
export function NoteCard({
  note,
  startEditing = false,
  groupNames,
  canMoveUp,
  canMoveDown,
  onUpdate,
  onDelete,
  onMove,
}: NoteCardProps) {
  const [editing, setEditing] = useState(startEditing);
  const [title, setTitle] = useState(note.title);
  const [groupName, setGroupName] = useState(note.groupName ?? "");
  // Accordéon : notes repliées par défaut (juste le titre), dépliées quand on
  // clique dessus ou qu'on entre en édition (forcé toujours ouvert en édition).
  const [expanded, setExpanded] = useState(startEditing);
  const isOpen = editing || expanded;

  // Intégration @dnd-kit : la carte devient un item déplaçable dans son
  // SortableContext. Le drag est déclenché SEULEMENT depuis la poignée
  // (les `listeners` sont attachés au grip), pour ne pas gêner le scroll
  // ni les clics normaux dans le reste de la carte.
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: note.id });
  const dragStyle: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };
  // Dernier contenu HTML connu (mis à jour à chaque frappe, non débouncé).
  const contentRef = useRef(note.contentHtml);
  const timer = useRef<number | null>(null);

  // Débounce des écritures pour ne pas persister à chaque frappe
  // (utile surtout avec le backend réseau D1).
  const debouncedUpdate = (patch: NotePatch) => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => onUpdate(note.id, patch), 400);
  };

  useEffect(
    () => () => {
      if (timer.current != null) window.clearTimeout(timer.current);
    },
    []
  );

  const finishEditing = () => {
    if (timer.current != null) window.clearTimeout(timer.current);
    onUpdate(note.id, {
      title,
      groupName,
      contentHtml: contentRef.current,
    });
    setEditing(false);
  };

  // Datalist id unique par note pour éviter les collisions.
  const datalistId = `groups-${note.id}`;

  return (
    <Card ref={setNodeRef} style={dragStyle} className="p-4 sm:p-6">
      {/* En-tête : poignée + titre cliquable (toggle) + actions */}
      <div
        className={cn(
          "flex items-center gap-2",
          isOpen ? "mb-3" : "mb-0"
        )}
      >
        {/* Poignée de glissement — n'ouvre/ferme JAMAIS l'accordéon. */}
        <button
          type="button"
          aria-label="Glisser pour réordonner"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="-ml-1 flex h-9 w-6 shrink-0 cursor-grab items-center justify-center touch-none text-muted-foreground hover:text-foreground active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" />
        </button>

        {editing ? (
          <Input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              debouncedUpdate({ title: e.target.value });
            }}
            placeholder="Titre de la note"
            className="border-0 px-0 text-lg font-semibold shadow-none focus-visible:ring-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex flex-1 items-center gap-2 text-left"
            aria-expanded={isOpen}
            aria-label={isOpen ? "Réduire la note" : "Déplier la note"}
          >
            <ChevronRight
              className={cn(
                "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                isOpen && "rotate-90"
              )}
            />
            <h3 className="flex-1 truncate text-lg font-semibold">
              {title || (
                <span className="text-muted-foreground">Note sans titre</span>
              )}
            </h3>
          </button>
        )}

        {/* Actions à droite. En état replié, on n'affiche QUE la corbeille
            pour éviter de surcharger le header ; les flèches + Modifier
            s'affichent une fois la note dépliée. */}
        <div className="flex shrink-0 items-center gap-1">
          {isOpen && !editing && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={!canMoveUp}
                onClick={() => onMove(note.id, "up")}
                aria-label="Monter la note"
              >
                <ChevronUp className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={!canMoveDown}
                onClick={() => onMove(note.id, "down")}
                aria-label="Descendre la note"
              >
                <ChevronDown className="h-4 w-4" />
              </Button>
            </>
          )}

          {isOpen &&
            (editing ? (
              <Button size="sm" onClick={finishEditing}>
                <Check className="h-4 w-4" />
                Terminé
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEditing(true)}
              >
                <Pencil className="h-4 w-4" />
                Modifier
              </Button>
            ))}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-destructive"
            onClick={() => onDelete(note.id)}
            aria-label="Supprimer la note"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Corps de la note : masqué en état replié, animé à l'ouverture. */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            className="overflow-hidden"
          >
      {/* Champ « Groupe » — visible seulement en édition. */}
      {editing && (
        <div className="mb-3 grid gap-1.5">
          <Label
            htmlFor={`group-${note.id}`}
            className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-muted-foreground"
          >
            <FolderInput className="h-3.5 w-3.5" />
            Groupe
          </Label>
          <Input
            id={`group-${note.id}`}
            list={datalistId}
            value={groupName}
            onChange={(e) => {
              setGroupName(e.target.value);
              debouncedUpdate({ groupName: e.target.value });
            }}
            placeholder="Vide = Sans groupe"
          />
          <datalist id={datalistId}>
            {groupNames.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </div>
      )}

      {/* Corps : éditeur en édition, contenu rendu en lecture */}
      {editing ? (
        <RichTextEditor
          key={note.id}
          initialHtml={note.contentHtml}
          onChange={(html) => {
            contentRef.current = html;
            debouncedUpdate({ contentHtml: html });
          }}
          placeholder="Contenu de la note… (activez gras / souligné / rouge puis tapez)"
        />
      ) : note.contentHtml.replace(/<[^>]*>/g, "").trim() ? (
        <div
          className="note-content min-h-[80px] text-sm leading-relaxed"
          onClick={(e) => {
            // Permet de cocher/décocher des tâches directement en mode
            // lecture, sans avoir à passer en édition. On persiste
            // immédiatement le HTML mis à jour.
            if (!toggleTaskCheckbox(e.target)) return;
            const html = (e.currentTarget as HTMLDivElement).innerHTML;
            onUpdate(note.id, { contentHtml: html });
          }}
          dangerouslySetInnerHTML={{ __html: note.contentHtml }}
        />
      ) : (
        <p className="text-sm italic text-muted-foreground">
          Note vide — cliquez sur « Modifier » pour ajouter du contenu.
        </p>
      )}

      <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock className="h-3 w-3" />
        Modifiée le{" "}
        {new Intl.DateTimeFormat("fr-FR", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(note.updatedAt))}
      </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
