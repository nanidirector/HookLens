const { randomUUID } = require('node:crypto');
const { check } = require('../utils/errors');

const columns = `id, name, slug, is_active AS isActive, response_status AS status,
                 revision, created_at AS createdAt`;

async function findOwned(db, userId, endpointId, lock = false) {
    const [rows] = await db.execute(
        `SELECT ${columns} FROM endpoints WHERE id = ? AND user_id = ?` +
        (lock ? ' FOR UPDATE' : ''), [endpointId, userId]
    );
    check(rows.length, 404, 'Endpoint not found.');
    return rows[0];
}

async function lockBySlug(db, slug) {
    const [rows] = await db.execute(
        'SELECT id, response_status AS status, is_active FROM endpoints WHERE slug = ? FOR UPDATE',
        [slug]
    );
    check(rows[0]?.is_active, 404, 'Endpoint unavailable.');
    return rows[0];
}

async function create(db, userId, name, status) {
    const id = randomUUID();
    await db.execute(
        `INSERT INTO endpoints (id, user_id, name, slug, response_status, created_at)
         VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(3))`, [id, userId, name, randomUUID(), status]
    );
    return findOwned(db, userId, id);
}

async function list(db, userId) {
    const [rows] = await db.execute(
        `SELECT ${columns},
                (SELECT COUNT(*) FROM webhook_requests r WHERE r.endpoint_id = endpoints.id
                 AND r.received_at > UTC_TIMESTAMP(3) - INTERVAL 7 DAY) AS total
         FROM endpoints WHERE user_id = ? ORDER BY created_at, id`, [userId]
    );
    return rows;
}

async function update(db, userId, endpoint, rotate) {
    const { name, status, isActive, id, slug } = endpoint;
    await db.execute(
        `UPDATE endpoints SET name = ?, response_status = ?, is_active = ?, slug = ?,
            revision = revision + 1 WHERE id = ? AND user_id = ?`,
        [name, status, isActive, rotate ? randomUUID() : slug, id, userId]
    );
    return findOwned(db, userId, id);
}

async function remove(db, userId, endpointId) {
    const [result] = await db.execute(
        'DELETE FROM endpoints WHERE id = ? AND user_id = ?', [endpointId, userId]
    );
    check(result.affectedRows, 404, 'Endpoint not found.');
}

async function bump(db, endpointId) {
    await db.execute('UPDATE endpoints SET revision = revision + 1 WHERE id = ?', [endpointId]);
}

module.exports = { findOwned, lockBySlug, create, list, update, remove, bump };
