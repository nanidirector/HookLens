async function create(db, id, email, passwordHash) {
    await db.execute(
        'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP(3))',
        [id, email, passwordHash]
    );
}

async function findByEmail(db, email) {
    const [rows] = await db.execute(
        'SELECT id, email, password_hash AS passwordHash FROM users WHERE email = ?', [email]
    );
    return rows[0];
}

async function startSession(db, id, hash) {
    await db.execute(
        'INSERT INTO sessions VALUES (?, ?, UTC_TIMESTAMP(3) + INTERVAL 24 HOUR)', [hash, id]
    );
}

async function findSession(db, hash) {
    const [rows] = await db.execute(
        `SELECT u.id, u.email FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP(3)`, [hash]
    );
    return rows[0];
}

async function endSession(db, hash) {
    await db.execute('DELETE FROM sessions WHERE token_hash = ?', [hash]);
}

async function remove(db, id) {
    await db.execute('DELETE FROM users WHERE id = ?', [id]);
}

module.exports = { create, findByEmail, startSession, findSession, endSession, remove };
