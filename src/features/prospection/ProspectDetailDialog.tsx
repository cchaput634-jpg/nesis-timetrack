import { useEffect, useState } from "react";
import {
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
  Sparkles,
  Trash2,
  UserPlus,
  Zap,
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
  "archive",
];

function scoreBadgeClass(score: number): string {
  if (score >= 8) return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (score >= 6) return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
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
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (prospect) setNotes(prospect.notes);
  }, [prospect?.id, prospect?.notes]);

  if (!prospect) return null;

  const trackMeta = PROSPECT_TRACK_META[prospect.track];
  const signalMeta = PROSPECT_SIGNAL_META[prospect.signalType];
  const channelMeta = PROSPECT_CHANNEL_META[prospect.recommendedChannel];
  const fullName = `${prospect.firstName} ${prospect.lastName}`.trim();
  const followUpDue = isFollowUpDue(prospect);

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
    if (status === "gagne" || status === "archive") {
      patch.nextFollowUpDate = null;
    }
    onUpdate(prospect.id, patch);
  };

  const saveNotesIfChanged = () => {
    if (notes !== prospect.notes) {
      onUpdate(prospect.id, { notes });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader className="pr-8">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                scoreBadgeClass(prospect.score)
              )}
            >
              {prospect.score}/10
            </span>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                trackMeta.badgeClass
              )}
            >
              {trackMeta.label}
            </span>
            <span className="rounded-full border bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              Canal conseillé : {channelMeta.label}
            </span>
          </div>
          <DialogTitle className="pt-1 text-xl">
            {prospect.companyName}
          </DialogTitle>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            {fullName && (
              <span className="font-medium text-foreground">{fullName}</span>
            )}
            {prospect.role && <span>· {prospect.role}</span>}
            {prospect.sector && <span>· {prospect.sector}</span>}
            {prospect.companySize && <span>· {prospect.companySize}</span>}
            {prospect.location && <span>· {prospect.location}</span>}
          </div>
        </DialogHeader>

        {/* Actions rapides multicanales */}
        <div className="flex flex-wrap items-center gap-2 border-y py-3">
          {prospect.phone && (
            <div className="inline-flex items-center">
              <Button asChild size="sm" variant="default" className="rounded-r-none">
                <a href={`tel:${prospect.phone}`}>
                  <Phone className="h-3.5 w-3.5" />
                  {prospect.phone}
                  {prospect.phoneVerified && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-200" />
                  )}
                </a>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-l-none border-l-0 px-2"
                onClick={() => copyText("phone", prospect.phone)}
                title="Copier le numéro"
              >
                {copiedField === "phone" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          )}

          {prospect.email && (
            <div className="inline-flex items-center">
              <Button asChild size="sm" variant="outline" className="rounded-r-none">
                <a href={`mailto:${prospect.email}`}>
                  <Mail className="h-3.5 w-3.5" />
                  {prospect.email}
                  {prospect.emailVerified && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                </a>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-l-none border-l-0 px-2"
                onClick={() => copyText("email", prospect.email)}
                title="Copier l'email"
              >
                {copiedField === "email" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          )}

          {prospect.linkedinUrl && (
            <Button asChild size="sm" variant="outline">
              <a
                href={prospect.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Linkedin className="h-3.5 w-3.5 text-sky-700" />
                Profil LinkedIn
              </a>
            </Button>
          )}

          {prospect.companyLinkedinUrl && (
            <Button asChild size="sm" variant="outline">
              <a
                href={prospect.companyLinkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Building2 className="h-3.5 w-3.5 text-sky-700" />
                Page entreprise
              </a>
            </Button>
          )}

          {prospect.website && (
            <Button asChild size="sm" variant="outline">
              <a
                href={prospect.website}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Globe className="h-3.5 w-3.5" />
                Site web
              </a>
            </Button>
          )}
        </div>

        {/* Signal détecté */}
        <div className="space-y-2 rounded-lg border bg-muted/30 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-600" />
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Signal détecté
              </span>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                  signalMeta.badgeClass
                )}
              >
                {signalMeta.label}
              </span>
              {prospect.signalDate && (
                <span className="text-xs text-muted-foreground">
                  · {prospect.signalDate}
                </span>
              )}
              {prospect.signalSource && (
                <span className="text-xs text-muted-foreground">
                  ({prospect.signalSource})
                </span>
              )}
            </div>
            {prospect.signalUrl && (
              <Button asChild size="sm" variant="secondary" className="h-7 text-xs">
                <a
                  href={prospect.signalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ouvrir le signal
                  <ExternalLink className="h-3 w-3" />
                </a>
              </Button>
            )}
          </div>
          <p className="whitespace-pre-wrap text-sm">
            {prospect.signalSummary || "Aucun résumé renseigné."}
          </p>
        </div>

        {/* Angle & Preuve Nesis */}
        {(prospect.hookAngle || prospect.relevantProof) && (
          <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                Angle d&apos;accroche & Preuve Nesis
              </span>
            </div>
            {prospect.hookAngle && (
              <p className="text-sm">
                <span className="font-medium">Accroche : </span>
                {prospect.hookAngle}
              </p>
            )}
            {prospect.relevantProof && (
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">Preuve : </span>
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
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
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
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={saveNotesIfChanged}
              placeholder="Résumé de l'appel, message envoyé, objections, prochaines étapes…"
            />
          </div>
        </div>

        {/* Pont vers profil client */}
        {(prospect.status === "gagne" ||
          prospect.status === "echange_booke" ||
          prospect.convertedProfileId) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5">
            <div className="text-sm">
              {prospect.convertedProfileId && convertedProfileExists ? (
                <>
                  <p className="font-medium text-emerald-900">
                    Profil client créé pour {prospect.companyName}
                  </p>
                  <p className="text-xs text-emerald-700">
                    Sa fiche Info client a été pré-remplie automatiquement.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-medium text-emerald-900">
                    {prospect.status === "gagne"
                      ? "Prospect signé ! Créer son espace client ?"
                      : "Prêt à convertir en profil client ?"}
                  </p>
                  <p className="text-xs text-emerald-700">
                    Crée le profil « {prospect.companyName} » dans le sélecteur
                    et pré-remplit sa fiche Info client.
                  </p>
                </>
              )}
            </div>
            {prospect.convertedProfileId && convertedProfileExists ? (
              <Button
                size="sm"
                variant="outline"
                className="border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100"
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
              <Button
                size="sm"
                className="bg-emerald-600 text-white hover:bg-emerald-700"
                onClick={() => onConvertToClient(prospect)}
              >
                <UserPlus className="h-4 w-4" />
                Convertir en client
              </Button>
            )}
          </div>
        )}

        {/* Pied de modale */}
        <div className="flex items-center justify-between border-t pt-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                saveNotesIfChanged();
                onEdit(prospect);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Modifier la fiche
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
              saveNotesIfChanged();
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
