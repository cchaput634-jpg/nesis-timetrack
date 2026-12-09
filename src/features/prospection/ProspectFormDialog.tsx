import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ProspectDraft } from "@/hooks/useProspects";
import {
  PROSPECT_CHANNEL_META,
  PROSPECT_SIGNAL_META,
  PROSPECT_STATUS_META,
  PROSPECT_TRACK_META,
  type Prospect,
  type ProspectChannel,
  type ProspectSignalType,
  type ProspectStatus,
  type ProspectTrack,
} from "@/types";

interface ProspectFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prospect?: Prospect;
  onSubmit: (values: ProspectDraft) => void;
}

const EMPTY_DRAFT: ProspectDraft = {
  firstName: "",
  lastName: "",
  role: "",
  companyName: "",
  sector: "",
  companySize: "",
  location: "",
  companyLinkedinUrl: "",
  track: "admin_flexible",
  score: 8,
  signalType: "job_posting",
  signalDate: "",
  signalSummary: "",
  offerDescription: "",
  signalUrl: "",
  signalSource: "linkedin",
  recommendedChannel: "telephone",
  hookAngle: "",
  relevantProof: "",
  linkedinUrl: "",
  website: "",
  email: "",
  emailVerified: false,
  phone: "",
  phoneVerified: false,
  status: "a_contacter",
  archived: false,
  lastContactDate: null,
  nextFollowUpDate: null,
  notes: "",
  weekBatch: "",
};

const SELECT_CLASS =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

export function ProspectFormDialog({
  open,
  onOpenChange,
  prospect,
  onSubmit,
}: ProspectFormDialogProps) {
  const [form, setForm] = useState<ProspectDraft>(EMPTY_DRAFT);

  useEffect(() => {
    if (!open) return;
    if (prospect) {
      const { id: _id, createdAt: _c, updatedAt: _u, convertedProfileId: _p, ...rest } =
        prospect;
      setForm(rest);
    } else {
      setForm(EMPTY_DRAFT);
    }
  }, [open, prospect]);

  const set = <K extends keyof ProspectDraft>(key: K, value: ProspectDraft[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyName.trim()) return;
    onSubmit({
      ...form,
      companyName: form.companyName.trim(),
      score: Math.max(0, Math.min(10, Math.round(Number(form.score) || 0))),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {prospect ? "Modifier la fiche prospect" : "Nouveau prospect"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Entreprise & Piste */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Entreprise & Qualification
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pf-company">Entreprise *</Label>
                <Input
                  id="pf-company"
                  required
                  value={form.companyName}
                  onChange={(e) => set("companyName", e.target.value)}
                  placeholder="Ex. Atelier Martin BTP"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-sector">Secteur</Label>
                <Input
                  id="pf-sector"
                  value={form.sector}
                  onChange={(e) => set("sector", e.target.value)}
                  placeholder="BTP, E-commerce, Services…"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-size">Taille estimée</Label>
                <Input
                  id="pf-size"
                  value={form.companySize}
                  onChange={(e) => set("companySize", e.target.value)}
                  placeholder="Ex. 11-50 salariés"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-location">Ville / Région</Label>
                <Input
                  id="pf-location"
                  value={form.location}
                  onChange={(e) => set("location", e.target.value)}
                  placeholder="Ex. Nantes, France"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-track">Piste</Label>
                <select
                  id="pf-track"
                  className={SELECT_CLASS}
                  value={form.track}
                  onChange={(e) => set("track", e.target.value as ProspectTrack)}
                >
                  {(Object.keys(PROSPECT_TRACK_META) as ProspectTrack[]).map(
                    (t) => (
                      <option key={t} value={t}>
                        {PROSPECT_TRACK_META[t].label}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pf-score">Score (/10)</Label>
                  <Input
                    id="pf-score"
                    type="number"
                    min={0}
                    max={10}
                    value={form.score}
                    onChange={(e) => set("score", Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pf-channel">Canal</Label>
                  <select
                    id="pf-channel"
                    className={SELECT_CLASS}
                    value={form.recommendedChannel}
                    onChange={(e) =>
                      set(
                        "recommendedChannel",
                        e.target.value as ProspectChannel
                      )
                    }
                  >
                    {(
                      Object.keys(PROSPECT_CHANNEL_META) as ProspectChannel[]
                    ).map((ch) => (
                      <option key={ch} value={ch}>
                        {PROSPECT_CHANNEL_META[ch].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-website">Site web</Label>
                <Input
                  id="pf-website"
                  value={form.website}
                  onChange={(e) => set("website", e.target.value)}
                  placeholder="https://…"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-company-li">LinkedIn entreprise</Label>
                <Input
                  id="pf-company-li"
                  value={form.companyLinkedinUrl}
                  onChange={(e) => set("companyLinkedinUrl", e.target.value)}
                  placeholder="https://www.linkedin.com/company/…"
                />
              </div>
            </div>
          </div>

          {/* Décideur & Coordonnées */}
          <div className="space-y-3 border-t pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Décideur & Coordonnées
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pf-fn">Prénom</Label>
                <Input
                  id="pf-fn"
                  value={form.firstName}
                  onChange={(e) => set("firstName", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-ln">Nom</Label>
                <Input
                  id="pf-ln"
                  value={form.lastName}
                  onChange={(e) => set("lastName", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-role">Poste</Label>
                <Input
                  id="pf-role"
                  value={form.role}
                  onChange={(e) => set("role", e.target.value)}
                  placeholder="Gérant, COO, Resp. SAV…"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pf-phone">Téléphone</Label>
                <Input
                  id="pf-phone"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  placeholder="+33 6…"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-email">Email pro</Label>
                <Input
                  id="pf-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  placeholder="prenom@entreprise.fr"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-li">LinkedIn décideur</Label>
                <Input
                  id="pf-li"
                  value={form.linkedinUrl}
                  onChange={(e) => set("linkedinUrl", e.target.value)}
                  placeholder="https://www.linkedin.com/in/…"
                />
              </div>
            </div>
          </div>

          {/* Signal & Angle */}
          <div className="space-y-3 border-t pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Signal détecté & Accroche
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pf-sig-type">Type de signal</Label>
                <select
                  id="pf-sig-type"
                  className={SELECT_CLASS}
                  value={form.signalType}
                  onChange={(e) =>
                    set("signalType", e.target.value as ProspectSignalType)
                  }
                >
                  {(
                    Object.keys(PROSPECT_SIGNAL_META) as ProspectSignalType[]
                  ).map((st) => (
                    <option key={st} value={st}>
                      {PROSPECT_SIGNAL_META[st].label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-sig-date">Date du signal</Label>
                <Input
                  id="pf-sig-date"
                  type="date"
                  value={form.signalDate}
                  onChange={(e) => set("signalDate", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-status">Statut</Label>
                <select
                  id="pf-status"
                  className={SELECT_CLASS}
                  value={form.status}
                  onChange={(e) =>
                    set("status", e.target.value as ProspectStatus)
                  }
                >
                  {(
                    Object.keys(PROSPECT_STATUS_META).filter(
                      (st) => st !== "archive"
                    ) as ProspectStatus[]
                  ).map((st) => (
                      <option key={st} value={st}>
                        {PROSPECT_STATUS_META[st].label}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-sig-url">URL exacte du signal</Label>
              <Input
                id="pf-sig-url"
                value={form.signalUrl}
                onChange={(e) => set("signalUrl", e.target.value)}
                placeholder="https://www.linkedin.com/jobs/view/…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-sig-summary">Résumé du signal</Label>
              <Textarea
                id="pf-sig-summary"
                rows={2}
                value={form.signalSummary}
                onChange={(e) => set("signalSummary", e.target.value)}
                placeholder="Recrute une assistante administrative temps partiel…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-offer-desc">Descriptif de l&apos;offre</Label>
              <Textarea
                id="pf-offer-desc"
                rows={8}
                value={form.offerDescription}
                onChange={(e) => set("offerDescription", e.target.value)}
                placeholder="Missions détaillées, volume horaire, outils, contexte de l'offre…"
                className="min-h-[180px] resize-y"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pf-hook">Angle d&apos;accroche</Label>
                <Textarea
                  id="pf-hook"
                  rows={2}
                  value={form.hookAngle}
                  onChange={(e) => set("hookAngle", e.target.value)}
                  placeholder="Alternative flexible sans embauche…"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-proof">Preuve Nesis pertinente</Label>
                <Textarea
                  id="pf-proof"
                  rows={2}
                  value={form.relevantProof}
                  onChange={(e) => set("relevantProof", e.target.value)}
                  placeholder="99 % satisfaction, outil 80 résas/jour…"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Annuler
            </Button>
            <Button type="submit">
              {prospect ? "Enregistrer" : "Ajouter le prospect"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
