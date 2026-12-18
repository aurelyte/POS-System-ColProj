const { randomBytes, createHash } = require('node:crypto');
const pool = require('../config/db');

// Existing volumes never run docker-entrypoint-initdb.d again.
async function initialize() {
  await pool.query(`
    SELECT pg_advisory_xact_lock(1003);
    CREATE TABLE IF NOT EXISTS installation (
      singleton boolean PRIMARY KEY DEFAULT TRUE CHECK (singleton),
      initialized boolean NOT NULL,
      secret_hash bytea
    );
    INSERT INTO installation (initialized) SELECT EXISTS (SELECT FROM users)
    ON CONFLICT (singleton) DO NOTHING;
    UPDATE installation SET initialized = TRUE, secret_hash = NULL
    WHERE NOT initialized AND EXISTS (SELECT FROM users);
  `);
}

function digest(secret) {
  return createHash('sha256').update(secret).digest();
}

async function issueSecret() {
  const secret = randomBytes(32).toString('base64url');
  const result = await pool.query(
    'UPDATE installation SET secret_hash = $1 WHERE NOT initialized AND NOT EXISTS (SELECT FROM users)',
    [digest(secret)]
  );
  if (!result.rowCount) throw new Error('Penyiapan awal sudah ditutup.');
  return secret;
}

if (require.main === module) {
  initialize().then(issueSecret).then(console.log).catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  }).finally(() => pool.end());
}

module.exports = { initialize, issueSecret, digest };
