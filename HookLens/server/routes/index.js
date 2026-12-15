const router = require('express').Router();
const auth = require('../controllers/authController');
const authenticate = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');

router.get('/health', async (req, res) => {
    await req.app.locals.db.query('SELECT id FROM endpoints LIMIT 1');
    res.json({ success: true, message: 'HookLens API is ready' });
});

router.post('/auth/register', rateLimit(6), auth.register);
router.post('/auth/login', rateLimit(15), auth.login);
router.get('/auth/me', authenticate, (req, res) => res.json({ success: true, data: req.user }));
router.post('/auth/logout', authenticate, auth.logout);
router.delete('/auth/account', rateLimit(8), authenticate, auth.deleteAccount);
router.use('/endpoints', authenticate, require('./endpointRoutes'));

module.exports = router;
