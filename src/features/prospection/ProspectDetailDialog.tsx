import { useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Linkedin,
  Mail,
  Pencil,
  Phone,
  Trash2,
  UserPlus,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  addDaysIsoDate,
  isFollowUpDue,
  todayIsoDate,
} from "@/lib/prospects";
import {
  PROSPECT_CHANNEL_META,
  PROSPECT_SIGNAL_META,
  PROSPECT_STATUS_META,
  PROSPECT_TRACK_META,
  type Prospect,
  type ProspectStatus,
} from "@/types";

interface ProspectDetailDialogProps {
  prospect: Prospect | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdate: (
    id: string,
    patch: Partial<Omit<Prospect, "id" | "createdAt">>
  ) => void;
  onEdit: (prospect: Prospect) => void;
  onDelete: (prospect: Prospect) => void;
  onConvertToClient: (prospect: Prospect) => void;
  onOpenConvertedProfile: (profileId: string) => void;
  convertedProfileExists: boolean;
}

const STATUS_OPTIONS: ProspectStatus[] = [
  "a_contacter",
  "contacte",
  "relance_1",
  "relance_2",
  "echange_booke",
  "gagne",
  "refus",
];

function scoreBoxClass(score: number): string {
  if (score >= 8) return "bg-primary/10 text-primary border-primary/25";
  if (score >= 6) return "bg-secondary text-foreground border-border";
  return "bg-muted text-muted-foreground border-border";
}

export function ProspectDetailDialog({
  prospect,
  open,
  onOpenChange,
  onUpdate,
  onEdit,
  onDelete,
  onConvertToClient,
  onOpenConvertedProfile,
  convertedProfileExists,
}: ProspectDetailDialogProps) {
  const [notes, setNotes] = useState("");
  const [offerDescription, setOfferDescription] = useState("");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (prospect) {
      setNotes(prospect.notes);
      setOfferDescription(prospect.offerDescription ?? "");
    }
  }, [prospect?.id, prospect?.notes, prospect?.offerDescription]);

  if (!prospect) return null;

  const trackMeta = PROSPECT_TRACK_META[prospect.track];
  const signalMeta = PROSPECT_SIGNAL_META[prospect.signalType];
  const channelMeta = PROSPECT_CHANNEL_META[prospect.recommendedChannel];
  const fullName = `${prospect.firstName} ${prospect.lastName}`.trim();
  const followUpDue = isFollowUpDue(prospect);
  const archived = Boolean(prospect.archived || prospect.status === "archive");

  const copyText = (field: string, value: string) => {
    if (!value) return;
    void navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const handleStatusChange = (status: ProspectStatus) => {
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
    onUpdate(prospect.id, patch);
  };

  const saveTextFieldsIfChanged = () => {
    const patch: Partial<Omit<Prospect, "id" | "createdAt">> = {};
    if (notes !== prospect.notes) patch.notes = notes;
    if (offerDescription !== (prospect.offerDescription ?? "")) {
      patch.offerDescription = offerDescription;
    }
    if (Object.keys(patch).length > 0) {
      onUpdate(prospect.id, patch);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl gap-5 p-6">
        {/* En-tête sobre DA Nesis */}
        <DialogHeader className="pr-8">
          <div className="flex items-start gap-3.5">
            <div
              className={cn(
                "flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border tabular-nums",
                scoreBoxClass(prospect.score)
              )}
            >
              <span className="text-lg font-bold leading-none">
                {prospect.score}
              </span>
              <span className="mt-0.5 text-[10px] opacity-70">/10</span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-primary">
                  {trackMeta.label}
                </span>
                <span className="text-muted-foreground">
                  · Canal conseillé : {channelMeta.label}
                </span>
                {archived && (
                  <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Archivé
                  </span>
                )}
              </div>
              <DialogTitle className="mt-0.5 text-xl tracking-tight">
                {prospect.companyName}
              </DialogTitle>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {fullName && (
                  <span className="font-medium text-foreground">
                    {fullName}
                  </span>
                )}
                {prospect.role && ` · ${prospect.role}`}
                {prospect.sector && ` · ${prospect.sector}`}
                {prospect.companySize && ` · ${prospect.companySize}`}
                {prospect.location && ` · ${prospect.location}`}
              </p>
            </div>
          </div>
        </DialogHeader>

        {/* Coordonnées directes — 2 colonnes aérées */}
        <div className="space-y-2.5 border-y py-4">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {prospect.phone && (
              <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2">
                <a
                  href={`tel:${prospect.phone}`}
                  className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground hover:text-primary"
                >
                  <Phone className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate">{prospect.phone}</span>
                  {prospect.phoneVerified && (
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-primary"
                      aria-label="Vérifié"
                    />
                  )}
                </a>
                <button
                  type="button"
                  onClick={() => copyText("phone", prospect.phone)}
                  className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                  title="Copier le numéro"
                >
                  {copiedField === "phone" ? (
                    <Check className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            )}

            {prospect.email && (
              <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2">
                <a
                  href={`mailto:${prospect.email}`}
                  className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground hover:text-primary"
                >
                  <Mail className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate">{prospect.email}</span>
                  {prospect.emailVerified && (
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-primary"
                      aria-label="Vérifié"
                    />
                  )}
                </a>
                <button
                  type="button"
                  onClick={() => copyText("email", prospect.email)}
                  className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                  title="Copier l'email"
                >
                  {copiedField === "email" ? (
                    <Check className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            )}
          </div>

          {(prospect.linkedinUrl ||
            prospect.companyLinkedinUrl ||
            prospect.website) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {prospect.linkedinUrl && (
                <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                  <a
                    href={prospect.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Linkedin className="h-3.5 w-3.5 text-primary" />
                    Profil LinkedIn
                  </a>
                </Button>
              )}
              {prospect.companyLinkedinUrl && (
                <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                  <a
                    href={prospect.companyLinkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                    Page entreprise
                  </a>
                </Button>
              )}
              {prospect.website && (
                <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                  <a
                    href={prospect.website}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                    Site web
                  </a>
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Bloc 1 : Pourquoi maintenant ? (Signal) */}
        <div className="space-y-2 rounded-xl border bg-muted/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold uppercase tracking-wide text-muted-foreground">
                Signal · {signalMeta.label}
              </span>
              {prospect.signalDate && (
                <span className="text-muted-foreground">
                  {prospect.signalDate}
                </span>
              )}
              {prospect.signalSource && (
                <span className="text-muted-foreground">
                  ({prospect.signalSource})
                </span>
              )}
            </div>
            {prospect.signalUrl && (
              <a
                href={prospect.signalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Voir le signal
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {prospect.signalSummary || "Aucun résumé renseigné."}
          </p>
        </div>

        {/* Bloc 1 bis : Descriptif de l'offre */}
        <div className="space-y-1.5">
          <Label
            htmlFor="detail-offer-description"
            className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Descriptif de l&apos;offre
          </Label>
          <Textarea
            id="detail-offer-description"
            rows={10}
            value={offerDescription}
            onChange={(e) => setOfferDescription(e.target.value)}
            onBlur={saveTextFieldsIfChanged}
            placeholder="Détails de l'offre d'emploi ou du besoin identifié (missions, volume horaire, outils, profil recherché)…"
            className="min-h-[220px] resize-y bg-muted/20 text-sm leading-relaxed"
          />
        </div>

        {/* Bloc 2 : Comment l'aborder ? (Angle & Preuve Nesis) */}
        {(prospect.hookAngle || prospect.relevantProof) && (
          <div className="space-y-2.5 rounded-xl border border-primary/20 border-l-4 border-l-primary bg-accent/40 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-primary">
              Angle d&apos;accroche Nesis
            </div>
            {prospect.hookAngle && (
              <p className="text-sm leading-relaxed text-foreground">
                {prospect.hookAngle}
              </p>
            )}
            {prospect.relevantProof && (
              <p className="border-t border-primary/15 pt-2 text-xs leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">
                  Preuve à citer :{" "}
                </span>
                {prospect.relevantProof}
              </p>
            )}
          </div>
        )}

        {/* Suivi d'outreach */}
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="detail-status">Statut</Label>
              <select
                id="detail-status"
                value={prospect.status}
                onChange={(e) =>
                  handleStatusChange(e.target.value as ProspectStatus)
                }
                className={cn(
                  "flex h-9 w-full rounded-md border px-3 py-1 text-sm font-medium shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  PROSPECT_STATUS_META[prospect.status].badgeClass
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
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="detail-last-contact">Dernier contact</Label>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate(prospect.id, { lastContactDate: todayIsoDate() })
                  }
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  Aujourd&apos;hui
                </button>
              </div>
              <Input
                id="detail-last-contact"
                type="date"
                value={prospect.lastContactDate ?? ""}
                onChange={(e) =>
                  onUpdate(prospect.id, {
                    lastContactDate: e.target.value || null,
                  })
                }
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="detail-next-followup"
                  className={cn(followUpDue && "text-amber-700")}
                >
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    Prochaine relance
                  </span>
                </Label>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(prospect.id, {
                        nextFollowUpDate: addDaysIsoDate(3),
                      })
                    }
                    className="font-medium text-primary hover:underline"
                  >
                    +3j
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(prospect.id, {
                        nextFollowUpDate: addDaysIsoDate(7),
                      })
                    }
                    className="font-medium text-primary hover:underline"
                  >
                    +7j
                  </button>
                  {prospect.nextFollowUpDate && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate(prospect.id, { nextFollowUpDate: null })
                      }
                      className="text-muted-foreground hover:text-foreground"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
              <Input
                id="detail-next-followup"
                type="date"
                value={prospect.nextFollowUpDate ?? ""}
                onChange={(e) =>
                  onUpdate(prospect.id, {
                    nextFollowUpDate: e.target.value || null,
                  })
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="detail-notes">Notes d&apos;échange</Label>
            <Textarea
              id="detail-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={saveTextFieldsIfChanged}
              placeholder="Résumé de l'appel, message envoyé, objections, prochaines étapes…"
            />
          </div>
        </div>

        {/* Pont vers profil client */}
        {(prospect.status === "gagne" ||
          prospect.status === "echange_booke" ||
          prospect.convertedProfileId) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-accent/50 p-3.5">
            <div className="text-sm">
              {prospect.convertedProfileId && convertedProfileExists ? (
                <>
                  <p className="font-medium text-foreground">
                    Profil client créé pour {prospect.companyName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Sa fiche Info client a été pré-remplie automatiquement.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-medium text-foreground">
                    {prospect.status === "gagne"
                      ? "Prospect signé — créer son espace client ?"
                      : "Prêt à convertir en profil client ?"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Crée le profil « {prospect.companyName} » et pré-remplit sa
                    fiche Info client.
                  </p>
                </>
              )}
            </div>
            {prospect.convertedProfileId && convertedProfileExists ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (prospect.convertedProfileId) {
                    onOpenConvertedProfile(prospect.convertedProfileId);
                    onOpenChange(false);
                  }
                }}
              >
                Ouvrir le profil client
              </Button>
            ) : (
              <Button size="sm" onClick={() => onConvertToClient(prospect)}>
                <UserPlus className="h-4 w-4" />
                Convertir en client
              </Button>
            )}
          </div>
        )}

        {/* Pied de modale */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                saveTextFieldsIfChanged();
                onEdit(prospect);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Modifier
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                saveTextFieldsIfChanged();
                const nextArchived = !archived;
                onUpdate(prospect.id, {
                  archived: nextArchived,
                  ...(nextArchived
                    ? { nextFollowUpDate: null }
                    : prospect.status === "archive"
                      ? { status: "a_contacter" }
                      : {}),
                });
              }}
            >
              {archived ? (
                <>
                  <ArchiveRestore className="h-3.5 w-3.5" />
                  Désarchiver
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  Archiver
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-destructive"
              onClick={() => onDelete(prospect)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Supprimer
            </Button>
          </div>
          <Button
            type="button"
            onClick={() => {
              saveTextFieldsIfChanged();
              onOpenChange(false);
            }}
          >
            Fermer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
