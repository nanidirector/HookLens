// Serve a browser-only playground without starting MySQL.
import http from 'node:http';
import { readFile } from 'node:fs/promises';

const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' };
http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const name = url.pathname === '/' ? '/index.html' : url.pathname;
    const type = types[name.split('.').at(-1)];
    try {
        if (!type || !/^\/(vendor\/)?[a-z0-9-]+\.[a-z]+$/i.test(name)) throw Error();
        const body = name === '/config.js' ? 'window.HOOKLENS={demoOnly:true,origin:""};' :
            await readFile('dist' + name);
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(body);
    } catch {
        res.writeHead(404).end();
    }
}).listen(5173, '127.0.0.1', () => console.log('Open http://127.0.0.1:5173'));
