// A tiny static build. Only the public API origin belongs in the browser.
import { copyFile, cp, mkdir, rm, writeFile } from 'node:fs/promises';

const origin = (process.env.API_ORIGIN || '').trim().replace(/\/$/, '');
const demoOnly = process.env.DEMO_ONLY === 'true';

if (process.env.VERCEL && !demoOnly && !origin) {
    throw Error('Set API_ORIGIN to the Render HTTPS origin or set DEMO_ONLY=true.');
}
if (origin) {
    const url = new URL(origin);
    if (url.origin !== origin || (url.protocol !== 'https:' &&
        !['http://localhost', 'http://127.0.0.1'].includes(url.protocol + '//' + url.hostname))) {
        throw Error('Use an HTTPS origin without a path for API_ORIGIN.');
    }
}

await rm('dist', { recursive: true, force: true });
await mkdir('dist/vendor', { recursive: true });
await cp('src', 'dist', { recursive: true });
for (const pkg of ['react', 'react-dom']) {
    await copyFile('node_modules/' + pkg + '/umd/' + pkg + '.production.min.js',
        'dist/vendor/' + pkg + '.js');
    await copyFile('node_modules/' + pkg + '/LICENSE', 'dist/vendor/' + pkg + '-LICENSE.txt');
}
await writeFile('dist/config.js', 'window.HOOKLENS = ' + JSON.stringify({ origin, demoOnly }) + ';\n');
console.log('Client built in client/dist');
