// Backend Copa 2026 — Express + PostgreSQL
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const bcrypt = require('bcryptjs');
const cors = require('cors');
const { Pool } = require('pg');

const PORT = process.env.PORT || 3000;

const pool = new Pool({
  host: process.env.DB_HOST || 'db',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'copa',
  password: process.env.DB_PASSWORD || 'copa',
  database: process.env.DB_NAME || 'copa',
});

async function initDb() {
  // Retry: aguarda o Postgres aceitar conexões
  for (let i = 0; i < 30; i++) {
    try { await pool.query('SELECT 1'); break; }
    catch (e) { console.log('Aguardando Postgres...', e.code); await new Promise(r => setTimeout(r, 1000)); }
  }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS user_state (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      state_json JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS eliminated (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      phase TEXT NOT NULL,
      team JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS matches (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      phase TEXT NOT NULL,
      match_key TEXT NOT NULL,
      team_a TEXT NOT NULL,
      team_b TEXT NOT NULL,
      score_a INTEGER, score_b INTEGER,
      pen_a INTEGER, pen_b INTEGER,
      winner TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS "session" (
      "sid" varchar NOT NULL COLLATE "default" PRIMARY KEY,
      "sess" json NOT NULL,
      "expire" timestamp(6) NOT NULL
    );
    CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");
  `);
  console.log('DB pronto.');
}

const app = express();
app.use(express.json({ limit: '256kb' }));

// CORS — front em outra origem (porta diferente). Permite credenciais.
const ORIGIN = process.env.FRONTEND_ORIGIN || true;
app.use(cors({ origin: ORIGIN, credentials: true }));

app.use(session({
  store: new PgSession({ pool, tableName: 'session' }),
  secret: process.env.SESSION_SECRET || 'troque-este-segredo-em-producao',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 24 * 7 }
}));

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Não autenticado' });
  next();
}

// ---------- Auth ----------
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password || username.length < 3 || password.length < 4)
    return res.status(400).json({ error: 'Usuário (mín 3) e senha (mín 4) obrigatórios' });
  try {
    const hash = bcrypt.hashSync(password, 10);
    const r = await pool.query(
      'INSERT INTO users (username, password_hash) VALUES ($1,$2) RETURNING id',
      [username, hash]
    );
    req.session.userId = r.rows[0].id;
    req.session.username = username;
    res.json({ ok: true, username });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Usuário já existe' });
    console.error(e);
    res.status(500).json({ error: 'Erro ao registrar' });
  }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body || {};
  const r = await pool.query('SELECT id, password_hash FROM users WHERE username=$1', [username || '']);
  const row = r.rows[0];
  if (!row || !bcrypt.compareSync(password || '', row.password_hash))
    return res.status(401).json({ error: 'Credenciais inválidas' });
  req.session.userId = row.id;
  req.session.username = username;
  res.json({ ok: true, username });
});

app.post('/api/logout', (req, res) => { req.session.destroy(() => res.json({ ok: true })); });

app.get('/api/session', (req, res) => {
  res.json({ logged: !!req.session.userId, username: req.session.username || null });
});

// ---------- Estado ----------
app.get('/api/state', requireAuth, async (req, res) => {
  const r = await pool.query('SELECT state_json FROM user_state WHERE user_id=$1', [req.session.userId]);
  res.json({ state: r.rows[0] ? r.rows[0].state_json : null });
});

app.post('/api/state', requireAuth, async (req, res) => {
  const state = req.body?.state;
  if (!state || typeof state !== 'object') return res.status(400).json({ error: 'state inválido' });
  await pool.query(`
    INSERT INTO user_state (user_id, state_json, updated_at) VALUES ($1,$2, now())
    ON CONFLICT (user_id) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = now()
  `, [req.session.userId, state]);
  res.json({ ok: true });
});

// ---------- Eliminados ----------
app.get('/api/eliminated', requireAuth, async (req, res) => {
  const r = await pool.query('SELECT phase, team FROM eliminated WHERE user_id=$1 ORDER BY id', [req.session.userId]);
  const eliminated = r.rows.map(row => {
    const t = row.team || {};
    return { phase: row.phase, team_code: t.code || '', team_name: t.name || '' };
  });
  res.json({ eliminated });
});

app.post('/api/eliminated', requireAuth, async (req, res) => {
  const { phase, teams } = req.body || {};
  if (!phase || !Array.isArray(teams)) return res.status(400).json({ error: 'phase e teams obrigatórios' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM eliminated WHERE user_id=$1 AND phase=$2', [req.session.userId, phase]);
    for (const t of teams) {
      const payload = (t && typeof t === 'object') ? { name: t.name, code: t.code } : { name: String(t), code: '' };
      await client.query('INSERT INTO eliminated (user_id, phase, team) VALUES ($1,$2,$3)',
        [req.session.userId, phase, payload]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK'); console.error(e);
    res.status(500).json({ error: 'Erro ao salvar' });
  } finally { client.release(); }
});

// ---------- Partidas ----------
app.post('/api/save_match', requireAuth, async (req, res) => {
  const { phase, match_key, team_a, team_b, score_a, score_b, pen_a, pen_b, winner } = req.body || {};
  if (!phase || !match_key || !team_a || !team_b) return res.status(400).json({ error: 'Dados de partida incompletos' });
  await pool.query(`
    INSERT INTO matches (user_id, phase, match_key, team_a, team_b, score_a, score_b, pen_a, pen_b, winner)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
  `, [req.session.userId, phase, match_key, team_a, team_b, score_a ?? null, score_b ?? null, pen_a ?? null, pen_b ?? null, winner ?? null]);
  res.json({ ok: true });
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

initDb().then(() => {
  app.listen(PORT, () => console.log(`Backend em http://localhost:${PORT}`));
}).catch(e => { console.error('Falha ao iniciar DB', e); process.exit(1); });
