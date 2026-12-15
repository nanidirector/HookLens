const express = require('express');
const { receiveWebhook } = require('../controllers/webhookController');
const { check } = require('../utils/errors');
const router = express.Router();

router.all('/:slug', (req, res, next) => {
    check(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(req.method),
        405, 'Unsupported method.');
    next();
}, express.raw({ type: () => true, limit: '64kb', inflate: false }), receiveWebhook);

module.exports = router;
