const { randomUUID } = require('node:crypto');
const { check } = require('../utils/errors');

const summary = `r.id, r.endpoint_id AS endpointId, r.method, r.label,
    r.content_type AS contentType, r.body_size AS size, r.status,
    r.received_at AS receivedAt, r.body_kind AS kind`;
const whereOwned = `FROM webhook_requests r JOIN endpoints e ON e.id = r.endpoint_id
    WHERE e.user_id = ? AND r.endpoint_id = ?
      AND r.received_at > UTC_TIMESTAMP(3) - INTERVAL 7 DAY`;

async function insert(db, endpoint, request) {
    const { method, label, contentType, size, headers, query, body, kind } = request;
    const id = randomUUID();
    await db.execute(
        `INSERT INTO webhook_requests
          (id, endpoint_id, method, label, content_type, body_size, headers_json,
           query_json, body_json, body_kind, status, received_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3))`,
        [id, endpoint.id, method, label, contentType, size, JSON.stringify(headers),
            JSON.stringify(query), JSON.stringify(body), kind, endpoint.status]
    );
    return id;
}

// Caller holds the endpoint row lock so parallel arrivals cannot skip pruning.
async function prune(db, endpointId) {
    const [rows] = await db.execute(
        'SELECT seq FROM webhook_requests WHERE endpoint_id = ? ORDER BY seq DESC LIMIT 1 OFFSET 100',
        [endpointId]
    );
    if (rows.length) {
        await db.execute('DELETE FROM webhook_requests WHERE endpoint_id = ? AND seq <= ?',
            [endpointId, rows[0].seq]);
    }
}

async function list(db, userId, endpointId, limit, offset) {
    // Bounds are validated as integers by the service before interpolation.
    const [rows] = await db.execute(
        `SELECT ${summary} ${whereOwned} ORDER BY r.seq DESC LIMIT ${limit} OFFSET ${offset}`,
        [userId, endpointId]
    );
    return rows;
}

async function find(db, userId, endpointId, id) {
    const [rows] = await db.execute(
        `SELECT ${summary}, r.headers_json AS headers, r.query_json AS query,
                r.body_json AS body ${whereOwned} AND r.id = ?`, [userId, endpointId, id]
    );
    check(rows.length, 404, 'Request not found.');
    return rows[0];
}

async function remove(db, endpointId, id) {
    if (id === undefined) {
        await db.execute('DELETE FROM webhook_requests WHERE endpoint_id = ?', [endpointId]);
        return;
    }
    const [result] = await db.execute(
        'DELETE FROM webhook_requests WHERE endpoint_id = ? AND id = ?', [endpointId, id]
    );
    check(result.affectedRows, 404, 'Request not found.');
}

async function cleanup(pool) {
    await pool.query('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP(3) LIMIT 2000');
    await pool.query(
        'DELETE FROM webhook_requests WHERE received_at <= UTC_TIMESTAMP(3) - INTERVAL 7 DAY LIMIT 2000'
    );
}

module.exports = { insert, prune, list, find, remove, cleanup };
