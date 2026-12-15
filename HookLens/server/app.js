const express = require('express');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const router = require('./routes');
const webhookRoutes = require('./routes/webhookRoutes');
const rateLimit = require('./middleware/rateLimit');
const errorHandler = require('./middleware/errorHandler');
const { AppError } = require('./utils/errors');

function createApp(db, options = {}) {
    const app = express();
    const origin = options.origin || 'http://localhost:5001';
    app.locals.db = db;
    app.disable('x-powered-by');
    app.set('trust proxy', options.proxy ? 1 : false);

    app.use((req, res, next) => {
        req.requestId = randomUUID();
        res.set({
            'X-Request-Id': req.requestId,
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            'Cache-Control': 'no-store',
            'X-Frame-Options': 'DENY'
        });
        res.vary('Origin');
        if (req.get('Origin') === origin) {
            res.set({
                'Access-Control-Allow-Origin': origin,
                'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-HookLens-Test',
                'Access-Control-Allow-Methods': 'GET, POST, DELETE, PATCH, PUT, HEAD, OPTIONS',
                'Access-Control-Expose-Headers': 'X-HookLens-Id, X-Request-Id, Retry-After',
                'Access-Control-Max-Age': '600'
            });
        }
        if (req.method === 'OPTIONS') return res.sendStatus(204);
        next();
    });

    // Keep public delivery separate from authenticated management and history.
    app.use('/h', rateLimit(150), webhookRoutes);
    app.use('/api', rateLimit(300), express.json({ limit: '12kb', inflate: false }), router);
    if (options.serveClient) {
        app.use(express.static(path.join(__dirname, '../client/dist'), { dotfiles: 'deny' }));
    }

    app.use((req, res, next) => next(new AppError(404, 'Route not found.')));
    app.use(errorHandler);
    return app;
}

module.exports = createApp;
