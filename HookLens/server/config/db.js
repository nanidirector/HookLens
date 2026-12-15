const mysql = require('mysql2/promise');

function connectDB(env = process.env) {
    for (const key of ['DB_HOST', 'DB_USER', 'DB_NAME']) {
        if (!env[key]?.trim()) throw new Error('Missing ' + key);
    }

    const port = Number(env.DB_PORT || 3306);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('Invalid DB_PORT');
    }

    const tls = env.DB_SSL === 'true';
    if (env.NODE_ENV === 'production' && (!tls || !env.DB_PASSWORD)) {
        throw new Error('Production requires DB_SSL=true and a database password');
    }

    return mysql.createPool({
        host: env.DB_HOST,
        port,
        user: env.DB_USER,
        password: env.DB_PASSWORD || '',
        database: env.DB_NAME,
        allowPublicKeyRetrieval: env.NODE_ENV !== 'production' &&
    env.DB_HOST === '127.0.0.1' &&
    env.DB_SSL === 'false',
        ssl: tls ? {
            rejectUnauthorized: true,
            verifyIdentity: true,
            ca: env.DB_CA?.replace(/\\n/g, '\n') || undefined
        } : undefined,
        timezone: 'Z',
        charset: 'utf8mb4',
        connectionLimit: 5,
        maxIdle: 3,
        idleTimeout: 30000,
        connectTimeout: 10000,
        waitForConnections: true,
        queueLimit: 40,
        multipleStatements: false
    });
}

// Run every statement in an operation on the same MySQL connection.
async function transaction(pool, work) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const data = await work(connection);
        await connection.commit();
        return data;
    } catch (error) {
        try {
            await connection.rollback();
        } catch {
            connection.destroy();
        }
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = { connectDB, transaction };
