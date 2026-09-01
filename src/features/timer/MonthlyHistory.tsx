import { CalendarDays, Archive as ArchiveIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatCompact } from "@/lib/time";
import type { Activity, MonthGroup } from "@/types";

/** Rendu par défaut d'une activité inconnue (ex. supprimée depuis). */
const UNKNOWN_META = { label: "(activité supprimée)", color: "hsl(0 0% 60%)" };

interface MonthlyHistoryProps {
  months: MonthGroup[];
  activitiesById: Map<string, Activity>;
  onArchive: (monthKey: string) => void;
}

/**
 * Vue haut niveau des heures effectuées, mois par mois.
 * Chaque mois montre le total, la barre de répartition par activité et
 * les libellés associés. Volontairement plus compacte que l'historique
 * hebdomadaire : pas d'accordéon, pas de sessions détaillées (celles-ci
 * sont dans l'historique hebdomadaire).
 */
export function MonthlyHistory({
  months,
  activitiesById,
  onArchive,
}: MonthlyHistoryProps) {
  if (months.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 p-8 text-center text-muted-foreground">
          <CalendarDays className="h-7 w-7 opacity-40" />
          <p className="text-sm">
            Le résumé par mois s'affichera dès que vous aurez enregistré des
            sessions.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {months.map((month) => (
        <MonthCard
          key={month.monthKey}
          month={month}
          activitiesById={activitiesById}
          onArchive={() => onArchive(month.monthKey)}
        />
      ))}
    </div>
  );
}

function MonthCard({
  month,
  activitiesById,
  onArchive,
}: {
  month: MonthGroup;
  activitiesById: Map<string, Activity>;
  onArchive: () => void;
}) {
  const entries = Object.entries(month.perActivitySec)
    .map(([id, sec]) => {
      const meta = activitiesById.get(id) ?? UNKNOWN_META;
      return {
        id,
        label: meta.label,
        color: meta.color,
        sec,
        pct: month.totalSec ? (sec / month.totalSec) * 100 : 0,
      };
    })
    .sort((a, b) => b.sec - a.sec);

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
        <div className="min-w-0">
          <div className="font-semibold capitalize">{month.label}</div>
          <div className="text-xs text-muted-foreground">
            {month.sessionCount} session{month.sessionCount > 1 ? "s" : ""}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onArchive}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Archiver ce mois"
            title="Archiver ce mois"
          >
            <ArchiveIcon className="h-4 w-4" />
          </button>
          <div className="text-right">
            <div className="tabular-nums text-lg font-bold">
              {formatCompact(month.totalSec)}
            </div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Total
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 pb-4 pt-3 sm:px-5">
        <div className="flex overflow-hidden rounded-full">
          {entries.map((e) => (
            <div
              key={e.id}
              className="h-2"
              style={{ width: `${e.pct}%`, backgroundColor: e.color }}
              title={`${e.label} · ${formatCompact(e.sec)}`}
            />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {entries.map((e) => (
            <span
              key={e.id}
              className="inline-flex items-center gap-1.5 text-muted-foreground"
            >
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: e.color }}
              />
              <span className="font-medium text-foreground">
                {formatCompact(e.sec)}
              </span>
              <span className="text-xs">{e.label}</span>
            </span>
          ))}
        </div>
      </div>
    </Card>
  );
}
