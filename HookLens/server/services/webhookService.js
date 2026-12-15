const { transaction } = require('../config/db');
const { requireId, check } = require('../utils/errors');
const { normalizeRequest } = require('../utils/capture');
const Endpoint = require('../models/Endpoint');
const WebhookRequest = require('../models/WebhookRequest');

async function captureWebhook(pool, slug, req) {
    requireId(slug);
    const request = normalizeRequest(req);
    return transaction(pool, async db => {
        const endpoint = await Endpoint.lockBySlug(db, slug);
        const id = await WebhookRequest.insert(db, endpoint, request);
        await WebhookRequest.prune(db, endpoint.id);
        await Endpoint.bump(db, endpoint.id);
        return { id, status: endpoint.status };
    });
}

function pageNumber(value, fallback) {
    if (value === undefined) return fallback;
    check(typeof value === 'string' && /^[1-9][0-9]?$|^100$/.test(value),
        400, 'Page and limit must be integers from 1 to 100.');
    return Number(value);
}

async function getWebhookRequests(db, userId, endpointId, query) {
    const limit = pageNumber(query.limit, 100);
    const page = pageNumber(query.page, 1);
    await Endpoint.findOwned(db, userId, requireId(endpointId));
    return WebhookRequest.list(db, userId, endpointId, limit, (page - 1) * limit);
}

async function getWebhookRequestById(db, userId, endpointId, requestId) {
    return WebhookRequest.find(db, userId, requireId(endpointId), requireId(requestId));
}

async function deleteRequests(pool, userId, endpointId, requestId) {
    return transaction(pool, async db => {
        await Endpoint.findOwned(db, userId, requireId(endpointId), true);
        if (requestId !== undefined) requireId(requestId);
        await WebhookRequest.remove(db, endpointId, requestId);
        await Endpoint.bump(db, endpointId);
    });
}

module.exports = {
    captureWebhook, getWebhookRequests, getWebhookRequestById, deleteRequests, pageNumber
};
