const { check } = require('./errors');

const secret = /pass(word|code|phrase)?|token|secret|api.?key|auth|cookie|session|signature|private.?key|credential|card.?number|cvv|client.?key|access.?key|bearer/i;
const allowedHeaders = new Set([
    'content-type', 'content-length', 'accept', 'user-agent', 'x-github-event',
    'x-github-delivery', 'x-event-type', 'x-request-id', 'x-hooklens-test'
]);

// Keep a display-safe subset. Inspectors should never store browser credentials.
function sanitizeHeaders(headers) {
    const safe = Object.create(null);
    for (const [key, value] of Object.entries(headers)) {
        if (secret.test(key)) safe[key] = '[REDACTED]';
        else if (allowedHeaders.has(key)) safe[key] = String(value).slice(0, 512);
    }
    return safe;
}

function sanitize(value, depth = 0) {
    check(depth <= 18, 422, 'Too many nested fields.');
    if (Array.isArray(value)) return value.map(item => sanitize(item, depth + 1));
    if (value === null || typeof value !== 'object') return value;
    const safe = Object.create(null);
    for (const [key, item] of Object.entries(value)) {
        if (['__proto__', 'prototype', 'constructor'].includes(key)) continue;
        safe[key] = secret.test(key) ? '[REDACTED]' : sanitize(item, depth + 1);
    }
    return safe;
}

function parseForm(text) {
    const values = Object.create(null);
    for (const [key, value] of new URLSearchParams(text)) {
        if (Object.hasOwn(values, key)) {
            if (!Array.isArray(values[key])) values[key] = [values[key]];
            values[key].push(value);
        } else {
            values[key] = value;
        }
    }
    return values;
}

function parseBody(bytes, contentType) {
    if (!bytes.length) return { body: null, kind: 'empty' };
    const media = contentType.split(';')[0].trim().toLowerCase();
    const text = bytes.toString('utf8');

    if (media === 'application/x-www-form-urlencoded') {
        return { body: sanitize(parseForm(text)), kind: 'form' };
    }
    if (media === 'application/json' || media.endsWith('+json') ||
        ((!media || media === 'text/plain') && /^[\s]*[\[{]/.test(text))) {
        try {
            return { body: sanitize(JSON.parse(text)), kind: 'json' };
        } catch (error) {
            if (!(error instanceof SyntaxError)) throw error;
            return { body: null, kind: 'invalid-json' };
        }
    }
    // Keep metadata only if the content cannot be redacted by field name.
    return { body: null, kind: 'omitted' };
}

function normalizeRequest(req) {
    const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const contentType = (req.get('content-type') || '').slice(0, 128);
    const { body, kind } = parseBody(bytes, contentType);
    const event = [body?.type, body?.event, body?.action,
        req.get('x-event-type'), req.get('x-github-event')].find(
        value => typeof value === 'string' && /^[\w .:/-]{1,96}$/.test(value)
    );
    return {
        method: req.method,
        headers: sanitizeHeaders(req.headers),
        query: sanitize(req.query),
        body,
        kind,
        size: bytes.length,
        contentType,
        label: event || (kind === 'invalid-json' ? 'Invalid JSON' : 'Webhook request')
    };
}

module.exports = { sanitize, sanitizeHeaders, parseBody, normalizeRequest };
