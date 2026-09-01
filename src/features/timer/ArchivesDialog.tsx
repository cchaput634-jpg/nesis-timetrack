import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArchiveRestore, Check, Archive as ArchiveIcon } from "lucide-react";
import type { ArchivedPeriod, MonthGroup, WeekGroup } from "@/types";
import { formatCompact } from "@/lib/time";

interface ArchivesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  archives: ArchivedPeriod[];
  /** Toutes les semaines (y compris celles archivées) pour retrouver
   *  les libellés et totaux à afficher dans la boîte. */
  allWeeks: WeekGroup[];
  /** Idem pour les mois. */
  allMonths: MonthGroup[];
  onRestore: (archiveId: string) => void;
}

/**
 * Liste les périodes (semaines et mois) actuellement archivées, avec un
 * bouton « Restaurer » par ligne pour les remettre en évidence sur la
 * page Timer.
 */
export function ArchivesDialog({
  open,
  onOpenChange,
  archives,
  allWeeks,
  allMonths,
  onRestore,
}: ArchivesDialogProps) {
  const weekArchives = archives.filter((a) => a.kind === "week");
  const monthArchives = archives.filter((a) => a.kind === "month");

  const weeksByKey = new Map(allWeeks.map((w) => [w.weekKey, w]));
  const monthsByKey = new Map(allMonths.map((m) => [m.monthKey, m]));

  const isEmpty = archives.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Archives</DialogTitle>
          <DialogDescription>
            Périodes retirées de la page Timer. Rien n'est supprimé — vous
            pouvez tout restaurer à volonté.
          </DialogDescription>
        </DialogHeader>

        {isEmpty ? (
          <div className="flex flex-col items-center gap-2 p-6 text-center text-muted-foreground">
            <ArchiveIcon className="h-7 w-7 opacity-40" />
            <p className="text-sm">Aucune période archivée pour l'instant.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {weekArchives.length > 0 && (
              <section>
                <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Semaines · {weekArchives.length}
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {weekArchives.map((a) => {
                    const w = weeksByKey.get(a.periodKey);
                    return (
                      <ArchiveRow
                        key={a.id}
                        title={w?.label ?? a.periodKey}
                        subtitle={
                          w
                            ? `${w.rangeLabel} · ${formatCompact(w.totalSec)}`
                            : "Aucune session pour cette période"
                        }
                        onRestore={() => onRestore(a.id)}
                      />
                    );
                  })}
                </ul>
              </section>
            )}

            {monthArchives.length > 0 && (
              <section>
                <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Mois · {monthArchives.length}
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {monthArchives.map((a) => {
                    const m = monthsByKey.get(a.periodKey);
                    return (
                      <ArchiveRow
                        key={a.id}
                        title={m?.label ?? a.periodKey}
                        subtitle={
                          m
                            ? `${m.sessionCount} session${m.sessionCount > 1 ? "s" : ""} · ${formatCompact(m.totalSec)}`
                            : "Aucune session pour cette période"
                        }
                        onRestore={() => onRestore(a.id)}
                      />
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        )}

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>
            <Check className="h-4 w-4" />
            Fermer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ArchiveRow({
  title,
  subtitle,
  onRestore,
}: {
  title: string;
  subtitle: string;
  onRestore: () => void;
}) {
  return (
    <li className="flex items-center gap-3 rounded-lg border bg-background p-3">
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium capitalize">{title}</div>
        <div className="truncate text-xs text-muted-foreground">
          {subtitle}
        </div>
      </div>
      <Button size="sm" variant="outline" onClick={onRestore}>
        <ArchiveRestore className="h-4 w-4" />
        Restaurer
      </Button>
    </li>
  );
}
