class AppError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function check(condition, status, message) {
    if (!condition) throw new AppError(status, message);
}

function requireId(value) {
    check(typeof value === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value),
        404, 'Resource not found.');
    return value;
}

function validateFields(body, allowed) {
    check(body && typeof body === 'object' && !Array.isArray(body) &&
        Object.keys(body).every(field => allowed.includes(field)),
        400, 'Expected a JSON object with supported fields.');
}

module.exports = { AppError, check, requireId, validateFields };
