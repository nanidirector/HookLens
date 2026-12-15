const { digest } = require('../services/authService');
const { check } = require('../utils/errors');
const User = require('../models/User');

module.exports = async function authenticate(req, res, next) {
    const token = /^Bearer ([\w-]{43})$/i.exec(req.get('Authorization') || '')?.[1];
    check(token, 401, 'Please sign in.');
    req.sessionHash = digest(token);
    req.user = await User.findSession(req.app.locals.db, req.sessionHash);
    check(req.user, 401, 'Session expired. Sign in again.');
    next();
};
