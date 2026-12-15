const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { transaction } = require('../config/db');
const { check, validateFields } = require('../utils/errors');
const User = require('../models/User');
const Endpoint = require('../models/Endpoint');

const scrypt = promisify(crypto.scrypt);
let hashing = 0;
async function derive(password, salt) {
    check(hashing < 3, 503, 'Sign-in is busy. Try again shortly.');
    hashing++;
    try {
        return await scrypt(password, salt, 32, {
            N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024
        });
    } finally {
        hashing--;
    }
}

function credentials(body) {
    validateFields(body, ['email', 'password']);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    check(email.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email),
        400, 'Enter a valid email address.');
    check(typeof body.password === 'string' && body.password.length >= 15 &&
        body.password.length <= 128, 400, 'Use a password of 15 to 128 characters.');
    return { email, password: body.password };
}

function digest(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

async function issueSession(db, user) {
    const token = crypto.randomBytes(32).toString('base64url');
    await User.startSession(db, user.id, digest(token));
    return { token, user: { id: user.id, email: user.email } };
}

async function register(pool, body) {
    const { email, password } = credentials(body);
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = await derive(password, salt);
    const id = crypto.randomUUID();

    return transaction(pool, async db => {
        await User.create(db, id, email, 's1:' + salt + ':' + hash.toString('hex'));
        await Endpoint.create(db, id, 'My first endpoint', 200);
        return issueSession(db, { id, email });
    });
}

async function verify(pool, body) {
    const { email, password } = credentials(body);
    const user = await User.findByEmail(pool, email);
    const [, salt, expected] = user?.passwordHash.split(':') || [];
    const result = await derive(password, salt || '0'.repeat(32));
    check(user && crypto.timingSafeEqual(result, Buffer.from(expected, 'hex')),
        401, 'Email or password is incorrect.');
    return user;
}

module.exports = { register, verify, issueSession, credentials, digest };
