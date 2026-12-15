const service = require('../services/webhookService');

async function receiveWebhook(req, res) {
    const { status, id } = await service.captureWebhook(req.app.locals.db, req.params.slug, req);
    // A mock 4xx or 5xx can still be a successfully saved delivery.
    res.set('X-HookLens-Id', id);
    if (status === 204) return res.status(204).end();
    res.status(status).json({ captured: true, id, status });
}

async function getWebhookRequests(req, res) {
    const data = await service.getWebhookRequests(
        req.app.locals.db, req.user.id, req.params.endpointId, req.query
    );
    res.json({ success: true, count: data.length, data });
}

async function getWebhookRequestById(req, res) {
    const { endpointId, requestId } = req.params;
    const data = await service.getWebhookRequestById(
        req.app.locals.db, req.user.id, endpointId, requestId
    );
    res.json({ success: true, data });
}

async function deleteRequests(req, res) {
    const { endpointId, requestId } = req.params;
    await service.deleteRequests(req.app.locals.db, req.user.id, endpointId, requestId);
    res.sendStatus(204);
}

module.exports = { receiveWebhook, getWebhookRequests, getWebhookRequestById, deleteRequests };
