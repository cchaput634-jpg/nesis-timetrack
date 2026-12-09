import { uid } from "@/lib/time";
import type {
  Prospect,
  ProspectChannel,
  ProspectSignalType,
  ProspectStatus,
  ProspectTrack,
} from "@/types";

function str(...vals: unknown[]): string {
  for (const v of vals) {
    if (typeof v === "string" && v.trim() !== "") return v.trim();
  }
  return "";
}

function optStr(...vals: unknown[]): string | null {
  for (const v of vals) {
    if (typeof v === "string" && v.trim() !== "") return v.trim();
  }
  return null;
}

function normalizeTrack(raw: unknown): ProspectTrack {
  const v = String(raw ?? "").trim().toLowerCase();
  if (v === "sav_process" || v === "piste_b" || v === "sav") return "sav_process";
  return "admin_flexible";
}

function normalizeSignalType(raw: unknown): ProspectSignalType {
  const v = String(raw ?? "").trim().toLowerCase();
  if (v === "job_posting" || v === "offre_emploi") return "job_posting";
  if (v === "linkedin_post" || v === "post_linkedin") return "linkedin_post";
  if (v === "negative_review" || v === "avis_sav") return "negative_review";
  if (v === "growth" || v === "croissance") return "growth";
  return "other";
}

function normalizeChannel(raw: unknown): ProspectChannel {
  const v = String(raw ?? "").trim().toLowerCase();
  if (v === "telephone" || v === "phone" || v === "tel") return "telephone";
  if (v === "email" || v === "mail") return "email";
  return "linkedin";
}

function normalizeStatus(raw: unknown): ProspectStatus {
  const v = String(raw ?? "").trim().toLowerCase();
  const allowed: ProspectStatus[] = [
    "a_contacter",
    "contacte",
    "relance_1",
    "relance_2",
    "echange_booke",
    "gagne",
    "refus",
    "archive",
  ];
  return (allowed as string[]).includes(v) ? (v as ProspectStatus) : "a_contacter";
}

function parseTimestamp(raw: unknown, fallback: number): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

/**
 * Normalise un objet JSON brut (format imbriqué treg OU format plat interne)
 * en un objet `Prospect` valide. Retourne `null` si le nom d'entreprise manque.
 */
export function normalizeProspectInput(raw: unknown): Prospect | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const company =
    obj.company && typeof obj.company === "object"
      ? (obj.company as Record<string, unknown>)
      : {};
  const contact =
    obj.contact && typeof obj.contact === "object"
      ? (obj.contact as Record<string, unknown>)
      : {};
  const signal =
    obj.signal && typeof obj.signal === "object"
      ? (obj.signal as Record<string, unknown>)
      : {};
  const outreach =
    obj.outreach && typeof obj.outreach === "object"
      ? (obj.outreach as Record<string, unknown>)
      : {};
  const crm =
    obj.crm && typeof obj.crm === "object"
      ? (obj.crm as Record<string, unknown>)
      : {};

  const companyName = str(obj.companyName, company.name);
  if (!companyName) return null;

  const now = Date.now();
  const scoreNum = Number(obj.score);
  const score = Number.isFinite(scoreNum)
    ? Math.max(0, Math.min(10, Math.round(scoreNum)))
    : 7;

  return {
    id: str(obj.id) || uid(),
    firstName: str(obj.firstName, contact.first_name, contact.firstName),
    lastName: str(obj.lastName, contact.last_name, contact.lastName),
    role: str(obj.role, contact.role),
    companyName,
    sector: str(obj.sector, company.industry, company.sector),
    companySize: str(obj.companySize, company.size_estimate, company.size),
    location: str(obj.location, company.city, company.location),
    companyLinkedinUrl: str(
      obj.companyLinkedinUrl,
      company.linkedin_url,
      company.linkedinUrl
    ),
    track: normalizeTrack(obj.track),
    score,
    signalType: normalizeSignalType(obj.signalType ?? signal.type),
    signalDate: str(obj.signalDate, signal.date),
    signalSummary: str(obj.signalSummary, signal.summary),
    offerDescription: str(
      obj.offerDescription,
      obj.offer_description,
      signal.offer_description,
      signal.job_description,
      signal.description
    ),
    signalUrl: str(obj.signalUrl, signal.url),
    signalSource: str(obj.signalSource, signal.source),
    recommendedChannel: normalizeChannel(
      obj.recommendedChannel ??
        outreach.recommended_channel ??
        outreach.recommendedChannel
    ),
    hookAngle: str(
      obj.hookAngle,
      outreach.hook_angle,
      outreach.hookAngle,
      obj.suggestedAngle
    ),
    relevantProof: str(
      obj.relevantProof,
      outreach.relevant_proof,
      outreach.relevantProof
    ),
    linkedinUrl: str(obj.linkedinUrl, contact.linkedin_url, contact.linkedinUrl),
    website: str(obj.website, company.website),
    email: str(obj.email, contact.email),
    emailVerified: Boolean(obj.emailVerified ?? contact.email_verified ?? false),
    phone: str(obj.phone, contact.phone),
    phoneVerified: Boolean(obj.phoneVerified ?? contact.phone_verified ?? false),
    status: normalizeStatus(obj.status ?? crm.status),
    archived: Boolean(
      obj.archived ??
        crm.archived ??
        normalizeStatus(obj.status ?? crm.status) === "archive"
    ),
    lastContactDate: optStr(
      obj.lastContactDate,
      crm.first_contact_date,
      crm.last_contact_date
    ),
    nextFollowUpDate: optStr(
      obj.nextFollowUpDate,
      crm.next_followup_date,
      crm.nextFollowUpDate
    ),
    notes: str(obj.notes, crm.notes),
    weekBatch: str(obj.weekBatch, obj.week_batch),
    convertedProfileId: optStr(obj.convertedProfileId),
    createdAt: parseTimestamp(obj.createdAt ?? obj.created_at, now),
    updatedAt: parseTimestamp(obj.updatedAt, now),
  };
}

function normKey(v: string): string {
  return v.trim().toLowerCase().replace(/\/+$/, "");
}

/** Fusionne une liste de fiches entrantes avec l'existant en évitant les doublons. */
export function mergeProspects(
  existing: Prospect[],
  rawIncoming: unknown[]
): { next: Prospect[]; added: number; skipped: number } {
  const seenIds = new Set<string>();
  const seenLinkedin = new Set<string>();
  const seenSignal = new Set<string>();
  const seenIdentity = new Set<string>();

  const register = (p: Prospect) => {
    if (p.id) seenIds.add(normKey(p.id));
    if (p.linkedinUrl) seenLinkedin.add(normKey(p.linkedinUrl));
    if (p.signalUrl) seenSignal.add(normKey(p.signalUrl));
    const fullName = `${normKey(p.firstName)} ${normKey(p.lastName)}`.trim();
    seenIdentity.add(`${normKey(p.companyName)}::${fullName}`);
  };

  for (const p of existing) register(p);

  const additions: Prospect[] = [];
  let skipped = 0;

  for (const raw of rawIncoming) {
    const item = normalizeProspectInput(raw);
    if (!item) {
      skipped++;
      continue;
    }

    const idNorm = normKey(item.id);
    const li = normKey(item.linkedinUrl);
    const sig = normKey(item.signalUrl);
    const fullName = `${normKey(item.firstName)} ${normKey(item.lastName)}`.trim();
    const idKey = `${normKey(item.companyName)}::${fullName}`;

    if (
      (idNorm && seenIds.has(idNorm)) ||
      (li && seenLinkedin.has(li)) ||
      (sig && seenSignal.has(sig)) ||
      seenIdentity.has(idKey)
    ) {
      skipped++;
      continue;
    }

    register(item);
    additions.push(item);
  }

  return {
    next: [...additions, ...existing],
    added: additions.length,
    skipped,
  };
}

/** Date locale du jour au format YYYY-MM-DD. */
export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Ajoute `days` jours à la date du jour, format YYYY-MM-DD. */
export function addDaysIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Indique si la relance d'un prospect actif est due aujourd'hui ou en retard. */
export function isFollowUpDue(prospect: Prospect, today = todayIsoDate()): boolean {
  if (
    prospect.archived ||
    prospect.status === "gagne" ||
    prospect.status === "refus" ||
    prospect.status === "archive"
  ) {
    return false;
  }
  if (!prospect.nextFollowUpDate) return false;
  return prospect.nextFollowUpDate <= today;
}
