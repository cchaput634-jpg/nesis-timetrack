import { useCallback, useEffect, useMemo, useState } from "react";
import { db } from "@/services/storage";
import { uid } from "@/lib/time";
import { useProfileContext } from "@/context/ProfileContext";
import type { ArchivedPeriod } from "@/types";

/**
 * Gère la liste des périodes (semaines ou mois) archivées du profil actif.
 * Une période archivée n'est pas supprimée : ses sessions restent en base,
 * elle disparaît juste des listes de la page Timer et devient accessible
 * via la boîte « Archives ».
 */
export function useArchives() {
  const { activeProfileId } = useProfileContext();
  const [archives, setArchives] = useState<ArchivedPeriod[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeProfileId) return;
    setLoading(true);
    db.getArchives(activeProfileId).then((data) => {
      setArchives(data);
      setLoading(false);
    });
  }, [activeProfileId]);

  const persist = useCallback(
    (next: ArchivedPeriod[]) => {
      setArchives(next);
      if (activeProfileId) void db.saveArchives(activeProfileId, next);
    },
    [activeProfileId]
  );

  /** Archive une période (idempotent : ne re-crée pas si déjà archivée). */
  const archive = useCallback(
    (kind: ArchivedPeriod["kind"], periodKey: string) => {
      if (archives.some((a) => a.kind === kind && a.periodKey === periodKey))
        return;
      const entry: ArchivedPeriod = {
        id: uid(),
        kind,
        periodKey,
        archivedAt: Date.now(),
      };
      persist([...archives, entry]);
    },
    [archives, persist]
  );

  /** Restaure une période depuis les archives (la ré-affiche sur la page). */
  const restore = useCallback(
    (id: string) => persist(archives.filter((a) => a.id !== id)),
    [archives, persist]
  );

  /** Sets pour filtrage rapide côté rendu. */
  const archivedWeekKeys = useMemo(
    () =>
      new Set(archives.filter((a) => a.kind === "week").map((a) => a.periodKey)),
    [archives]
  );
  const archivedMonthKeys = useMemo(
    () =>
      new Set(
        archives.filter((a) => a.kind === "month").map((a) => a.periodKey)
      ),
    [archives]
  );

  return {
    archives,
    archivedWeekKeys,
    archivedMonthKeys,
    loading,
    archive,
    restore,
  };
}
