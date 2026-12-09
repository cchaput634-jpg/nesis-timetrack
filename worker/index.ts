/// <reference types="@cloudflare/workers-types" />
/**
 * Worker Cloudflare — API de persistance adossée à une base D1 (SQLite).
 *
 * Routes :
 *   GET  /api/profiles                       → liste tous les profils clients
 *   PUT  /api/profiles                       → remplace tous les profils
 *   GET  /api/{collection}?profile=<id>      → collection scopée par profil
 *   PUT  /api/{collection}?profile=<id>      → remplace la collection pour ce profil
 *
 * Les collections métier (`sessions`, `companies`, `notes`, `clients`,
 * `activities`) sont **cloisonnées par `profileId`**. Un PUT scopé
 * n'affecte QUE les lignes du profil demandé — les données des autres
 * profils sont intactes.
 */

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Secret optionnel (wrangler secret put PROSPECTS_API_KEY) pour sécuriser
   *  le push externe POST /api/prospects depuis treg. */
  PROSPECTS_API_KEY?: string;
}

/** Collections scopées par profil. */
const SCOPED_COLLECTIONS = [
  "sessions",
  "companies",
  "notes",
  "clients",
  "activities",
  "notebooks",
  "archives",
  "tasks",
] as const;
type ScopedCollection = (typeof SCOPED_COLLECTIONS)[number];

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

/** En-têtes CORS : permet au front (Pages ou dev local) d'appeler l'API. */
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,PUT,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-API-Key",
  "Access-Control-Max-Age": "86400",
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      if (request.method === "OPTIONS") {
        return new Response(null, { headers: CORS_HEADERS });
      }
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        return json({ error: String(err) }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};

/* ------------------------------------------------------------------ */
/* Routeur API                                                         */
/* ------------------------------------------------------------------ */

async function handleApi(
  request: Request,
  env: Env,
  url: URL
): Promise<Response> {
  const segment = url.pathname.split("/")[2];
  await ensureSchema(env);

  // Migration : rattache toutes les lignes orphelines (profileId='') au
  // profil demandé. Idempotent : appels suivants n'affectent aucune ligne.
  // Utilisé au premier lancement de la version « multi-profils » pour
  // préserver les données saisies avant l'introduction des profils.
  if (segment === "adopt-orphans") {
    if (request.method !== "POST") {
      return json({ error: "POST attendu" }, 405);
    }
    const profileId = url.searchParams.get("profile");
    if (!profileId) return json({ error: "profile requis" }, 400);
    const counts = await adoptOrphans(env, profileId);
    return json({ ok: true, adopted: counts });
  }

  // Profils : endpoint spécial, non scopé.
  if (segment === "profiles") {
    if (request.method === "GET") return json(await readProfiles(env));
    if (request.method === "PUT") {
      const items = (await request.json()) as unknown[];
      if (!Array.isArray(items)) return json({ error: "Tableau attendu" }, 400);
      await replaceProfiles(env, items);
      return json({ ok: true, count: items.length });
    }
    return json({ error: "Méthode non autorisée" }, 405);
  }

  // Prospection Nesis : endpoint global (externe aux profils clients).
  // GET / PUT utilisés par l'app ; POST utilisé pour le push direct depuis treg.
  if (segment === "prospects") {
    if (request.method === "GET") return json(await readProspects(env));
    if (request.method === "PUT") {
      const items = (await request.json()) as unknown[];
      if (!Array.isArray(items)) return json({ error: "Tableau attendu" }, 400);
      await replaceProspects(env, items);
      return json({ ok: true, count: items.length });
    }
    if (request.method === "POST") {
      if (env.PROSPECTS_API_KEY) {
        const auth = request.headers.get("Authorization") ?? "";
        const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
        const headerKey = request.headers.get("X-API-Key")?.trim() ?? "";
        const provided = bearer || headerKey;
        if (!provided || provided !== env.PROSPECTS_API_KEY) {
          return json({ error: "Clé API invalide ou manquante" }, 401);
        }
      }
      const body = (await request.json()) as unknown;
      const incoming = Array.isArray(body)
        ? body
        : body &&
            typeof body === "object" &&
            Array.isArray((body as { prospects?: unknown[] }).prospects)
          ? (body as { prospects: unknown[] }).prospects
          : body && typeof body === "object"
            ? [body]
            : null;
      if (!incoming) {
        return json(
          { error: "Objet prospect ou tableau de prospects attendu" },
          400
        );
      }
      const result = await ingestProspects(env, incoming);
      return json({ ok: true, ...result }, 201);
    }
    return json({ error: "Méthode non autorisée" }, 405);
  }

  if (!SCOPED_COLLECTIONS.includes(segment as ScopedCollection)) {
    return json({ error: "Collection inconnue" }, 404);
  }
  const collection = segment as ScopedCollection;

  const profileId = url.searchParams.get("profile");
  if (!profileId) {
    return json({ error: "Paramètre `profile` requis" }, 400);
  }

  if (request.method === "GET") {
    return json(await readCollection(env, collection, profileId));
  }

  if (request.method === "PUT") {
    const items = (await request.json()) as unknown[];
    if (!Array.isArray(items)) return json({ error: "Tableau attendu" }, 400);
    await replaceCollection(env, collection, profileId, items);
    return json({ ok: true, count: items.length });
  }

  return json({ error: "Méthode non autorisée" }, 405);
}

/* ------------------------------------------------------------------ */
/* Migration : rattache les lignes orphelines à un profil               */
/* ------------------------------------------------------------------ */

/** UPDATE ... SET profileId=? WHERE profileId='' sur chaque collection.
 *  Retourne le nombre de lignes affectées par table. */
async function adoptOrphans(
  env: Env,
  profileId: string
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const col of SCOPED_COLLECTIONS) {
    const res = await env.DB.prepare(
      `UPDATE ${col} SET profileId = ? WHERE profileId = '' OR profileId IS NULL`
    )
      .bind(profileId)
      .run();
    counts[col] = res.meta.changes ?? 0;
  }
  return counts;
}

/* ------------------------------------------------------------------ */
/* Profils (table dédiée, non scopée)                                  */
/* ------------------------------------------------------------------ */

async function readProfiles(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM profiles ORDER BY createdAt ASC`
  ).all<Record<string, unknown>>();
  return results;
}

async function replaceProfiles(env: Env, items: unknown[]): Promise<void> {
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(`DELETE FROM profiles`),
  ];
  for (const raw of items) {
    const item = raw as Record<string, unknown>;
    statements.push(
      env.DB.prepare(
        `INSERT INTO profiles (id, name, color, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(
        item.id,
        item.name,
        item.color,
        item.createdAt,
        item.updatedAt
      )
    );
  }
  await env.DB.batch(statements);
}

/* ------------------------------------------------------------------ */
/* Prospection Nesis (table globale, hors profils clients)             */
/* ------------------------------------------------------------------ */

async function readProspects(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM prospects ORDER BY createdAt DESC`
  ).all<Record<string, unknown>>();
  return results.map((row) => ({
    ...row,
    emailVerified: !!row.emailVerified,
    phoneVerified: !!row.phoneVerified,
    archived: !!row.archived,
  }));
}

function normalizeTrack(raw: unknown): string {
  const v = String(raw ?? "").trim().toLowerCase();
  if (v === "sav_process" || v === "piste_b" || v === "sav") return "sav_process";
  return "admin_flexible";
}

function normalizeSignalType(raw: unknown): string {
  const v = String(raw ?? "").trim().toLowerCase();
  if (v === "job_posting" || v === "offre_emploi") return "job_posting";
  if (v === "linkedin_post" || v === "post_linkedin") return "linkedin_post";
  if (v === "negative_review" || v === "avis_sav") return "negative_review";
  if (v === "growth" || v === "croissance") return "growth";
  return "other";
}

function normalizeChannel(raw: unknown): string {
  const v = String(raw ?? "").trim().toLowerCase();
  if (v === "telephone" || v === "phone" || v === "tel") return "telephone";
  if (v === "email" || v === "mail") return "email";
  return "linkedin";
}

function normalizeStatus(raw: unknown): string {
  const v = String(raw ?? "").trim().toLowerCase();
  const allowed = [
    "a_contacter",
    "contacte",
    "relance_1",
    "relance_2",
    "echange_booke",
    "gagne",
    "refus",
    "archive",
  ];
  return allowed.includes(v) ? v : "a_contacter";
}

function parseTimestamp(raw: unknown, fallback: number): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

/** Accepte indifféremment le format imbriqué treg ({ company, contact, signal, outreach, crm })
 *  et le format plat interne (companyName, firstName, ...). */
function normalizeIncomingProspect(
  raw: Record<string, unknown>
): Record<string, unknown> {
  const now = Date.now();
  const company =
    raw.company && typeof raw.company === "object"
      ? (raw.company as Record<string, unknown>)
      : {};
  const contact =
    raw.contact && typeof raw.contact === "object"
      ? (raw.contact as Record<string, unknown>)
      : {};
  const signal =
    raw.signal && typeof raw.signal === "object"
      ? (raw.signal as Record<string, unknown>)
      : {};
  const outreach =
    raw.outreach && typeof raw.outreach === "object"
      ? (raw.outreach as Record<string, unknown>)
      : {};
  const crm =
    raw.crm && typeof raw.crm === "object"
      ? (raw.crm as Record<string, unknown>)
      : {};

  const str = (...vals: unknown[]): string => {
    for (const v of vals) {
      if (typeof v === "string" && v.trim() !== "") return v.trim();
    }
    return "";
  };

  const optStr = (...vals: unknown[]): string | null => {
    for (const v of vals) {
      if (typeof v === "string" && v.trim() !== "") return v.trim();
    }
    return null;
  };

  const scoreNum = Number(raw.score);
  const score = Number.isFinite(scoreNum)
    ? Math.max(0, Math.min(10, Math.round(scoreNum)))
    : 7;

  return {
    id: str(raw.id) || crypto.randomUUID(),
    firstName: str(raw.firstName, contact.first_name, contact.firstName),
    lastName: str(raw.lastName, contact.last_name, contact.lastName),
    role: str(raw.role, contact.role),
    companyName: str(raw.companyName, company.name),
    sector: str(raw.sector, company.industry, company.sector),
    companySize: str(raw.companySize, company.size_estimate, company.size),
    location: str(raw.location, company.city, company.location),
    companyLinkedinUrl: str(
      raw.companyLinkedinUrl,
      company.linkedin_url,
      company.linkedinUrl
    ),
    track: normalizeTrack(raw.track),
    score,
    signalType: normalizeSignalType(raw.signalType ?? signal.type),
    signalDate: str(raw.signalDate, signal.date),
    signalSummary: str(raw.signalSummary, signal.summary),
    offerDescription: str(
      raw.offerDescription,
      raw.offer_description,
      signal.offer_description,
      signal.job_description,
      signal.description
    ),
    signalUrl: str(raw.signalUrl, signal.url),
    signalSource: str(raw.signalSource, signal.source),
    recommendedChannel: normalizeChannel(
      raw.recommendedChannel ?? outreach.recommended_channel ?? outreach.recommendedChannel
    ),
    hookAngle: str(
      raw.hookAngle,
      outreach.hook_angle,
      outreach.hookAngle,
      raw.suggestedAngle
    ),
    relevantProof: str(
      raw.relevantProof,
      outreach.relevant_proof,
      outreach.relevantProof
    ),
    linkedinUrl: str(raw.linkedinUrl, contact.linkedin_url, contact.linkedinUrl),
    website: str(raw.website, company.website),
    email: str(raw.email, contact.email),
    emailVerified: Boolean(raw.emailVerified ?? contact.email_verified ?? false),
    phone: str(raw.phone, contact.phone),
    phoneVerified: Boolean(raw.phoneVerified ?? contact.phone_verified ?? false),
    status: normalizeStatus(raw.status ?? crm.status),
    archived: Boolean(
      raw.archived ?? crm.archived ?? normalizeStatus(raw.status ?? crm.status) === "archive"
    ),
    lastContactDate: optStr(
      raw.lastContactDate,
      crm.first_contact_date,
      crm.last_contact_date
    ),
    nextFollowUpDate: optStr(
      raw.nextFollowUpDate,
      crm.next_followup_date,
      crm.nextFollowUpDate
    ),
    notes: str(raw.notes, crm.notes),
    weekBatch: str(raw.weekBatch, raw.week_batch),
    convertedProfileId: optStr(raw.convertedProfileId),
    createdAt: parseTimestamp(raw.createdAt ?? raw.created_at, now),
    updatedAt: parseTimestamp(raw.updatedAt, now),
  };
}

function prospectInsertStatement(
  env: Env,
  raw: Record<string, unknown>
): D1PreparedStatement {
  const item = normalizeIncomingProspect(raw);
  return env.DB.prepare(
    `INSERT INTO prospects (
      id, firstName, lastName, role, companyName, sector, companySize, location,
      companyLinkedinUrl, track, score, signalType, signalDate, signalSummary,
      offerDescription, signalUrl, signalSource, recommendedChannel, hookAngle,
      relevantProof, linkedinUrl, website, email, emailVerified, phone,
      phoneVerified, status, archived, lastContactDate, nextFollowUpDate, notes,
      weekBatch, convertedProfileId, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    item.id,
    item.firstName,
    item.lastName,
    item.role,
    item.companyName,
    item.sector,
    item.companySize,
    item.location,
    item.companyLinkedinUrl,
    item.track,
    item.score,
    item.signalType,
    item.signalDate,
    item.signalSummary,
    item.offerDescription,
    item.signalUrl,
    item.signalSource,
    item.recommendedChannel,
    item.hookAngle,
    item.relevantProof,
    item.linkedinUrl,
    item.website,
    item.email,
    item.emailVerified ? 1 : 0,
    item.phone,
    item.phoneVerified ? 1 : 0,
    item.status,
    item.archived ? 1 : 0,
    item.lastContactDate,
    item.nextFollowUpDate,
    item.notes,
    item.weekBatch,
    item.convertedProfileId,
    item.createdAt,
    item.updatedAt
  );
}

async function replaceProspects(env: Env, items: unknown[]): Promise<void> {
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(`DELETE FROM prospects`),
  ];
  for (const raw of items) {
    statements.push(prospectInsertStatement(env, raw as Record<string, unknown>));
  }
  await env.DB.batch(statements);
}

function normKey(v: unknown): string {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .replace(/\/+$/, "");
}

/** Insère les nouveaux prospects avec dédoublonnage (id, linkedinUrl, signalUrl, ou entreprise+nom). */
async function ingestProspects(
  env: Env,
  incoming: unknown[]
): Promise<{ created: number; skipped: number; ids: string[] }> {
  const existing = await readProspects(env);
  const seenIds = new Set<string>();
  const seenLinkedin = new Set<string>();
  const seenSignal = new Set<string>();
  const seenIdentity = new Set<string>();

  const register = (row: Record<string, unknown>) => {
    const id = normKey(row.id);
    if (id) seenIds.add(id);
    const li = normKey(row.linkedinUrl);
    if (li) seenLinkedin.add(li);
    const sig = normKey(row.signalUrl);
    if (sig) seenSignal.add(sig);
    const comp = normKey(row.companyName);
    const fullName = `${normKey(row.firstName)} ${normKey(row.lastName)}`.trim();
    if (comp) seenIdentity.add(`${comp}::${fullName}`);
  };

  for (const row of existing) register(row);

  const statements: D1PreparedStatement[] = [];
  const ids: string[] = [];
  let skipped = 0;

  for (const raw of incoming) {
    if (!raw || typeof raw !== "object") {
      skipped++;
      continue;
    }
    const item = normalizeIncomingProspect(raw as Record<string, unknown>);
    const companyName = String(item.companyName ?? "").trim();
    if (!companyName) {
      skipped++;
      continue;
    }

    const idNorm = normKey(item.id);
    const li = normKey(item.linkedinUrl);
    const sig = normKey(item.signalUrl);
    const comp = normKey(companyName);
    const fullName = `${normKey(item.firstName)} ${normKey(item.lastName)}`.trim();
    const idKey = `${comp}::${fullName}`;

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
    statements.push(prospectInsertStatement(env, item));
    ids.push(String(item.id));
  }

  if (statements.length > 0) {
    await env.DB.batch(statements);
  }
  return { created: ids.length, skipped, ids };
}

/* ------------------------------------------------------------------ */
/* Collections scopées                                                 */
/* ------------------------------------------------------------------ */

async function readCollection(
  env: Env,
  collection: ScopedCollection,
  profileId: string
) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM ${collection} WHERE profileId = ?`
  )
    .bind(profileId)
    .all<Record<string, unknown>>();

  if (collection === "companies") {
    return results.map((row) => ({
      ...row,
      contacts: JSON.parse((row.contacts as string) || "[]"),
    }));
  }
  // SQLite stocke les booleens en INTEGER (0/1) → on les remet en bool
  // pour rester conforme au type TS côté frontend.
  if (collection === "tasks") {
    return results.map((row) => ({
      ...row,
      urgent: !!row.urgent,
      done: !!row.done,
    }));
  }
  return results;
}

/** Remplace UNIQUEMENT les lignes du profil demandé. */
async function replaceCollection(
  env: Env,
  collection: ScopedCollection,
  profileId: string,
  items: unknown[]
): Promise<void> {
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(`DELETE FROM ${collection} WHERE profileId = ?`).bind(
      profileId
    ),
  ];

  for (const raw of items) {
    const item = raw as Record<string, unknown>;
    statements.push(insertStatement(env, collection, profileId, item));
  }

  await env.DB.batch(statements);
}

function insertStatement(
  env: Env,
  collection: ScopedCollection,
  profileId: string,
  item: Record<string, unknown>
): D1PreparedStatement {
  switch (collection) {
    case "sessions":
      return env.DB.prepare(
        `INSERT INTO sessions (id, profileId, activity, startedAt, durationSec)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(
        item.id,
        profileId,
        item.activity,
        item.startedAt,
        item.durationSec
      );

    case "companies":
      return env.DB.prepare(
        `INSERT INTO companies (id, profileId, name, sector, status, notes, contacts, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        item.id,
        profileId,
        item.name,
        item.sector,
        item.status,
        item.notes,
        JSON.stringify(item.contacts ?? []),
        item.createdAt
      );

    case "notes":
      return env.DB.prepare(
        `INSERT INTO notes (id, profileId, category, title, contentHtml, groupName, sortOrder, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        item.id,
        profileId,
        item.category,
        item.title,
        item.contentHtml,
        (item.groupName as string | undefined) ?? "",
        (item.sortOrder as number | undefined) ?? 0,
        item.createdAt,
        item.updatedAt
      );

    case "clients":
      return env.DB.prepare(
        `INSERT INTO clients (id, profileId, firstName, lastName, role, phone, email, notes, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        item.id,
        profileId,
        item.firstName,
        item.lastName,
        item.role,
        item.phone,
        item.email,
        item.notes,
        item.createdAt,
        item.updatedAt
      );

    case "activities":
      return env.DB.prepare(
        `INSERT INTO activities (id, profileId, label, color, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(
        item.id,
        profileId,
        item.label,
        item.color,
        item.createdAt,
        item.updatedAt
      );

    case "notebooks":
      return env.DB.prepare(
        `INSERT INTO notebooks (id, profileId, name, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(
        item.id,
        profileId,
        item.name,
        item.createdAt,
        item.updatedAt
      );

    case "archives":
      return env.DB.prepare(
        `INSERT INTO archives (id, profileId, kind, periodKey, archivedAt)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(
        item.id,
        profileId,
        item.kind,
        item.periodKey,
        item.archivedAt
      );

    case "tasks":
      return env.DB.prepare(
        `INSERT INTO tasks (id, profileId, title, category, urgent, done, doneAt, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        item.id,
        profileId,
        item.title,
        (item.category as string | undefined) ?? "",
        item.urgent ? 1 : 0,
        item.done ? 1 : 0,
        (item.doneAt as number | null | undefined) ?? null,
        item.createdAt,
        item.updatedAt
      );
  }
}

/* ------------------------------------------------------------------ */
/* Schéma (idempotent — créé à la volée)                               */
/* ------------------------------------------------------------------ */

async function ensureSchema(env: Env): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        createdAt INTEGER,
        updatedAt INTEGER
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        profileId TEXT NOT NULL DEFAULT '',
        activity TEXT NOT NULL,
        startedAt INTEGER NOT NULL,
        durationSec INTEGER NOT NULL
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS companies (
        id TEXT PRIMARY KEY,
        profileId TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL,
        sector TEXT,
        status TEXT,
        notes TEXT,
        contacts TEXT,
        createdAt INTEGER
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        profileId TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL,
        title TEXT,
        contentHtml TEXT,
        groupName TEXT DEFAULT '',
        sortOrder INTEGER DEFAULT 0,
        createdAt INTEGER,
        updatedAt INTEGER
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        profileId TEXT NOT NULL DEFAULT '',
        firstName TEXT,
        lastName TEXT,
        role TEXT,
        phone TEXT,
        email TEXT,
        notes TEXT,
        createdAt INTEGER,
        updatedAt INTEGER
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS activities (
        id TEXT PRIMARY KEY,
        profileId TEXT NOT NULL DEFAULT '',
        label TEXT NOT NULL,
        color TEXT NOT NULL,
        createdAt INTEGER,
        updatedAt INTEGER
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS notebooks (
        id TEXT PRIMARY KEY,
        profileId TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL,
        createdAt INTEGER,
        updatedAt INTEGER
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS archives (
        id TEXT PRIMARY KEY,
        profileId TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL,
        periodKey TEXT NOT NULL,
        archivedAt INTEGER
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        profileId TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        category TEXT DEFAULT '',
        urgent INTEGER DEFAULT 0,
        done INTEGER DEFAULT 0,
        doneAt INTEGER,
        createdAt INTEGER,
        updatedAt INTEGER
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS prospects (
        id TEXT PRIMARY KEY,
        firstName TEXT DEFAULT '',
        lastName TEXT DEFAULT '',
        role TEXT DEFAULT '',
        companyName TEXT NOT NULL,
        sector TEXT DEFAULT '',
        companySize TEXT DEFAULT '',
        location TEXT DEFAULT '',
        companyLinkedinUrl TEXT DEFAULT '',
        track TEXT NOT NULL DEFAULT 'admin_flexible',
        score INTEGER DEFAULT 7,
        signalType TEXT DEFAULT 'other',
        signalDate TEXT DEFAULT '',
        signalSummary TEXT DEFAULT '',
        offerDescription TEXT DEFAULT '',
        signalUrl TEXT DEFAULT '',
        signalSource TEXT DEFAULT '',
        recommendedChannel TEXT DEFAULT 'linkedin',
        hookAngle TEXT DEFAULT '',
        relevantProof TEXT DEFAULT '',
        linkedinUrl TEXT DEFAULT '',
        website TEXT DEFAULT '',
        email TEXT DEFAULT '',
        emailVerified INTEGER DEFAULT 0,
        phone TEXT DEFAULT '',
        phoneVerified INTEGER DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'a_contacter',
        archived INTEGER DEFAULT 0,
        lastContactDate TEXT,
        nextFollowUpDate TEXT,
        notes TEXT DEFAULT '',
        weekBatch TEXT DEFAULT '',
        convertedProfileId TEXT,
        createdAt INTEGER,
        updatedAt INTEGER
      )`
    ),
  ]);

  // Migration idempotente : SQLite n'a pas d'`ADD COLUMN IF NOT EXISTS`.
  const alters = [
    `ALTER TABLE notes ADD COLUMN groupName TEXT DEFAULT ''`,
    `ALTER TABLE notes ADD COLUMN sortOrder INTEGER DEFAULT 0`,
    `ALTER TABLE sessions ADD COLUMN profileId TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE companies ADD COLUMN profileId TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE notes ADD COLUMN profileId TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE clients ADD COLUMN profileId TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE activities ADD COLUMN profileId TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE prospects ADD COLUMN offerDescription TEXT DEFAULT ''`,
    `ALTER TABLE prospects ADD COLUMN archived INTEGER DEFAULT 0`,
  ];
  for (const sql of alters) {
    try {
      await env.DB.prepare(sql).run();
    } catch {
      // Colonne déjà présente : ignoré.
    }
  }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...CORS_HEADERS },
  });
}
