const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeHeaders, parseBody, normalizeRequest } = require('../utils/capture');
const { pageNumber } = require('../services/webhookService');
const { validateEndpoint } = require('../services/endpointService');
const { credentials } = require('../services/authService');
const { connectDB } = require('../config/db');
const { requireId } = require('../utils/errors');

test('redacts credentials and drops arbitrary headers', () => {
    const h = sanitizeHeaders({ authorization: 'fake', cookie: 'private', other: 'hidden' });
    assert.equal(h.authorization, '[REDACTED]');
    assert.equal(h.cookie, '[REDACTED]');
    assert.equal(h.other, undefined);
});
test('nested redaction and prototype names', () => {
    const { body } = parseBody(Buffer.from('{"rows":[{"password":"demo"}],"__proto__":42}'),
        'application/json');
    assert.equal(body.rows[0].password, '[REDACTED]');
    assert.equal(Object.hasOwn(body, '__proto__'), false);
});
test('malformed JSON and opaque bytes are metadata only', () => {
    assert.equal(parseBody(Buffer.from('{'), 'application/json').kind, 'invalid-json');
    assert.equal(parseBody(Buffer.from('hello'), 'text/plain').body, null);
    assert.equal(parseBody(Buffer.alloc(0), '').kind, 'empty');
});
test('repeated form keys and structured content type', () => {
    const { body } = parseBody(Buffer.from('x=A&x=B&token=test'), 'application/x-www-form-urlencoded');
    assert.deepEqual(body.x, ['A', 'B']);
    assert.equal(body.token, '[REDACTED]');
    assert.equal(parseBody(Buffer.from('true'), 'application/event+json').body, true);
});
test('event name uses a safe short label', () => {
    const req = { body: Buffer.from('{"event":"<a>"}'), get: key => key === 'content-type' ? 'application/json' : undefined,
        method: 'POST', query: { api_key: 'abc' }, headers: {} };
    const result = normalizeRequest(req);
    assert.equal(result.query.api_key, '[REDACTED]');
    assert.equal(result.label, 'Webhook request');
});
test('bounds the depth of input', () => {
    const input = Buffer.from('['.repeat(20) + '0' + ']'.repeat(20));
    assert.throws(() => parseBody(input, 'application/json'), /nested/);
});
test('rejects malformed pages, identifiers and owner overrides', () => {
    for (const page of ['1.2','0','101','-5','1 OR 1', ['1']]) {
        assert.throws(() => pageNumber(page, 1));
    }
    assert.equal(pageNumber('100', 1), 100);
    assert.throws(() => requireId('invalid'));
    assert.throws(() => validateEndpoint({ name: 'x', userId: 'other' }, true));
});
test('configuration and credentials are validated before storage', () => {
    assert.throws(() => credentials({ email: 'a@example.org', password: 'short' }));
    assert.throws(() => validateEndpoint({ status: 302 }, false));
    assert.throws(() => validateEndpoint({ name: '   ' }, true));
    assert.throws(() => connectDB({ NODE_ENV: 'production', DB_HOST: 'host', DB_NAME: 'db',
        DB_USER: 'user', DB_SSL: 'false' }));
});
