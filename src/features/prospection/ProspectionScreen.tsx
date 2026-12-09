import { useMemo, useState } from "react";
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  Calendar,
  ExternalLink,
  Linkedin,
  Mail,
  Phone,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Upload,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { cn } from "@/lib/utils";
import { useProspects } from "@/hooks/useProspects";
import { useProfileContext } from "@/context/ProfileContext";
import { db } from "@/services/storage";
import { uid } from "@/lib/time";
import {
  addDaysIsoDate,
  isFollowUpDue,
  todayIsoDate,
} from "@/lib/prospects";
import { ProspectDetailDialog } from "./ProspectDetailDialog";
import { ProspectFormDialog } from "./ProspectFormDialog";
import { ProspectImportDialog } from "./ProspectImportDialog";
import {
  PROSPECT_SIGNAL_META,
  PROSPECT_STATUS_META,
  PROSPECT_TRACK_META,
  type ClientInfo,
  type Prospect,
  type ProspectStatus,
  type ProspectTrack,
} from "@/types";

interface ProspectionScreenProps {
  /** Callback appelé après conversion pour basculer sur le profil client créé. */
  onOpenClientProfile: (profileId: string) => void;
}

type SortMode = "score" | "recent" | "followup";

const STATUS_OPTIONS: ProspectStatus[] = [
  "a_contacter",
  "contacte",
  "relance_1",
  "relance_2",
  "echange_booke",
  "gagne",
  "refus",
];

function isProspectArchived(p: Prospect): boolean {
  return Boolean(p.archived || p.status === "archive");
}

function scoreBoxClass(score: number): string {
  if (score >= 8) return "bg-primary/10 text-primary border-primary/25";
  if (score >= 6) return "bg-secondary text-foreground border-border";
  return "bg-muted text-muted-foreground border-border";
}

export function ProspectionScreen({
  onOpenClientProfile,
}: ProspectionScreenProps) {
  const {
    prospects,
    refreshing,
    refresh,
    addProspect,
    updateProspect,
    deleteProspect,
    importProspects,
  } = useProspects();
  const { profiles, addProfile } = useProfileContext();

  const [query, setQuery] = useState("");
  const [trackFilter, setTrackFilter] = useState<"all" | ProspectTrack>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ProspectStatus>("all");
  const [onlyFollowUpsDue, setOnlyFollowUpsDue] = useState(false);
  const [hideArchived, setHideArchived] = useState(true);
  const [sortMode, setSortMode] = useState<SortMode>("score");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formDialog, setFormDialog] = useState<{
    open: boolean;
    prospect?: Prospect;
  }>({ open: false });
  const [importOpen, setImportOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Prospect | null>(null);

  const today = todayIsoDate();

  const stats = useMemo(() => {
    let toContact = 0;
    let followUpsDue = 0;
    let booked = 0;
    let active = 0;
    let archivedCount = 0;
    for (const p of prospects) {
      if (isProspectArchived(p)) {
        archivedCount++;
        continue;
      }
      if (p.status !== "refus") active++;
      if (p.status === "a_contacter") toContact++;
      if (p.status === "echange_booke") booked++;
      if (isFollowUpDue(p, today)) followUpsDue++;
    }
    return { toContact, followUpsDue, booked, active, archivedCount };
  }, [prospects, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = prospects.filter((p) => {
      if (hideArchived && isProspectArchived(p)) {
        return false;
      }
      if (trackFilter !== "all" && p.track !== trackFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (onlyFollowUpsDue && !isFollowUpDue(p, today)) return false;
      if (!q) return true;
      const haystack = [
        p.companyName,
        p.firstName,
        p.lastName,
        p.role,
        p.sector,
        p.location,
        p.signalSummary,
        p.hookAngle,
        p.notes,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortMode === "score") {
        if (b.score !== a.score) return b.score - a.score;
        return b.createdAt - a.createdAt;
      }
      if (sortMode === "followup") {
        const da = a.nextFollowUpDate ?? "9999-12-31";
        const dbDate = b.nextFollowUpDate ?? "9999-12-31";
        if (da !== dbDate) return da.localeCompare(dbDate);
        return b.score - a.score;
      }
      return b.createdAt - a.createdAt;
    });
  }, [
    prospects,
    query,
    trackFilter,
    statusFilter,
    onlyFollowUpsDue,
    hideArchived,
    sortMode,
    today,
  ]);

  const selectedProspect = useMemo(
    () => prospects.find((p) => p.id === selectedId) ?? null,
    [prospects, selectedId]
  );

  const handleQuickStatus = (prospect: Prospect, status: ProspectStatus) => {
    const patch: Partial<Omit<Prospect, "id" | "createdAt">> = { status };
    if (
      (status === "contacte" ||
        status === "relance_1" ||
        status === "relance_2") &&
      !prospect.lastContactDate
    ) {
      patch.lastContactDate = todayIsoDate();
    }
    if (status === "contacte" && !prospect.nextFollowUpDate) {
      patch.nextFollowUpDate = addDaysIsoDate(4);
    }
    if (status === "gagne" || status === "refus" || status === "archive") {
      patch.nextFollowUpDate = null;
    }
    updateProspect(prospect.id, patch);
  };

  /** Archive ou désarchive sans modifier le statut (ex. conserve « Refus »). */
  const handleToggleArchive = (prospect: Prospect) => {
    const nextArchived = !isProspectArchived(prospect);
    const patch: Partial<Omit<Prospect, "id" | "createdAt">> = {
      archived: nextArchived,
    };
    if (nextArchived) {
      patch.nextFollowUpDate = null;
    } else if (prospect.status === "archive") {
      patch.status = "a_contacter";
    }
    updateProspect(prospect.id, patch);
  };

  /** Crée un profil client + pré-remplit sa fiche Info client avec les infos du prospect. */
  const handleConvertToClient = (prospect: Prospect) => {
    const newProfile = addProfile(prospect.companyName);
    const now = Date.now();
    const noteLines = [
      prospect.sector ? `Secteur : ${prospect.sector}` : "",
      prospect.location ? `Localisation : ${prospect.location}` : "",
      prospect.website ? `Site : ${prospect.website}` : "",
      prospect.linkedinUrl ? `LinkedIn : ${prospect.linkedinUrl}` : "",
      prospect.signalSummary ? `Signal d'origine : ${prospect.signalSummary}` : "",
      prospect.notes ? `\nNotes de prospection :\n${prospect.notes}` : "",
    ].filter(Boolean);

    const initialClient: ClientInfo = {
      id: uid(),
      firstName: prospect.firstName,
      lastName: prospect.lastName,
      role: prospect.role,
      phone: prospect.phone,
      email: prospect.email,
      notes: noteLines.join("\n"),
      createdAt: now,
      updatedAt: now,
    };
    void db.saveClients(newProfile.id, [initialClient]);
    updateProspect(prospect.id, {
      status: "gagne",
      nextFollowUpDate: null,
      convertedProfileId: newProfile.id,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Bandeau indicateurs cliquables */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatChip
          label="À contacter"
          value={stats.toContact}
          active={statusFilter === "a_contacter" && !onlyFollowUpsDue}
          onClick={() => {
            setOnlyFollowUpsDue(false);
            setStatusFilter((prev) =>
              prev === "a_contacter" ? "all" : "a_contacter"
            );
          }}
        />
        <StatChip
          label="Relances dues"
          value={stats.followUpsDue}
          highlight={stats.followUpsDue > 0}
          active={onlyFollowUpsDue}
          onClick={() => {
            setStatusFilter("all");
            setOnlyFollowUpsDue((v) => !v);
          }}
        />
        <StatChip
          label="Échanges 20 min"
          value={stats.booked}
          active={statusFilter === "echange_booke" && !onlyFollowUpsDue}
          onClick={() => {
            setOnlyFollowUpsDue(false);
            setStatusFilter((prev) =>
              prev === "echange_booke" ? "all" : "echange_booke"
            );
          }}
        />
        <StatChip
          label="Fiches actives"
          value={stats.active}
          active={statusFilter === "all" && !onlyFollowUpsDue && trackFilter === "all"}
          onClick={() => {
            setOnlyFollowUpsDue(false);
            setStatusFilter("all");
            setTrackFilter("all");
          }}
        />
      </div>

      {/* Barre d'actions & recherche */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher entreprise, contact, ville, signal…"
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refresh()}
              disabled={refreshing}
              title="Récupérer les nouvelles fiches poussées par treg"
            >
              <RefreshCw
                className={cn("h-4 w-4", refreshing && "animate-spin")}
              />
              Actualiser
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setImportOpen(true)}
            >
              <Upload className="h-4 w-4" />
              Importer JSON
            </Button>
            <Button
              size="sm"
              onClick={() => setFormDialog({ open: true })}
            >
              <Plus className="h-4 w-4" />
              Nouveau prospect
            </Button>
          </div>
        </div>

        {/* Filtres secondaires */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filtrer par piste"
            value={trackFilter}
            onChange={(e) =>
              setTrackFilter(e.target.value as "all" | ProspectTrack)
            }
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs shadow-sm"
          >
            <option value="all">Toutes les pistes</option>
            <option value="admin_flexible">Piste A · Admin flexible</option>
            <option value="sav_process">Piste B · SAV & Process</option>
          </select>

          <select
            aria-label="Filtrer par statut"
            value={statusFilter}
            onChange={(e) => {
              setOnlyFollowUpsDue(false);
              setStatusFilter(e.target.value as "all" | ProspectStatus);
            }}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs shadow-sm"
          >
            <option value="all">Tous les statuts</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {PROSPECT_STATUS_META[st].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Trier par"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs shadow-sm"
          >
            <option value="score">Tri : Score décroissant</option>
            <option value="recent">Tri : Plus récents</option>
            <option value="followup">Tri : Prochaine relance</option>
          </select>

          <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground">
            <input
              type="checkbox"
              checked={hideArchived}
              onChange={(e) => setHideArchived(e.target.checked)}
              className="rounded border-input"
            />
            Masquer archivés
            {stats.archivedCount > 0 ? ` (${stats.archivedCount})` : ""}
          </label>
        </div>
      </div>

      {/* Liste des fiches */}
      {prospects.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-12 text-center">
            <Radar className="h-8 w-8 text-muted-foreground opacity-40" />
            <div className="space-y-1">
              <p className="font-medium">Aucune fiche prospect pour le moment</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Les fiches envoyées par{" "}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">treg</code>{" "}
                apparaîtront ici automatiquement. Vous pouvez aussi importer un
                JSON ou créer une fiche manuellement.
              </p>
            </div>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <Upload className="h-4 w-4" />
                Importer JSON
              </Button>
              <Button onClick={() => setFormDialog({ open: true })}>
                <Plus className="h-4 w-4" />
                Nouveau prospect
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Aucune fiche ne correspond aux filtres actifs.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((p) => {
            const trackMeta = PROSPECT_TRACK_META[p.track];
            const signalMeta = PROSPECT_SIGNAL_META[p.signalType];
            const statusMeta = PROSPECT_STATUS_META[p.status];
            const fullName = `${p.firstName} ${p.lastName}`.trim();
            const due = isFollowUpDue(p, today);
            const archived = isProspectArchived(p);

            return (
              <Card
                key={p.id}
                className={cn(
                  "transition-colors hover:border-primary/40",
                  due && "border-amber-300",
                  archived && "opacity-75 bg-muted/20"
                )}
              >
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                  {/* Zone cliquable → ouvre la fiche complète */}
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className="flex min-w-0 flex-1 items-start gap-3.5 text-left"
                  >
                    {/* Macaron Score Nesis */}
                    <div
                      className={cn(
                        "flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl border tabular-nums",
                        scoreBoxClass(p.score)
                      )}
                      title={`Score ${p.score}/10`}
                    >
                      <span className="text-base font-bold leading-none">
                        {p.score}
                      </span>
                      <span className="mt-0.5 text-[10px] opacity-70">/10</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-base font-semibold tracking-tight text-foreground">
                          {p.companyName}
                        </span>
                        {archived && (
                          <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                            Archivé
                          </span>
                        )}
                        {fullName && (
                          <span className="text-sm text-muted-foreground">
                            {fullName}
                            {p.role ? ` · ${p.role}` : ""}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span className="font-medium text-primary">
                          {trackMeta.shortLabel}
                        </span>
                        {p.sector && <span>· {p.sector}</span>}
                        {p.companySize && <span>· {p.companySize}</span>}
                        {p.location && <span>· {p.location}</span>}
                        {due && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 border border-amber-200">
                            <AlertCircle className="h-3 w-3" />
                            Relance {p.nextFollowUpDate}
                          </span>
                        )}
                        {!due &&
                          p.nextFollowUpDate &&
                          p.status !== "gagne" &&
                          p.status !== "refus" &&
                          p.status !== "archive" && (
                            <span className="inline-flex items-center gap-1">
                              · <Calendar className="h-3 w-3" />
                              {p.nextFollowUpDate}
                            </span>
                          )}
                      </div>

                      {p.signalSummary && (
                        <p className="mt-2 line-clamp-1 border-l-2 border-primary/40 pl-2.5 text-xs text-foreground/80">
                          <span className="font-medium text-muted-foreground">
                            {signalMeta.label} :{" "}
                          </span>
                          {p.signalSummary}
                        </p>
                      )}
                    </div>
                  </button>

                  {/* Colonne droite : statut inline + liens essentiels */}
                  <div className="flex shrink-0 flex-row items-center justify-between gap-2 sm:flex-col sm:items-end">
                    <select
                      aria-label={`Statut de ${p.companyName}`}
                      value={p.status}
                      onChange={(e) =>
                        handleQuickStatus(p, e.target.value as ProspectStatus)
                      }
                      className={cn(
                        "h-7 rounded-full border px-2.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-ring",
                        statusMeta.badgeClass
                      )}
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option
                          key={st}
                          value={st}
                          className="bg-background text-foreground"
                        >
                          {PROSPECT_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1">
                      {p.phone && (
                        <a
                          href={`tel:${p.phone}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border text-muted-foreground hover:border-primary/40 hover:bg-accent hover:text-primary"
                          title={`Appeler ${p.phone}`}
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {p.email && (
                        <a
                          href={`mailto:${p.email}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border text-muted-foreground hover:border-primary/40 hover:bg-accent hover:text-primary"
                          title={`Écrire à ${p.email}`}
                        >
                          <Mail className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {p.linkedinUrl && (
                        <a
                          href={p.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border text-muted-foreground hover:border-primary/40 hover:bg-accent hover:text-primary"
                          title="Ouvrir le profil LinkedIn"
                        >
                          <Linkedin className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {p.signalUrl && (
                        <a
                          href={p.signalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border text-muted-foreground hover:border-primary/40 hover:bg-accent hover:text-primary"
                          title="Voir le signal d'origine"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(p)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border text-muted-foreground hover:border-primary/40 hover:bg-accent hover:text-primary"
                        title={
                          archived
                            ? "Désarchiver la fiche"
                            : "Archiver la fiche (conserve le statut)"
                        }
                        aria-label={
                          archived
                            ? "Désarchiver la fiche"
                            : "Archiver la fiche"
                        }
                      >
                        {archived ? (
                          <ArchiveRestore className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modale de détail */}
      <ProspectDetailDialog
        prospect={selectedProspect}
        open={selectedProspect !== null}
        onOpenChange={(o) => !o && setSelectedId(null)}
        onUpdate={updateProspect}
        onEdit={(p) => {
          setSelectedId(null);
          setFormDialog({ open: true, prospect: p });
        }}
        onDelete={(p) => {
          setSelectedId(null);
          setToDelete(p);
        }}
        onConvertToClient={handleConvertToClient}
        onOpenConvertedProfile={onOpenClientProfile}
        convertedProfileExists={
          !!selectedProspect?.convertedProfileId &&
          profiles.some((pr) => pr.id === selectedProspect.convertedProfileId)
        }
      />

      {/* Création / édition manuelle */}
      <ProspectFormDialog
        open={formDialog.open}
        onOpenChange={(o) => setFormDialog((prev) => ({ ...prev, open: o }))}
        prospect={formDialog.prospect}
        onSubmit={(values) => {
          if (formDialog.prospect) {
            updateProspect(formDialog.prospect.id, values);
          } else {
            addProspect(values);
          }
        }}
      />

      {/* Import JSON + info API treg */}
      <ProspectImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImport={importProspects}
      />

      {/* Confirmation suppression */}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Supprimer cette fiche prospect ?"
        description={
          toDelete
            ? `La fiche « ${toDelete.companyName} » sera définitivement supprimée.`
            : undefined
        }
        onConfirm={() => toDelete && deleteProspect(toDelete.id)}
      />
    </div>
  );
}

function StatChip({
  label,
  value,
  active,
  highlight,
  onClick,
}: {
  label: string;
  value: number;
  active?: boolean;
  highlight?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-start rounded-lg border bg-background px-3.5 py-2.5 text-left transition-colors hover:bg-accent/50",
        active && "border-primary ring-1 ring-primary",
        highlight && !active && "border-amber-300 bg-amber-50/40"
      )}
    >
      <span className="text-[11px] font-medium text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          "mt-0.5 text-xl font-bold tracking-tight",
          highlight && "text-amber-700"
        )}
      >
        {value}
      </span>
    </button>
  );
}
