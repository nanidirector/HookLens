const { AppError } = require('../utils/errors');

function errorHandler(error, req, res, next) {
    if (res.headersSent) return next(error);
    let status = 500;
    let message = 'Unexpected server error. Please try again.';

    if (error instanceof AppError) {
        status = error.status;
        message = error.message;
    } else if (error.code === 'ER_DUP_ENTRY') {
        status = 409;
        message = 'That email or endpoint name is already in use.';
    } else if ([400, 413, 415].includes(error.status)) {
        status = error.status;
        message = {
            400: 'Invalid request or malformed JSON.',
            413: 'Request too large. Webhooks are limited to 64 KiB.',
            415: 'Unsupported encoding. Send uncompressed UTF-8.'
        }[status];
    } else if (['ECONNREFUSED', 'ETIMEDOUT', 'ER_LOCK_WAIT_TIMEOUT', 'ER_LOCK_DEADLOCK',
        'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR', 'ECONNRESET', 'EAI_AGAIN', 'ENOTFOUND']
        .includes(error.code) || error.message === 'Queue limit reached.') {
        status = 503;
        message = 'Database temporarily unavailable.';
        res.set('Retry-After', '5');
    }

    if (status >= 500) {
        console.error({ requestId: req.requestId, status, code: error.code || 'SERVER_ERROR' });
    }
    if (status === 401) res.set('WWW-Authenticate', 'Bearer');
    res.status(status).json({ success: false, message, requestId: req.requestId });
}
module.exports = errorHandler;
