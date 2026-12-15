const createApp = require('./app');
const { connectDB } = require('./config/db');
const { cleanup } = require('./models/WebhookRequest');

async function startServer() {
    const production = process.env.NODE_ENV === 'production';
    const port = Number(process.env.PORT || 5001);
    const origin = process.env.APP_ORIGIN || (production ? '' : 'http://localhost:' + port);
    if (new URL(origin).origin !== origin || (production && !origin.startsWith('https://'))) {
        throw new Error('Invalid APP_ORIGIN');
    }
    const db = connectDB();
    await db.query('SELECT id FROM endpoints LIMIT 1');
    const app = createApp(db, {
        origin,
        proxy: process.env.TRUST_PROXY === '1',
        serveClient: !production
    });
    const server = app.listen(port, production ? '0.0.0.0' : '127.0.0.1', error => {
        if (error) {
            console.error('Could not listen on port', port, error.code);
            process.exit(1);
        }
        console.log('HookLens listening on port', port);
    });
    server.requestTimeout = 20000;
    server.headersTimeout = 10000;

    const clean = () => cleanup(db).catch(error => console.error('Cleanup failed', error.code));
    clean();
    const timer = setInterval(clean, 60 * 60 * 1000);
    timer.unref();

    function stop() {
        clearInterval(timer);
        setTimeout(() => process.exit(1), 15000).unref();
        server.close(() => db.end().catch(() => process.exit(1)));
    }

    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
}

startServer().catch(error => {
    console.error('Startup failed. Check APP_ORIGIN, database configuration and schema.',
        error.code || 'Invalid settings');
    process.exit(1);
});
