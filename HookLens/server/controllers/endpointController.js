const service = require('../services/endpointService');
const Endpoint = require('../models/Endpoint');
const { requireId } = require('../utils/errors');

function format(row) {
    return { ...row, isActive: Boolean(row.isActive) };
}

async function createEndpoint(req, res) {
    const row = await service.createEndpoint(req.app.locals.db, req.user.id, req.body);
    res.status(201).json({ success: true, data: format(row) });
}

async function getAllEndpoints(req, res) {
    const rows = await Endpoint.list(req.app.locals.db, req.user.id);
    res.json({ success: true, data: rows.map(format) });
}

async function updateEndpoint(req, res) {
    const row = await service.updateEndpoint(
        req.app.locals.db, req.user.id, requireId(req.params.endpointId), req.body
    );
    res.json({ success: true, data: format(row) });
}

async function deleteEndpoint(req, res) {
    await Endpoint.remove(req.app.locals.db, req.user.id, requireId(req.params.endpointId));
    res.sendStatus(204);
}

module.exports = { createEndpoint, getAllEndpoints, updateEndpoint, deleteEndpoint };
