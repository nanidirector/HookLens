import { h, button, icon, bytes } from './ui.js';
import { Code } from './inspector.js';

function Breakdown({ rows, field, title }) {
    const counts = new Map();
    for (const row of rows) counts.set(row[field], (counts.get(row[field]) || 0) + 1);
    return h('section', { className: 'panel breakdown' },
        h('h2', null, title),
        [...counts.entries()].map(([name, n]) => h('div', { key: name, className: 'row' },
            h('code', null, name), h('progress', { value: n, max: rows.length }), h('b', null, n))),
        !rows.length && h('p', null, 'Waiting for requests.'));
}

export function Analytics({ rows, endpoints }) {
    const hour = 3600000;
    const now = Date.now();
    const bins = Array(24).fill(0);
    for (const row of rows) {
        const delta = Math.max(0, Math.floor((now - Date.parse(row.receivedAt)) / hour));
        if (delta < 24) bins[23 - delta]++;
    }
    const stats = [
        ['Stored requests', rows.length],
        ['2xx responses', rows.filter(r => r.status < 300).length],
        ['Payload volume', bytes(rows.reduce((sum, row) => sum + row.size, 0))],
        ['Active endpoints', endpoints.filter(ep => ep.isActive).length + ' / ' + endpoints.length]
    ];
    return h('div', { className: 'analytics' },
        h('div', { className: 'stats' }, stats.map(([label, value]) =>
            h('article', { className: 'panel', key: label }, h('span', null, label), h('strong', null, value)))),
        h('section', { className: 'panel chart' },
            h('h2', null, 'Request volume'), h('p', null, 'Last 24 hours · ', bins.reduce((a, b) => a + b, 0), ' stored deliveries'),
            h('div', { className: 'bars' }, bins.map((count, i) => h('div', { key: i,
                title: (23 - i) + '–' + (24 - i) + ' hours ago · ' + count + ' requests',
                style: { height: Math.max(1, 90 * count / Math.max(...bins, 1)) + '%' } },
                count ? h('span', null, count) : null))),
            h('div', { className: 'axis' }, ...['24h ago', '18h', '12h', '6h', 'Now'].map(t => h('span', { key: t }, t)))),
        h('div', { className: 'splits' },
            h(Breakdown, { rows, field: 'method', title: 'HTTP methods' }),
            h(Breakdown, { rows, field: 'status', title: 'Response codes' })),
        h('p', null, 'Counts use the selected endpoint’s retained history. Active endpoints covers the workspace. Simulated errors count as delivered requests.'));
}

export function Guide({ url, live, copy, start, test, offline }) {
    const code = [
        '$url = "' + url + '"',
        '$body = @{ event = "order.paid"; amount = 1200 } | ConvertTo-Json',
        'Invoke-RestMethod -Method Post -Uri $url -ContentType application/json -Body $body'
    ].join('\n');
    return h('article', { className: 'guide panel' },
        h('div', { className: 'row' }, icon('book', 22), h('h2', null, 'From first delivery to diagnosis')),
        h('h3', null, '1. Choose your receiver'),
        h('p', null, live ? 'The address below belongs to your selected endpoint. Share it only with trusted test senders. Anyone with the URL can submit requests.' :
            offline ? 'This preview works entirely in your browser. Choose a sample endpoint from the menu. Reloading resets your changes. Live URLs and accounts are disabled here.' :
            'The demo simulates deliveries inside this page. Reloading resets your changes. Sign in to create real endpoints and store history.'),
        !live && !offline && button('Create account', start, 'arrow', 'primary'),
        h('h3', null, '2. Send a test event'),
        h('p', null, live ? 'Select Send test to submit JSON, or run the following command in PowerShell to send a delivery from your computer.' :
            'Select Send test, edit the sample JSON and choose Simulate request. Look for your new event at the top of the inbox.'),
        live ? h(Code, { value: code, copy, language: 'PowerShell' }) : test,
        h('h3', null, '3. Compare and retry'),
        h('p', null, 'Open a delivery and choose Compare. Retest lets you edit the stored JSON and submit a new request to this endpoint. It leaves out the original headers and query string. Check the payload before sending.'),
        h('p', null, 'Set a mock response in Settings, then send another test. A simulated 500 still creates a record. A real capture failure has no HookLens receipt.'),
        h('h3', null, 'Data boundaries'),
        h('p', null, 'Use invented test data. Common credential keys are masked, but arbitrary sensitive values can still be saved. JSON and URL-encoded forms are normalized. Other bodies and malformed JSON keep metadata only. Raw signatures cannot be verified from the saved view.'),
        h('p', null, 'Live accounts allow 10 endpoints. Each shows up to 100 recent requests for seven days. The body limit is 64 KiB. The dashboard checks for changes every six seconds while visible.'));
}
