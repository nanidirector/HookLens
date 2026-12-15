const fs = require('node:fs/promises');
const path = require('node:path');
const { connectDB } = require('../config/db');

async function migrate(pool) {
    const file = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
    // Only the checked-in DDL file is executed. No client input goes here.
    for (const sql of file.split(';')) {
        if (sql.trim()) await pool.query(sql);
    }
}

async function main() {
    const pool = connectDB();
    try {
        await migrate(pool);
        console.log('HookLens tables are ready.');
    } finally {
        await pool.end();
    }
}

if (require.main === module) {
    main().catch(error => {
        console.error('Migration failed. Check database settings and CREATE privileges.',
            error.code || 'Invalid configuration');
        process.exitCode = 1;
    });
}

module.exports = migrate;
