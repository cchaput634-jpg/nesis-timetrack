/**
 * Modèle de données de l'application.
 *
 * Toutes les données métier (activités, sessions, notes, entreprises,
 * interlocuteurs) sont **scopées par profil client** : chaque profil a
 * son propre espace 100 % isolé.
 */

/* ------------------------------------------------------------------ */
/* Profils clients                                                     */
/* ------------------------------------------------------------------ */

/** Un profil client : cloisonne toutes les données de l'app. */
export interface ClientProfile {
  id: string;
  name: string;
  /** Couleur d'identification dans le sélecteur (optionnel, une du palette). */
  color: string;
  createdAt: number;
  updatedAt: number;
}

/* ------------------------------------------------------------------ */
/* Suivi de temps                                                      */
/* ------------------------------------------------------------------ */

/** Une activité chronométrée personnalisable (SAV, Démarchage, ou toute
 *  autre mission ajoutée par l'utilisateur). */
export interface Activity {
  id: string;
  label: string;
  /** Couleur (CSS) associée à l'activité dans les graphes et badges. */
  color: string;
  createdAt: number;
  updatedAt: number;
}

/** Une session de travail chronométrée puis enregistrée.
 *  `activity` référence l'`Activity.id` — laissé en `string` pour rester
 *  robuste si l'activité est renommée ou supprimée par la suite. */
export interface Session {
  id: string;
  activity: string;
  /** Horodatage de démarrage (epoch ms) — sert au regroupement hebdomadaire. */
  startedAt: number;
  /** Durée totale de la session en secondes. */
  durationSec: number;
}

/** Palette de couleurs proposée à l'utilisateur lors de la création/édition
 *  d'une activité (teal de marque en premier, puis complémentaires). */
export const ACTIVITY_COLOR_PALETTE = [
  "hsl(182 66% 37%)", // teal (marque)
  "hsl(195 22% 30%)", // charcoal
  "hsl(221 83% 53%)", // bleu
  "hsl(160 84% 39%)", // vert
  "hsl(45 93% 47%)",  // ambre
  "hsl(24 90% 50%)",  // orange
  "hsl(346 84% 55%)", // rose
  "hsl(280 65% 55%)", // violet
] as const;

/**
 * Sessions agrégées par semaine ISO.
 * Objet dérivé (calculé à la volée), jamais persisté tel quel.
 */
export interface WeekGroup {
  /** Clé stable et triable, ex. "2026-W27". */
  weekKey: string;
  weekNumber: number;
  year: number;
  /** Libellé lisible, ex. "Semaine 27 · 2026". */
  label: string;
  /** Bornes de la semaine (pour affichage). */
  rangeLabel: string;
  totalSec: number;
  /** Total de secondes par id d'activité (dynamique, dépend des activités
   *  utilisées cette semaine). */
  perActivitySec: Record<string, number>;
  sessions: Session[];
}

/* ------------------------------------------------------------------ */
/* Tâches (to-do)                                                      */
/* ------------------------------------------------------------------ */

/** Un élément à faire, regroupé par catégorie libre, avec état terminé
 *  et marqueur d'urgence. Isolé par profil client. */
export interface Task {
  id: string;
  title: string;
  /** Catégorie libre (ex. "Facturation", "Suivi client"). Vide =
   *  affiché sous « Sans catégorie ». */
  category: string;
  urgent: boolean;
  done: boolean;
  createdAt: number;
  /** Horodatage de complétion (utile pour trier les tâches faites,
   *  ou pour un futur historique). null tant que non cochée. */
  doneAt: number | null;
  updatedAt: number;
}

/** Une période (semaine ou mois) mise de côté par l'utilisateur : elle
 *  n'apparaît plus dans les listes de la page Timer mais reste accessible
 *  via la boîte « Archives ». Aucune donnée n'est perdue. */
export interface ArchivedPeriod {
  id: string;
  /** 'week' → periodKey format `2026-W35` (WeekGroup.weekKey).
   *  'month' → periodKey format `2026-08` (MonthGroup.monthKey). */
  kind: "week" | "month";
  periodKey: string;
  archivedAt: number;
}

/** Sessions agrégées par mois calendaire. Vue haut niveau du temps passé. */
export interface MonthGroup {
  /** Clé stable et triable, ex. "2026-07". */
  monthKey: string;
  /** 1-12. */
  monthNumber: number;
  year: number;
  /** Libellé lisible, ex. "juillet 2026". */
  label: string;
  totalSec: number;
  /** Total de secondes par id d'activité. */
  perActivitySec: Record<string, number>;
  sessionCount: number;
}

/* ------------------------------------------------------------------ */
/* CRM — Démarchage                                                    */
/* ------------------------------------------------------------------ */

/** Statut du lead dans le pipeline de démarchage. */
export type LeadStatus =
  | "nouveau"
  | "a_relancer"
  | "en_discussion"
  | "gagne"
  | "perdu";

/** Un contact rattaché à une entreprise. */
export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  /** Date de dernier contact (ISO "YYYY-MM-DD") ou null si jamais contacté. */
  lastContactDate: string | null;
  /** Notes / historique spécifiques à ce contact. */
  notes: string;
}

/** Une entreprise démarchée, avec un ou plusieurs contacts. */
export interface Company {
  id: string;
  name: string;
  sector: string;
  status: LeadStatus;
  /** Notes globales sur l'entreprise. */
  notes: string;
  contacts: Contact[];
  createdAt: number;
}

/** Métadonnées d'affichage pour chaque statut de lead. */
export const LEAD_STATUS_META: Record<
  LeadStatus,
  { label: string; badgeClass: string }
> = {
  nouveau: {
    label: "Nouveau",
    badgeClass: "bg-blue-100 text-blue-700 border-blue-200",
  },
  a_relancer: {
    label: "À relancer",
    badgeClass: "bg-amber-100 text-amber-700 border-amber-200",
  },
  en_discussion: {
    label: "En discussion",
    badgeClass: "bg-violet-100 text-violet-700 border-violet-200",
  },
  gagne: {
    label: "Gagné",
    badgeClass: "bg-emerald-100 text-emerald-700 border-emerald-200",
  },
  perdu: {
    label: "Perdu",
    badgeClass: "bg-rose-100 text-rose-700 border-rose-200",
  },
};

/* ------------------------------------------------------------------ */
/* Notes & cahiers                                                     */
/* ------------------------------------------------------------------ */

/**
 * Un cahier de notes : un espace nommé regroupant des notes du même thème.
 * Créé librement par l'utilisateur (ex. « SAV », « Démarchage »,
 * « Réunions », « Idées », etc.). Isolé par profil client.
 */
export interface Notebook {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

/** Ids stables des deux cahiers seedés par défaut pour un nouveau profil,
 *  et correspondant à la valeur historique du champ `category` des notes
 *  Maddyness pré-existantes. */
export const DEFAULT_NOTEBOOK_IDS = {
  sav: "sav",
  demarchage: "demarchage",
} as const;

/**
 * Une note libre : titre + contenu riche (HTML simple, gras/souligné/rouge).
 * Rattachée à un cahier via `category` (id du Notebook).
 *
 * Note historique : le champ s'appelle `category` par compatibilité avec
 * les données existantes en D1 (colonne SQL portant ce nom). Sémantiquement
 * il s'agit désormais d'un `Notebook.id`.
 */
export interface Note {
  id: string;
  /** ID du cahier de rattachement (== ancien Notebook.id, ex. "sav"). */
  category: string;
  title: string;
  /** Contenu HTML restreint (gras, souligné, sauts de ligne). */
  contentHtml: string;
  /** Nom de groupe libre (vide = « Sans groupe »). Optionnel pour les
   *  anciennes notes créées avant l'ajout de cette fonctionnalité. */
  groupName?: string;
  /** Position manuelle dans le groupe (croissant). Optionnel : fallback
   *  sur `-updatedAt` pour les notes antérieures. */
  sortOrder?: number;
  createdAt: number;
  updatedAt: number;
}

/* ------------------------------------------------------------------ */
/* Info client                                                         */
/* ------------------------------------------------------------------ */

/** Fiche d'informations d'un client (indépendante du CRM entreprises). */
export interface ClientInfo {
  id: string;
  firstName: string;
  lastName: string;
  /** Poste / fonction. */
  role: string;
  phone: string;
  email: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

/* ------------------------------------------------------------------ */
/* Prospection Nesis (globale, hors profils clients)                   */
/* ------------------------------------------------------------------ */

export type ProspectTrack = "admin_flexible" | "sav_process";

export type ProspectSignalType =
  | "job_posting"
  | "linkedin_post"
  | "negative_review"
  | "growth"
  | "other";

export type ProspectChannel = "telephone" | "linkedin" | "email";

export type ProspectStatus =
  | "a_contacter"
  | "contacte"
  | "relance_1"
  | "relance_2"
  | "echange_booke"
  | "gagne"
  | "refus"
  | "archive";

/** Fiche prospect issue du système de prospection signal-based (treg)
 *  ou saisie manuellement. Globale à Nesis (non scopée par profil client). */
export interface Prospect {
  id: string;
  firstName: string;
  lastName: string;
  role: string;
  companyName: string;
  sector: string;
  companySize: string;
  location: string;
  companyLinkedinUrl: string;
  track: ProspectTrack;
  score: number;
  signalType: ProspectSignalType;
  signalDate: string;
  signalSummary: string;
  offerDescription: string;
  signalUrl: string;
  signalSource: string;
  recommendedChannel: ProspectChannel;
  hookAngle: string;
  relevantProof: string;
  linkedinUrl: string;
  website: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  phoneVerified: boolean;
  status: ProspectStatus;
  /** Fiche archivée (masquée de la liste active) tout en conservant son statut (ex. Refus, Gagné). */
  archived?: boolean;
  lastContactDate: string | null;
  nextFollowUpDate: string | null;
  notes: string;
  weekBatch: string;
  /** Si converti en profil client, stocke l'id du ClientProfile créé. */
  convertedProfileId: string | null;
  createdAt: number;
  updatedAt: number;
}

export const PROSPECT_TRACK_META: Record<
  ProspectTrack,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  admin_flexible: {
    label: "Piste A · Admin flexible",
    shortLabel: "Admin flexible",
    badgeClass: "bg-accent text-accent-foreground border-primary/20",
  },
  sav_process: {
    label: "Piste B · SAV & Process",
    shortLabel: "SAV & Process",
    badgeClass: "bg-secondary text-secondary-foreground border-border",
  },
};

export const PROSPECT_SIGNAL_META: Record<
  ProspectSignalType,
  { label: string; badgeClass: string }
> = {
  job_posting: {
    label: "Offre d'emploi",
    badgeClass: "bg-muted text-foreground border-border",
  },
  linkedin_post: {
    label: "Post LinkedIn",
    badgeClass: "bg-muted text-foreground border-border",
  },
  negative_review: {
    label: "Avis client SAV",
    badgeClass: "bg-muted text-foreground border-border",
  },
  growth: {
    label: "Croissance",
    badgeClass: "bg-muted text-foreground border-border",
  },
  other: {
    label: "Autre signal",
    badgeClass: "bg-muted text-muted-foreground border-border",
  },
};

export const PROSPECT_CHANNEL_META: Record<
  ProspectChannel,
  { label: string }
> = {
  telephone: { label: "Téléphone" },
  linkedin: { label: "LinkedIn" },
  email: { label: "Email" },
};

export const PROSPECT_STATUS_META: Record<
  ProspectStatus,
  { label: string; badgeClass: string }
> = {
  a_contacter: {
    label: "À contacter",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
  },
  contacte: {
    label: "Contacté",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-300",
  },
  relance_1: {
    label: "Relance 1",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
  },
  relance_2: {
    label: "Relance 2",
    badgeClass: "bg-orange-200/80 text-orange-950 border-orange-400",
  },
  echange_booke: {
    label: "Échange 20 min",
    badgeClass: "bg-violet-100 text-violet-800 border-violet-300",
  },
  gagne: {
    label: "Gagné",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  refus: {
    label: "Refus",
    badgeClass: "bg-red-100 text-red-800 border-red-300",
  },
  archive: {
    label: "Archivé",
    badgeClass: "bg-slate-100 text-slate-500 border-slate-200",
  },
};
