// Table changes that ALTER TABLE ADD COLUMN can't do, run on every start
// (each one checks first, so it only ever runs once per database).

// Community donations: the item used to be a required pick from
// DonationItemTypes (and drew down its stock); it is now typed freely and
// never touches stock. SQLite can't drop a NOT NULL foreign key in place, so
// the table is rebuilt with item_name holding the old item's name.
function migrateCommunityDonations(conn) {
  const cols = conn.prepare('PRAGMA table_info(CommunityDonations)').all().map((c) => c.name);
  if (!cols.length || !cols.includes('item_type_id')) return;
  conn.exec('PRAGMA foreign_keys = OFF');
  try {
    conn.exec('BEGIN IMMEDIATE');
    conn.exec(`
      CREATE TABLE CommunityDonations_new (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        item_name      TEXT NOT NULL,
        item_detail    TEXT,
        quantity       INTEGER NOT NULL DEFAULT 1,
        team_member_id INTEGER REFERENCES TeamMembers(id),
        recipient_name TEXT,
        donation_date  TEXT NOT NULL,
        notes          TEXT,
        created_by     INTEGER REFERENCES Users(id),
        created_at     TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO CommunityDonations_new (id, item_name, item_detail, quantity, team_member_id, recipient_name, donation_date, notes, created_by, created_at)
        SELECT d.id, COALESCE(t.name, 'غير محدّد'), d.item_detail, d.quantity, d.team_member_id, d.recipient_name,
               d.donation_date, d.notes, d.created_by, d.created_at
        FROM CommunityDonations d LEFT JOIN DonationItemTypes t ON t.id = d.item_type_id;
      DROP TABLE CommunityDonations;
      ALTER TABLE CommunityDonations_new RENAME TO CommunityDonations;
    `);
    conn.exec('COMMIT');
  } catch (err) {
    try { conn.exec('ROLLBACK'); } catch { /* nothing open */ }
    throw err;
  } finally {
    conn.exec('PRAGMA foreign_keys = ON');
  }
}

// Every manual change to a donation item's quantity, with who and why.
function ensureStockLog(conn) {
  conn.exec(`
    CREATE TABLE IF NOT EXISTS DonationItemStockLog (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      item_type_id   INTEGER NOT NULL REFERENCES DonationItemTypes(id) ON DELETE CASCADE,
      change         INTEGER NOT NULL,
      quantity_after INTEGER NOT NULL,
      reason         TEXT,
      created_by     INTEGER REFERENCES Users(id),
      created_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS IX_DonationItemStockLog_item ON DonationItemStockLog(item_type_id, id);
  `);
}

function migrateTables(conn) {
  migrateCommunityDonations(conn);
  ensureStockLog(conn);
}

module.exports = { migrateTables };
