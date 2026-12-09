-- Schéma D1 de l'application Nesis.
-- Le Worker crée déjà ces tables à la volée (ensureSchema) ; ce fichier
-- sert de référence et permet une initialisation manuelle :
--   wrangler d1 execute nesis-db --local --file=./worker/schema.sql   (dev)
--   wrangler d1 execute nesis-db --remote --file=./worker/schema.sql  (prod)

CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,
  activity    TEXT NOT NULL,
  startedAt   INTEGER NOT NULL,
  durationSec INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  sector    TEXT,
  status    TEXT,
  notes     TEXT,
  contacts  TEXT,        -- tableau de contacts sérialisé en JSON
  createdAt INTEGER
);

CREATE TABLE IF NOT EXISTS notes (
  id          TEXT PRIMARY KEY,
  category    TEXT NOT NULL,   -- 'sav' | 'demarchage'
  title       TEXT,
  contentHtml TEXT,
  groupName   TEXT DEFAULT '', -- nom de groupe libre (vide = « Sans groupe »)
  sortOrder   INTEGER DEFAULT 0, -- position manuelle dans le groupe
  createdAt   INTEGER,
  updatedAt   INTEGER
);

CREATE TABLE IF NOT EXISTS clients (
  id        TEXT PRIMARY KEY,
  firstName TEXT,
  lastName  TEXT,
  role      TEXT,             -- poste / fonction
  phone     TEXT,
  email     TEXT,
  notes     TEXT,
  createdAt INTEGER,
  updatedAt INTEGER
);

CREATE TABLE IF NOT EXISTS activities (
  id        TEXT PRIMARY KEY,
  label     TEXT NOT NULL,
  color     TEXT NOT NULL,
  createdAt INTEGER,
  updatedAt INTEGER
);

-- Prospection Nesis (table globale, non scopée par profil client)
CREATE TABLE IF NOT EXISTS prospects (
  id                 TEXT PRIMARY KEY,
  firstName          TEXT DEFAULT '',
  lastName           TEXT DEFAULT '',
  role               TEXT DEFAULT '',
  companyName        TEXT NOT NULL,
  sector             TEXT DEFAULT '',
  companySize        TEXT DEFAULT '',
  location           TEXT DEFAULT '',
  companyLinkedinUrl TEXT DEFAULT '',
  track              TEXT NOT NULL DEFAULT 'admin_flexible',
  score              INTEGER DEFAULT 7,
  signalType         TEXT DEFAULT 'other',
  signalDate         TEXT DEFAULT '',
  signalSummary      TEXT DEFAULT '',
  offerDescription   TEXT DEFAULT '',
  signalUrl          TEXT DEFAULT '',
  signalSource       TEXT DEFAULT '',
  recommendedChannel TEXT DEFAULT 'linkedin',
  hookAngle          TEXT DEFAULT '',
  relevantProof      TEXT DEFAULT '',
  linkedinUrl        TEXT DEFAULT '',
  website            TEXT DEFAULT '',
  email              TEXT DEFAULT '',
  emailVerified      INTEGER DEFAULT 0,
  phone              TEXT DEFAULT '',
  phoneVerified      INTEGER DEFAULT 0,
  status             TEXT NOT NULL DEFAULT 'a_contacter',
  archived           INTEGER DEFAULT 0,
  lastContactDate    TEXT,
  nextFollowUpDate   TEXT,
  notes              TEXT DEFAULT '',
  weekBatch          TEXT DEFAULT '',
  convertedProfileId TEXT,
  createdAt          INTEGER,
  updatedAt          INTEGER
);
