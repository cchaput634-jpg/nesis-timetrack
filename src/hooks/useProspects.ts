import { useCallback, useEffect, useState } from "react";
import { db } from "@/services/storage";
import { uid } from "@/lib/time";
import { mergeProspects } from "@/lib/prospects";
import type { Prospect } from "@/types";

export type ProspectDraft = Omit<
  Prospect,
  "id" | "createdAt" | "updatedAt" | "convertedProfileId"
>;

/**
 * Gère les fiches de Prospection Nesis (globales, hors profils clients).
 */
export function useProspects() {
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await db.getProspects();
      setProspects(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const persist = useCallback((next: Prospect[]) => {
    setProspects(next);
    void db.saveProspects(next);
  }, []);

  const addProspect = useCallback(
    (draft: ProspectDraft): Prospect => {
      const now = Date.now();
      const created: Prospect = {
        ...draft,
        id: uid(),
        convertedProfileId: null,
        createdAt: now,
        updatedAt: now,
      };
      persist([created, ...prospects]);
      return created;
    },
    [prospects, persist]
  );

  const updateProspect = useCallback(
    (id: string, patch: Partial<Omit<Prospect, "id" | "createdAt">>) => {
      persist(
        prospects.map((p) =>
          p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p
        )
      );
    },
    [prospects, persist]
  );

  const deleteProspect = useCallback(
    (id: string) => {
      persist(prospects.filter((p) => p.id !== id));
    },
    [prospects, persist]
  );

  const importProspects = useCallback(
    (rawItems: unknown[]): { added: number; skipped: number } => {
      const { next, added, skipped } = mergeProspects(prospects, rawItems);
      if (added > 0) persist(next);
      return { added, skipped };
    },
    [prospects, persist]
  );

  return {
    prospects,
    loading,
    refreshing,
    refresh,
    addProspect,
    updateProspect,
    deleteProspect,
    importProspects,
  };
}
