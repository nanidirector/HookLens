const { AppError } = require('../utils/errors');

// A per-process guard for a single Render instance. No timers per client.
function rateLimit(limit, period = 60000) {
    const buckets = new Map();
    let sweep = 0;
    return (req, res, next) => {
        const now = Date.now();
        if (now >= sweep) {
            for (const [ip, entry] of buckets) {
                if (entry.until <= now) buckets.delete(ip);
            }
            sweep = now + period;
        }

        let entry = buckets.get(req.ip);
        if (!entry || entry.until <= now) {
            if (buckets.size >= 20000) return next(new AppError(503, 'Server busy.'));
            entry = { count: 0, until: now + period };
            buckets.set(req.ip, entry);
        }

        if (++entry.count > limit) {
            res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)));
            return next(new AppError(429, 'Too many requests. Try again in a minute.'));
        }
        next();
    };
}

module.exports = rateLimit;
