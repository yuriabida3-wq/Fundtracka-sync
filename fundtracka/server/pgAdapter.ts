import { Pool } from 'pg';

let pool: Pool | null = null;
let safeSchema = 'public';
let writeChain: Promise<void> = Promise.resolve();

function sanitizeSchemaName(raw: string | undefined): string {
  const trimmed = (raw || 'public').trim();
  if (/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/.test(trimmed)) {
    return trimmed;
  }
  return 'public';
}

function getDatabaseUrl(): string {
  return (process.env.DATABASE_URL || '').trim();
}

export function isPostgresConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

export async function initPostgresSchemaAndLoad<T>(
  seedFactory: () => T,
  readLocalSnapshot: () => T | null
): Promise<{ mode: 'postgresql' | 'json'; state: T }> {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) {
    const local = readLocalSnapshot();
    if (local) return { mode: 'json', state: local };
    return { mode: 'json', state: seedFactory() };
  }

  safeSchema = sanitizeSchemaName(process.env.PG_SCHEMA);
  const useSsl =
    process.env.PGSSL === 'true' ||
    dbUrl.includes('sslmode=require') ||
    dbUrl.includes('ssl=true');

  pool = new Pool({
    connectionString: dbUrl,
    max: 8,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  });

  if (safeSchema !== 'public') {
    await pool.query(`CREATE SCHEMA IF NOT EXISTS "${safeSchema}"`);
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS "${safeSchema}".fundtracka_store_state (
      id TEXT PRIMARY KEY,
      state JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS "${safeSchema}".fundtracka_events_audit (
      id BIGSERIAL PRIMARY KEY,
      event_type TEXT NOT NULL,
      org_id TEXT,
      amount_kes NUMERIC(14, 2),
      reference TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS "${safeSchema}".fundtracka_sessions (
      token_hash TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      user_id TEXT,
      org_id TEXT,
      created_at_ms BIGINT NOT NULL,
      expires_at_ms BIGINT NOT NULL
    )
  `);

  const existing = await pool.query<{ state: T }>(
    `SELECT state FROM "${safeSchema}".fundtracka_store_state WHERE id = $1 LIMIT 1`,
    ['primary']
  );

  if (existing.rows.length > 0 && existing.rows[0].state) {
    return { mode: 'postgresql', state: existing.rows[0].state };
  }

  // First boot on Postgres: migrate existing JSON snapshot if present, else seed defaults
  const initialState = readLocalSnapshot() || seedFactory();
  await pool.query(
    `INSERT INTO "${safeSchema}".fundtracka_store_state (id, state, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()`,
    ['primary', JSON.stringify(initialState)]
  );

  return { mode: 'postgresql', state: initialState };
}

export async function loadPersistedSessionsFromPostgres(): Promise<
  Array<{ tokenHash: string; kind: 'org' | 'operator'; userId?: string; orgId?: string; createdAtMs: number }>
> {
  if (!pool) return [];
  const now = Date.now();
  await pool.query(`DELETE FROM "${safeSchema}".fundtracka_sessions WHERE expires_at_ms < $1`, [now]);
  const res = await pool.query<{
    token_hash: string;
    kind: string;
    user_id: string | null;
    org_id: string | null;
    created_at_ms: string;
  }>(
    `SELECT token_hash, kind, user_id, org_id, created_at_ms
     FROM "${safeSchema}".fundtracka_sessions
     WHERE expires_at_ms >= $1`,
    [now]
  );
  return res.rows.map((r) => ({
    tokenHash: r.token_hash,
    kind: r.kind === 'operator' ? 'operator' : 'org',
    userId: r.user_id || undefined,
    orgId: r.org_id || undefined,
    createdAtMs: Number(r.created_at_ms) || now,
  }));
}

export function persistSessionToPostgres(session: {
  tokenHash: string;
  kind: 'org' | 'operator';
  userId?: string;
  orgId?: string;
  createdAtMs: number;
  expiresAtMs: number;
}): void {
  if (!pool) return;
  const activePool = pool;
  void activePool
    .query(
      `INSERT INTO "${safeSchema}".fundtracka_sessions
       (token_hash, kind, user_id, org_id, created_at_ms, expires_at_ms)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (token_hash) DO NOTHING`,
      [
        session.tokenHash,
        session.kind,
        session.userId || null,
        session.orgId || null,
        session.createdAtMs,
        session.expiresAtMs,
      ]
    )
    .catch((err) => {
      console.error('FundTracka session write warning:', err instanceof Error ? err.message : err);
    });
}

export function deleteSessionFromPostgres(tokenHash: string): void {
  if (!pool) return;
  const activePool = pool;
  void activePool
    .query(`DELETE FROM "${safeSchema}".fundtracka_sessions WHERE token_hash = $1`, [tokenHash])
    .catch(() => undefined);
}

export function queuePostgresStatePersist(snapshotJson: string): Promise<void> {
  if (!pool) return Promise.resolve();
  const activePool = pool;
  const nextWrite = writeChain.then(async () => {
    await activePool.query(
      `INSERT INTO "${safeSchema}".fundtracka_store_state (id, state, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()`,
      ['primary', snapshotJson]
    );
  });
  writeChain = nextWrite.catch((err) => {
    console.error('FundTracka Postgres persist error:', err instanceof Error ? err.message : err);
  });
  return writeChain;
}

export async function flushPostgresStatePersist(snapshotJson: string): Promise<void> {
  if (!pool) return;
  const activePool = pool;
  await writeChain.catch(() => undefined);
  await activePool.query(
    `INSERT INTO "${safeSchema}".fundtracka_store_state (id, state, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()`,
    ['primary', snapshotJson]
  );
}

export async function awaitPendingPostgresWrites(): Promise<void> {
  await writeChain;
}

export function logPostgresAuditEvent(
  eventType: string,
  orgId?: string,
  amountKes?: number,
  reference?: string
): void {
  if (!pool) return;
  const activePool = pool;
  void activePool
    .query(
      `INSERT INTO "${safeSchema}".fundtracka_events_audit (event_type, org_id, amount_kes, reference)
       VALUES ($1, $2, $3, $4)`,
      [eventType, orgId || null, typeof amountKes === 'number' ? amountKes : null, reference || null]
    )
    .catch(() => undefined);
}

export async function checkPostgresHealth(): Promise<boolean> {
  if (!pool) return false;
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function resetPostgresOperationalTables(): Promise<void> {
  if (!pool) return;
  await writeChain.catch(() => undefined);
  await pool.query(`TRUNCATE TABLE "${safeSchema}".fundtracka_events_audit RESTART IDENTITY`);
  await pool.query(`DELETE FROM "${safeSchema}".fundtracka_sessions WHERE kind <> 'operator'`);
}

export async function closePostgresPool(): Promise<void> {
  await writeChain.catch(() => undefined);
  if (pool) {
    await pool.end().catch(() => undefined);
    pool = null;
  }
}
