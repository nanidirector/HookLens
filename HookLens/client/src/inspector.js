import { h, icon, button, tool, status, age, bytes, pill, useState, useEffect, useMemo, download } from './ui.js';
import { compare } from './diff.js';

const methods = ['POST', 'GET', 'PATCH', 'PUT', 'DELETE', 'HEAD'];

export function Inbox({ rows, loading, selected, pick, refresh, clear, launchTest }) {
    const [search, setSearch] = useState('');
    const [method, setMethod] = useState('');
    const filtered = rows.filter(r => (!method || method === r.method) &&
        [r.label, r.id, r.status, r.method].join(' ').toLowerCase().includes(search.trim().toLowerCase()));

    return h('section', { className: 'panel inbox' },
        h('header', { className: 'row' },
            h('h2', null, 'Requests'), h('span', { className: 'count' }, rows.length),
            h('div', { className: 'spacer' }),
            tool('Refresh requests', refresh, 'refresh', loading),
            tool('Clear history', clear, 'trash', !rows.length)),
        h('div', { className: 'find row' },
            h('label', { className: 'search row' }, icon('search', 16),
                h('input', { type: 'search', placeholder: 'Search requests', 'aria-label': 'Search requests',
                    value: search, onChange: e => setSearch(e.target.value) })),
            h('select', { 'aria-label': 'Filter by method', value: method,
                onChange: e => setMethod(e.target.value) },
                h('option', { value: '' }, 'All methods'),
                methods.map(m => h('option', { key: m }, m)))),
        h('div', { className: 'feed' },
            filtered.map(r => h('button', { key: r.id, className: 'event' + (selected === r.id ? ' chosen' : ''),
                'aria-pressed': selected === r.id, onClick: () => pick(r.id) },
                h('div', { className: 'row' }, pill(r.method),
                    h('strong', null, r.label), h('span', { className: 'spacer' }), status(r.status)),
                h('div', { className: 'meta' }, h('time', { title: new Date(r.receivedAt).toLocaleString() }, age(r.receivedAt)),
                    h('span', null, '·'), bytes(r.size), h('span', null, '·'), r.contentType.split(';')[0] || 'No body'))),
            !filtered.length && h('div', { className: 'empty' }, icon('inbox', 28),
                h('strong', null, loading ? 'Loading…' : rows.length ? 'No matches' : 'Waiting for a delivery'),
                !loading && (rows.length ?
                    button('Reset filters', () => { setSearch(''); setMethod(''); }) : launchTest)))
    );
}

function lineTokens(text) {
    const parts = text.split(/("(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/g);
    return parts.map((part, i) => {
        if (i % 2 === 0) return part;
        const type = part[0] === '"' ? (parts[i + 1]?.startsWith(':') ? 'key' : 'str') : 'num';
        return h('span', { key: i, className: type }, part);
    });
}

export function Code({ value, copy, language = 'JSON' }) {
    const [compact, setCompact] = useState(false);
    const text = language === 'JSON' ? JSON.stringify(value, null, compact ? 0 : 2) : value;
    const lines = useMemo(() => {
        if (text.length > 16000) return h('pre', { className: 'long' }, text);
        return text.split('\n').map((line, i) => h('div', { key: i, className: 'codeLine' },
            h('i', { 'aria-hidden': true }, i + 1),
            h('code', null, language === 'JSON' ? lineTokens(line) : line)));
    }, [text, language]);

    return h('div', { className: 'code' },
        h('div', { className: 'codeBar row' }, icon('code', 16),
            h('b', null, language), h('div', { className: 'spacer' }),
            language === 'JSON' && button(compact ? 'Format' : 'Compact', () => setCompact(!compact), null, 'flat'),
            button('Copy', () => copy(text), 'copy', 'flat')),
        h('div', { className: 'codeScroll', tabIndex: 0 }, lines));
}

const notes = {
    'invalid-json': 'The sender declared JSON but the body could not be parsed. Only metadata was saved.',
    empty: 'This request arrived without a body.',
    omitted: 'This format is not stored. Use test JSON or URL-encoded form data to inspect fields.'
};

function Entries({ entries }) {
    return Object.keys(entries).length ? h('dl', { className: 'entries' },
        Object.entries(entries).map(([key, value]) => h('div', { key },
            h('dt', null, key), h('dd', null, typeof value === 'string' ? value : JSON.stringify(value)))))
        : h('div', { className: 'empty' }, 'No fields in this section.');
}

function DiffView({ row, rows, load }) {
    const others = rows.filter(r => r.id !== row.id && !notes[r.kind]);
    const [target, setTarget] = useState('');
    const from = others.find(r => r.id === target) || others[0];
    const [item, setItem] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        let current = true;
        setError('');
        if (from) Promise.resolve().then(() => load(from.id)).then(value => {
            if (current) setItem(value);
        }).catch(err => { if (current) setError(err.message); });
        return () => { current = false; };
    }, [from?.id]);
    if (!from) return h('div', { className: 'empty' }, 'Capture a second JSON or form payload to compare.');
    const ready = item && item.id === from.id;
    const changes = ready ? compare(item.body, row.body) : [];
    return h('div', { className: 'comparison' },
        h('label', null, 'Compare the selected payload with',
            h('select', { value: from.id, onChange: e => setTarget(e.target.value) },
                others.map(o => h('option', { key: o.id, value: o.id },
                    o.label + '  ·  ' + age(o.receivedAt) + '  ·  ' + o.id.slice(0, 6))))),
        error ? h('p', { className: 'error' }, error) : !ready ? 'Loading…' :
            changes.length ? h('div', { className: 'changes' },
                h('b', null, changes.length, changes.length === 200 ? '+ changes (first 200)' : ' changed fields'),
                changes.map(change => h('article', { key: change.path },
                    h('strong', null, change.path),
                    h('code', { className: 'minus' }, '− ', change.old),
                    h('code', { className: 'plus' }, '+ ', change.next))))
                : h('p', null, 'These payloads match.'),
        h('small', null, 'Minus shows the comparison value. Plus shows the selected request.'));
}

export function Detail({ row, rows, copy, remove, load, retest, back, busy }) {
    const [tab, setTab] = useState('Payload');
    if (!row) return h('section', { className: 'panel detail empty' },
        button('All requests', back, 'inbox', 'mobile secondary'),
        icon('code', 32), h('strong', null, busy ? 'Opening request…' : 'Select a request'),
        h('p', null, 'Its payload, headers and response will appear here.'));
    const tabs = ['Payload', 'Headers', 'Query', 'Response', 'Compare'];
    const counts = { Headers: Object.keys(row.headers).length, Query: Object.keys(row.query).length };
    const notice = notes[row.kind];
    return h('section', { className: 'panel detail' },
        h('header', { className: 'row' },
            button('Requests', back, 'inbox', 'mobile flat'),
            h('h2', { className: 'wide' }, 'Request details'),
            h('div', { className: 'spacer' }),
            button('Retest', retest, 'send', 'flat', row.method === 'HEAD' || (Boolean(notice) && row.method !== 'GET')),
            tool('Download redacted request', () => download(row), 'download'),
            tool('Delete request', remove, 'trash')),
        h('div', { className: 'detailTitle' },
            h('div', { className: 'row' }, pill(row.method), h('h3', null, row.label),
                h('div', { className: 'spacer' }), status(row.status)),
            h('div', { className: 'meta' }, icon('clock', 14), new Date(row.receivedAt).toLocaleString(),
                h('span', null, '·'), bytes(row.size), h('span', null, '·'), row.contentType || 'No content type')),
        h('div', { className: 'tabs' },
            tabs.map(name => h('button', { key: name, 'aria-label': name, className: tab === name ? 'tab active' : 'tab',
                onClick: () => setTab(name), 'aria-pressed': tab === name },
                name, counts[name] !== undefined && h('span', { className: 'count' }, counts[name])))),
        h('div', { className: 'view' },
            tab === 'Payload' && (notice ? h('div', { className: 'empty' }, notice) :
                h(Code, { value: row.body, copy })),
            tab === 'Headers' && h(Entries, { entries: row.headers }),
            tab === 'Query' && h(Entries, { entries: row.query }),
            tab === 'Response' && h('div', { className: 'response' },
                h('p', null, 'Returned HTTP ', row.status, ' after capture.'),
                row.status === 204 || row.method === 'HEAD' ? h('p', null, 'Response has no body.') :
                    h(Code, { value: { captured: true, id: row.id, status: row.status }, copy })),
            tab === 'Compare' && (notice ? h('p', null, notice) :
                h(DiffView, { row, rows, load }))),
        h('footer', { className: 'row' }, h('code', null, 'ID  ', row.id.slice(0, 13), '…'),
            tool('Copy request ID', () => copy(row.id), 'copy'),
            h('div', { className: 'spacer' }), 'Common keys masked'));
}
