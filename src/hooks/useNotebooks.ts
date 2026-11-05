import { useCallback, useEffect, useState } from "react";
import { db } from "@/services/storage";
import { uid } from "@/lib/time";
import { useProfileContext } from "@/context/ProfileContext";
import { DEFAULT_NOTEBOOK_IDS, type Notebook } from "@/types";

type NotebookPatch = Partial<Pick<Notebook, "name">>;

/** Cahiers par défaut à la première utilisation d'un profil.
 *  Ids générés via `uid()` : la colonne `id` de la table `notebooks` est
 *  clé primaire GLOBALE en D1, donc des ids littéraux (ex. "sav") ne
 *  pourraient exister qu'une seule fois tous profils confondus.
 *  (Les notes historiques de Maddyness référencent déjà leurs cahiers
 *  par leurs ids existants, elles ne sont pas affectées.) */
function makeDefaultNotebooks(): Notebook[] {
  const now = Date.now();
  // On garde une référence à DEFAULT_NOTEBOOK_IDS pour signifier l'intention
  // historique, même si on n'en consomme plus les valeurs ici.
  void DEFAULT_NOTEBOOK_IDS;
  return [
    {
      id: uid(),
      name: "SAV",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid(),
      name: "Démarchage",
      createdAt: now,
      updatedAt: now,
    },
  ];
}

/**
 * Gère les cahiers de notes du profil actif.
 * Seede automatiquement deux cahiers (SAV, Démarchage) à la première
 * utilisation d'un nouveau profil, avec des ids stables pour préserver
 * la compatibilité des notes historiques.
 */
export function useNotebooks() {
  const { activeProfileId } = useProfileContext();
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeProfileId) return;
    setLoading(true);
    db.getNotebooks(activeProfileId).then((data) => {
      if (data.length === 0) {
        // Profil vierge : on AFFICHE les deux cahiers par défaut sans
        // écrire en D1. Persistés à la première action (ajout / renommage
        // / suppression). Evite la race entre le seed et une action
        // utilisateur rapide (cf. même fix pour useActivities).
        setNotebooks(makeDefaultNotebooks());
      } else {
        setNotebooks(data);
      }
      setLoading(false);
    });
  }, [activeProfileId]);

  const persist = useCallback(
    (next: Notebook[]) => {
      setNotebooks(next);
      if (activeProfileId) void db.saveNotebooks(activeProfileId, next);
    },
    [activeProfileId]
  );

  const addNotebook = useCallback(
    (name: string): Notebook => {
      const now = Date.now();
      const notebook: Notebook = {
        id: uid(),
        name,
        createdAt: now,
        updatedAt: now,
      };
      persist([...notebooks, notebook]);
      return notebook;
    },
    [notebooks, persist]
  );

  const updateNotebook = useCallback(
    (id: string, patch: NotebookPatch) =>
      persist(
        notebooks.map((n) =>
          n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n
        )
      ),
    [notebooks, persist]
  );

  const deleteNotebook = useCallback(
    (id: string) => persist(notebooks.filter((n) => n.id !== id)),
    [notebooks, persist]
  );

  return {
    notebooks,
    loading,
    addNotebook,
    updateNotebook,
    deleteNotebook,
  };
}
