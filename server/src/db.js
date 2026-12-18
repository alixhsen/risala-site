// SQLite via Node's built-in driver (no native build, no server process to
// hang on - the whole reason this replaced SQL Server/LocalDB). The database
// is a single file; see database/schema.sqlite.sql for its shape and
// scripts/init-sqlite.js for how it's created and seeded.
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_FILE
  ? path.resolve(__dirname, '..', process.env.DB_FILE)
  : path.join(__dirname, '..', 'data', 'risala.db');

// Small column additions applied when the server opens the database, so an
// existing database picks them up without re-running `npm run db:init`
// (which does the same check). Skipped while a table doesn't exist yet.
// Keep in step with migrateColumns() in scripts/init-sqlite.js.
const ADDED_COLUMNS = [
  ['BloodDonors', 'birth_date', 'birth_date TEXT'],
  ['BloodDonors', 'discarded', 'discarded INTEGER NOT NULL DEFAULT 0'],
  ['ServiceLogs', 'title', 'title TEXT'],
  ['ServiceLogs', 'cover_url', 'cover_url TEXT'],
  ['EquipmentTypes', 'tracks_stock', 'tracks_stock INTEGER NOT NULL DEFAULT 1'],
  ['TeamMembers', 'member_status', "member_status TEXT NOT NULL DEFAULT 'active'"],
  ['ServiceTypes', 'color', 'color TEXT'],
  ['Users', 'password_changed_at', 'password_changed_at TEXT'],
  ['Posts', 'team_name', 'team_name TEXT'],
];
function addMissingColumns(conn) {
  for (const [table, column, ddl] of ADDED_COLUMNS) {
    const cols = conn.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    if (cols.length && !cols.includes(column)) conn.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}

const { migrateTables } = require('./migrations');

let db = null;
function getDb() {
  if (!db) {
    db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA foreign_keys = ON');
    addMissingColumns(db);
    migrateTables(db);
  }
  return db;
}

// Kept so index.js's boot sequence ("Connected to..." log, the one-time
// migrate()/export hooks) doesn't need to change shape - opening the file is
// synchronous and effectively instant, so this just resolves immediately.
async function getPool() {
  getDb();
  return db;
}

// query('SELECT ... WHERE id = @id', { id: 5 }) -> array of rows for a
// SELECT; for an INSERT, [{ id: lastInsertRowid }] (replacing T-SQL's
// `OUTPUT INSERTED.id`, stripped below); otherwise an empty array.
// The route files were written for SQL Server, so this also strips the
// `dbo.` schema prefix (SQLite has no schemas) and rewrites OFFSET/FETCH
// paging to LIMIT/OFFSET - both pure, unambiguous text substitutions that
// let the other ~130 query() call sites stay exactly as they were. The
// handful of T-SQL-only constructs that aren't safe to blanket-rewrite this
// way (TOP, YEAR()/MONTH()/DATEADD(), the Settings MERGE) were fixed at
// their call sites instead.
async function query(text, params = {}) {
  const conn = getDb();
  let sqlText = text
    .replace(/\bdbo\./g, '')
    .replace(/OFFSET\s+(@\w+)\s+ROWS\s+FETCH\s+NEXT\s+(@\w+)\s+ROWS\s+ONLY/gi, 'LIMIT $2 OFFSET $1')
    .replace(/\s+OUTPUT\s+INSERTED\.id\b/i, '');

  // node:sqlite throws "Unknown named parameter" if `params` has a key that
  // isn't actually written as @key in the SQL text - unlike mssql, which
  // silently ignored unused params. Several call sites build their WHERE
  // clause conditionally (an optional filter's @placeholder only appears
  // when the filter is active) while always passing the full params object,
  // so only bind the names the query text actually references.
  const used = new Set([...sqlText.matchAll(/@(\w+)/g)].map((m) => m[1]));
  const bound = {};
  for (const [name, value] of Object.entries(params)) {
    if (!used.has(name)) continue;
    if (value === undefined) bound[name] = null;
    else if (typeof value === 'boolean') bound[name] = value ? 1 : 0;
    else bound[name] = value;
  }

  let stmt;
  try {
    stmt = conn.prepare(sqlText);
  } catch (err) {
    throw classifyError(err);
  }
  // A read is anything that returns rows: SELECT, WITH ... SELECT, or a
  // query with a leading comment.
  const isSelect = stmt.columns ? stmt.columns().length > 0 : /^\s*(SELECT|WITH)\b/i.test(sqlText.replace(/^\s*(--[^\n]*\n|\/\*[\s\S]*?\*\/)\s*/g, ''));
  try {
    if (isSelect) return stmt.all(bound);

    const info = stmt.run(bound);
    if (/^\s*INSERT/i.test(sqlText)) return [{ id: Number(info.lastInsertRowid) }];
    return [];
  } catch (err) {
    throw classifyError(err);
  }
}

// node:sqlite errors carry a numeric SQLite result code in err.errcode, not
// mssql's err.number - route handlers that used to check err.number for a
// duplicate-key (2627/2601) or FK-in-use (547) violation would otherwise
// silently stop working. SQLite's extended result codes encode the primary
// code in their low byte (e.g. 2067 = SQLITE_CONSTRAINT_UNIQUE = 19 | 8<<8),
// so a single classification here covers every call site instead of each one
// guessing at the driver's error shape. Errors are rethrown unchanged except
// for this one added `.kind` field, so everything else about them (message,
// stack, code) still works as before.
const SQLITE_CONSTRAINT = 19;
const SQLITE_CONSTRAINT_UNIQUE = 2067;
const SQLITE_CONSTRAINT_FOREIGNKEY = 787;
// Primary result codes for infrastructure-level failures (the database file
// itself can't be read/written), as opposed to SQLITE_CONSTRAINT, which means
// the connection is fine but this particular row was rejected.
const SQLITE_UNAVAILABLE_CODES = new Set([5, 6, 8, 10, 11, 13, 14, 26]); // BUSY, LOCKED, READONLY, IOERR, CORRUPT, FULL, CANTOPEN, NOTADB

function classifyError(err) {
  if (typeof err.errcode !== 'number') return err;
  const primary = err.errcode & 0xff;
  if (primary === SQLITE_CONSTRAINT) {
    if (err.errcode === SQLITE_CONSTRAINT_UNIQUE) err.kind = 'unique_violation';
    else if (err.errcode === SQLITE_CONSTRAINT_FOREIGNKEY) err.kind = 'fk_violation';
    else err.kind = 'constraint_violation';
  } else if (SQLITE_UNAVAILABLE_CODES.has(primary)) {
    err.kind = 'unavailable';
  }
  return err;
}

// Runs several query() calls as one all-or-nothing unit. Safe with the shared
// connection because node:sqlite is synchronous and query() never yields to
// real I/O: a handler awaiting only query() inside fn runs to completion
// before any other request can execute SQL. fn must not await anything else.
async function transaction(fn) {
  const conn = getDb();
  conn.exec('BEGIN IMMEDIATE');
  try {
    const result = await fn();
    conn.exec('COMMIT');
    return result;
  } catch (err) {
    try { conn.exec('ROLLBACK'); } catch { /* already rolled back */ }
    throw err;
  }
}

module.exports = { query, transaction, getPool, getDb, DB_PATH };
