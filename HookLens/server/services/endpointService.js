const { check, validateFields } = require('../utils/errors');
const { transaction } = require('../config/db');
const Endpoint = require('../models/Endpoint');

const statuses = [200, 201, 202, 204, 400, 409, 422, 429, 500];

function validateEndpoint(body, creating) {
    validateFields(body, creating ? ['name', 'status'] : ['name', 'status', 'isActive', 'rotate']);
    const changes = {};
    if (creating || body.name !== undefined) {
        check(typeof body.name === 'string' && body.name.trim().length > 0 &&
            body.name.trim().length <= 60 && !/[\u0000-\u001f]/.test(body.name),
            400, 'Use an endpoint name of 1 to 60 characters.');
        changes.name = body.name.trim();
    }
    if (body.status !== undefined) {
        check(statuses.includes(body.status), 400, 'Unsupported response status.');
        changes.status = body.status;
    }
    for (const field of ['isActive', 'rotate']) {
        if (body[field] === undefined) continue;
        check(typeof body[field] === 'boolean', 400, 'Expected a true or false value.');
        changes[field] = body[field];
    }
    check(Object.keys(changes).length, 400, 'Choose a change first.');
    return changes;
}

async function createEndpoint(pool, userId, body) {
    const { name, status = 200 } = validateEndpoint(body, true);
    return transaction(pool, async db => {
        // Serialize concurrent creates for one account before checking its quota.
        await db.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
        const [[row]] = await db.execute(
            'SELECT COUNT(*) AS total FROM endpoints WHERE user_id = ?', [userId]
        );
        check(row.total < 10, 409, 'This workspace already has 10 endpoints.');
        return Endpoint.create(db, userId, name, status);
    });
}

async function updateEndpoint(pool, userId, endpointId, body) {
    const { rotate, ...changes } = validateEndpoint(body, false);
    return transaction(pool, async db => {
        const endpoint = await Endpoint.findOwned(db, userId, endpointId, true);
        return Endpoint.update(db, userId, { ...endpoint, ...changes }, rotate);
    });
}

module.exports = { createEndpoint, updateEndpoint, validateEndpoint };
