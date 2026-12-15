const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { connectDB, transaction } = require('../config/db');
const migrate = require('../database/migrate');
const createApp = require('../app');
const { cleanup } = require('../models/WebhookRequest');

let db, server, base, a, b, endpoint;
const password = randomUUID();
const run = randomUUID();
const emailA = run + '@example.com';
const emailB = run + '@example.org';

async function call(path, token, body, method, headers = {}) {
    const response = await fetch(base + path, {
        method: method || (body === undefined ? 'GET' : 'POST'),
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers
        },
        body: typeof body === 'string' ? body : JSON.stringify(body)
    });
    const text = await response.text();
    const json = text ? JSON.parse(text) : {};
    return { ...json, http: response.status, headers: response.headers };
}

before(async () => {
    assert.match(process.env.DB_NAME || '', /_test$/, 'Use a dedicated DB_NAME ending in _test');
    db = connectDB();
    await migrate(db);
    await migrate(db);
    server = createApp(db).listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
    a = (await call('/api/auth/register', null, { email: emailA, password })).data.token;
    b = (await call('/api/auth/register', null, { email: emailB, password })).data.token;
    endpoint = (await call('/api/endpoints', a)).data[0];
});

after(async () => {
    server?.close();
    if (db) {
        try {
            await db.execute('DELETE FROM users WHERE email IN (?,?)', [emailA, emailB]);
        } finally {
            await db.end();
        }
    }
});

const root = '/api/endpoints';
const ep = () => root + '/' + endpoint.id;
const incoming = () => '/h/' + endpoint.slug;
const history = () => ep() + '/requests';

test('readiness, CORS preflight and unauthenticated denial', async () => {
    assert.equal((await call('/api/health')).http, 200);
    assert.equal((await call(root)).http, 401);
    const result = await call(incoming(), null, undefined, 'OPTIONS', { Origin: 'http://localhost:5001' });
    assert.equal(result.headers.get('access-control-allow-origin'), 'http://localhost:5001');
    assert.equal((await call(history(), a)).count, 0);
    assert.equal((await call('/h/' + endpoint.id + '/requests')).http, 404);
});

test('login, wrong password, duplicate registration and logout', async () => {
    const auth = { email: emailA, password };
    assert.equal((await call('/api/auth/register', null, auth)).http, 409);
    assert.equal((await call('/api/auth/login', null, { ...auth, password: randomUUID() })).http, 401);
    const r = await call('/api/auth/login', null, auth);
    assert.equal(r.http, 200);
    assert.equal((await call('/api/auth/logout', r.data.token, {})).http, 204);
    assert.equal((await call(root, r.data.token)).http, 401);
});

test('public write, redacted private history, no cross-user access', async () => {
    const r = await call(incoming() + '?token=secret&source=test', 'synthetic',
        { type: 'order.paid', customer: { password: 'fake' }, amount: 123 });
    assert.equal(r.http, 200);
    const path = history() + '/' + r.id;
    const { data } = await call(path, a);
    assert.equal(data.headers.authorization, '[REDACTED]');
    assert.equal(data.query.token, '[REDACTED]');
    assert.equal(data.body.customer.password, '[REDACTED]');
    assert.equal(data.label, 'order.paid');
    assert.equal((await call(path, b)).http, 404);
    assert.equal((await call(history(), b)).http, 404);
    assert.equal((await call(ep(), b, { name: 'no' }, 'PATCH')).http, 404);
    assert.equal((await call(history(), b, undefined, 'DELETE')).http, 404);
    assert.equal((await call(ep(), b, undefined, 'DELETE')).http, 404);
    assert.equal((await call(path, a, undefined, 'DELETE')).http, 204);
    assert.equal((await call(path, a)).http, 404);
});

test('malformed management JSON, malformed webhook, payload and method checks', async () => {
    assert.equal((await call(root, a, '{')).http, 400);
    assert.equal((await call(root, a, { name: 'test', userId: b })).http, 400);
    assert.equal((await call(incoming(), null, '{')).http, 200);
    assert.equal((await call(history(), a)).data[0].kind, 'invalid-json');
    assert.equal((await call(incoming(), null, 'x'.repeat(65537))).http, 413);
    assert.equal((await call(history() + '?limit=-5', a)).http, 400);
    assert.equal((await call(incoming(), null, 'a=1', 'PUT',
        { 'Content-Type': 'application/x-www-form-urlencoded' })).http, 200);
});

test('pause, rotate, mock failures and 204 receipt id', async () => {
    await call(ep(), a, { isActive: false }, 'PATCH');
    assert.equal((await call(incoming())).http, 404);
    const old = incoming();
    endpoint = (await call(ep(), a, { isActive: true, rotate: true, status: 500 }, 'PATCH')).data;
    assert.equal((await call(old)).http, 404);
    const r = await call(incoming(), null, {});
    assert.equal(r.http, 500);
    assert.equal(r.captured, true);
    await call(ep(), a, { status: 204 }, 'PATCH');
    const empty = await call(incoming());
    assert.equal(empty.http, 204);
    assert.ok(empty.headers.get('x-hooklens-id'));
    await call(ep(), a, { status: 200 }, 'PATCH');
});

test('concurrent deliveries obey the rolling 100-record cap', async () => {
    for (let start = 0; start < 105; start += 7) {
        const results = await Promise.all(Array.from({ length: 7 },
            (_, i) => call(incoming(), null, { type: 'delivery.' + (start + i) })));
        assert.ok(results.every(r => r.http === 200));
    }
    const events = (await call(history(), a)).data;
    assert.equal(events.length, 100);
    assert.equal(new Set(events.map(r => r.id)).size, 100);
    assert.equal((await call(history() + '?page=2&limit=10', a)).data[0].id, events[10].id);
    const [[row]] = await db.execute(
        'SELECT COUNT(*) AS n FROM webhook_requests WHERE endpoint_id = ?', [endpoint.id]);
    assert.equal(row.n, 100);
});

test('retention, clear and cascaded endpoint deletion', async () => {
    await db.execute(`UPDATE webhook_requests SET received_at = UTC_TIMESTAMP() - INTERVAL 8 DAY
                      WHERE endpoint_id = ? LIMIT 1`, [endpoint.id]);
    assert.equal((await call(history(), a)).count, 99);
    await cleanup(db);
    assert.equal((await call(history(), a, undefined, 'DELETE')).http, 204);
    assert.equal((await call(history(), a)).count, 0);
    const extra = await call(root, a, { name: 'second' });
    assert.equal(extra.http, 201);
    assert.equal((await call(root, a, { name: 'second' })).http, 409);
    await call('/h/' + extra.data.slug, null, {});
    assert.equal((await call(root + '/' + extra.data.id, a, undefined, 'DELETE')).http, 204);
    const [rows] = await db.execute('SELECT id FROM webhook_requests WHERE endpoint_id = ?', [extra.data.id]);
    assert.equal(rows.length, 0);
});

test('a failed transaction rolls back the revision change', async () => {
    const [[before]] = await db.execute('SELECT revision FROM endpoints WHERE id = ?', [endpoint.id]);
    await assert.rejects(transaction(db, async connection => {
        await connection.execute('UPDATE endpoints SET revision = revision + 1 WHERE id = ?', [endpoint.id]);
        throw Error('deliberate transaction interruption');
    }), /deliberate/);
    const [[after]] = await db.execute('SELECT revision FROM endpoints WHERE id = ?', [endpoint.id]);
    assert.equal(after.revision, before.revision);
});

test('the origin allowlist only grants the configured browser access', async () => {
    const response = await call('/api/health', undefined, undefined, 'GET', {
        Origin: 'https://other.example.org'
    });
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.ok(response.headers.get('x-request-id'));
});

test('simultaneous creates cannot exceed ten endpoints for one owner', async () => {
    const requests = Array.from({ length: 12 }, (_, i) =>
        call(root, b, { name: 'Worker ' + i }));
    const results = await Promise.all(requests);
    assert.equal(results.filter(item => item.http === 201).length, 9);
    assert.equal(results.filter(item => item.http === 409).length, 3);
    assert.equal((await call(root, b)).data.length, 10);
    assert.equal((await call(root, a)).data.length, 1);
});

test('account deletion revokes access and removes owned endpoints', async () => {
    assert.equal((await call('/api/auth/account', a, { password }, 'DELETE')).http, 204);
    assert.equal((await call(root, a)).http, 401);
    assert.equal((await call(incoming())).http, 404);
});
