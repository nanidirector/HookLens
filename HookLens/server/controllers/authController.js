const auth = require('../services/authService');
const User = require('../models/User');
const { check } = require('../utils/errors');

async function register(req, res) {
    const data = await auth.register(req.app.locals.db, req.body);
    res.status(201).json({ success: true, data });
}

async function login(req, res) {
    const db = req.app.locals.db;
    const user = await auth.verify(db, req.body);
    res.json({ success: true, data: await auth.issueSession(db, user) });
}

async function logout(req, res) {
    await User.endSession(req.app.locals.db, req.sessionHash);
    res.sendStatus(204);
}

async function deleteAccount(req, res) {
    const db = req.app.locals.db;
    const user = await auth.verify(db, { email: req.user.email, password: req.body?.password });
    check(user.id === req.user.id, 403, 'Account mismatch.');
    await User.remove(db, req.user.id);
    res.sendStatus(204);
}

module.exports = { register, login, logout, deleteAccount };
