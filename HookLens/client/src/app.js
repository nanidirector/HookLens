import { h, useEffect, useRef, useState, useMemo, icon, button, tool } from './ui.js';
import { apiOrigin, liveWorkspace, signIn, offline, readSession, remember } from './api.js';
import { demoWorkspace } from './demo.js';
import { Dialog } from './dialogs.js';
import { Inbox, Detail } from './inspector.js';
import { Guide, Analytics } from './pages.js';

function App() {
    const [session, setSession] = useState(readSession);
    const [reset, setReset] = useState(0);
    const [notice, setNotice] = useState('');
    const [dark, setDark] = useState(() => {
        try { return localStorage.getItem('theme') === 'night'; } catch { return false; }
    });

    useEffect(() => {
        document.documentElement.dataset.theme = dark ? 'night' : 'day';
        try { localStorage.setItem('theme', dark ? 'night' : 'day'); } catch { /* optional */ }
    }, [dark]);

    useEffect(() => {
        if (!notice) return;
        const timer = setTimeout(() => setNotice(''), 4000);
        return () => clearTimeout(timer);
    }, [notice]);

    function changeSession(next) {
        remember(next);
        setSession(next);
    }

    return h(React.Fragment, null,
        h(Workspace, { key: session?.user.id || reset, session, changeSession,
            resetDemo: () => setReset(n => n + 1), notify: setNotice, dark, setDark }),
        notice && h('div', { className: 'toast row', role: 'status' }, notice,
            tool('Dismiss', () => setNotice(''), 'close')));
}

function Workspace({ session, changeSession, resetDemo, notify, dark, setDark }) {
    const live = Boolean(session);
    const api = useMemo(() => live ? liveWorkspace(session.token) : demoWorkspace(), [session]);
    const [page, setPage] = useState('Inspector');
    const [endpoints, setEndpoints] = useState([]);
    const [active, setActive] = useState('');
    const [rows, setRows] = useState([]);
    const [selected, setSelected] = useState('');
    const [detail, setDetail] = useState(null);
    const [mode, open] = useState('');
    const [sidebar, setSidebar] = useState(false);
    const [showDetail, setShowDetail] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [detailError, setDetailError] = useState('');
    const [retry, setRetry] = useState(0);
    const last = useRef({});
    const generation = useRef(0);
    const refreshing = useRef(false);
    const [time, tick] = useState(0);
    const ep = endpoints.find(item => item.id === active);
    const current = detail && detail.id === selected && detail.endpointId === active ? detail : null;
    const url = ep && live ? apiOrigin + '/h/' + ep.slug : '';

    function handleError(err, display) {
        if (err.expired) {
            changeSession(null);
            notify('Session expired. Please sign in again.');
        } else display(err.message);
    }

    // Ignore an older poll if the user switched endpoints while it was in flight.
    async function sync(preferred, request, silent = false) {
        if (silent && (refreshing.current || document.querySelector('dialog[open]'))) return;
        const turn = ++generation.current;
        refreshing.current = true;
        if (!silent) setLoading(true);
        try {
            const list = await api.list();
            const next = list.find(item => item.id === (preferred || last.current.id)) || list[0];
            const changed = last.current.id !== next?.id;
            const reload = !silent || changed || last.current.revision !== next?.revision ||
                last.current.total !== next?.total;
            const records = reload && next ? await api.history(next.id) : [];
            if (turn !== generation.current) return;

            setEndpoints(list);
            setActive(next?.id || '');
            if (reload) {
                setRows(records);
                setSelected(prev => {
                    const key = request || (!changed && prev);
                    return records.some(item => item.id === key) ? key : records[0]?.id || '';
                });
                if (changed || !records.length) setShowDetail(false);
                if (!silent) setRetry(n => n + 1);
            }
            last.current = next || {};
            setError('');
        } catch (err) {
            if (turn === generation.current) handleError(err, setError);
        } finally {
            if (turn === generation.current) {
                setLoading(false);
                refreshing.current = false;
            }
        }
    }

    useEffect(() => {
        sync();
        const timer = setInterval(() => {
            if (document.hidden) return;
            tick(t => t + 1);
            if (live) sync(null, null, true);
        }, 6000);
        const wake = () => { if (!document.hidden && live) sync(null, null, true); };
        const escape = e => { if (e.key === 'Escape') setSidebar(false); };
        document.addEventListener('visibilitychange', wake);
        document.addEventListener('keydown', escape);
        return () => {
            generation.current++;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', wake);
            document.removeEventListener('keydown', escape);
        };
    }, [api]);

    useEffect(() => {
        let canceled = false;
        setDetailError('');
        if (selected && active) {
            Promise.resolve().then(() => api.detail(active, selected)).then(record => {
                if (!canceled) setDetail(record);
            }).catch(err => { if (!canceled) handleError(err, setDetailError); });
        } else setDetail(null);
        return () => { canceled = true; };
    }, [api, active, selected, retry]);

    const go = name => {
        setSidebar(false);
        setPage(name);
        setShowDetail(false);
    };

    async function copy(text) {
        try {
            await navigator.clipboard.writeText(text);
            notify('Copied to clipboard');
        } catch {
            notify('Clipboard unavailable. Select the text to copy it manually.');
        }
    }

    async function submit(action, values) {
        const id = ep?.id;
        let next = id;
        let request;
        let message = 'Changes saved';
        if (action === 'login' || action === 'register') {
            const account = await signIn(action, values);
            changeSession(account);
            notify('Your private workspace is ready.');
            return;
        }
        if (action === 'account' || action === 'erase') {
            if (action === 'erase') await api.erase(values.password);
            else {
                try { await api.logout(); }
                catch (err) {
                    changeSession(null);
                    notify('Signed out locally. Server revocation could not be confirmed.');
                    return;
                }
            }
            changeSession(null);
            notify(action === 'account' ? 'Signed out' : 'Account deleted');
            return;
        }
        if (action === 'reset') return resetDemo();
        if (action === 'create') {
            const created = await api.create(values);
            next = created.id;
            go('Inspector');
            message = 'Endpoint created';
        } else if (action === 'settings') {
            await api.update(id, values);
        } else if (action === 'rotate') {
            await api.update(id, { rotate: true });
            message = 'Old endpoint URL revoked';
        } else if (action === 'resume' || action === 'pause') {
            await api.update(id, { isActive: action === 'resume' });
        } else if (action === 'deleteRequest' || action === 'clear') {
            await api.clear(id, action === 'deleteRequest' ? selected : undefined);
            message = 'History updated';
            setShowDetail(false);
        } else if (action === 'remove') {
            await api.remove(id);
            message = 'Endpoint deleted';
        } else if (action === 'send' || action === 'retest') {
            const result = await api.send(ep, values.method, values.body);
            request = result.id;
            go('Inspector');
            message = (live ? 'Captured' : 'Simulated') + ' · HTTP ' + result.status;
        }
        open('');
        await sync(next, request);
        if (request) setShowDetail(true);
        notify(message);
    }

    const signUp = () => open('register');
    const test = ep && button(ep.isActive ? 'Send test' : 'Resume', () => open(ep.isActive ? 'send' : 'resume'),
        ep.isActive ? 'send' : 'play', 'primary');
    const selectEndpoint = id => {
        go('Inspector');
        sync(id);
    };

    return h('div', { className: 'app' },
        sidebar && h('button', { className: 'overlay', 'aria-label': 'Close menu', onClick: () => setSidebar(false) }),
        h('aside', { className: sidebar ? 'open' : '' },
            h('div', { className: 'brand row' }, h('img', { src: '/mark.svg', alt: '' }), 'HookLens'),
            h('nav', null, ['Inspector', 'Analytics', 'Quickstart'].map((name, index) =>
                h('button', { key: name, className: 'nav ' + (page === name ? 'on' : ''),
                    onClick: () => go(name) }, icon(['inbox', 'graph', 'book'][index], 18), name))),
            h('div', { className: 'sideTitle row' }, 'Endpoints', h('div', { className: 'spacer' }),
                tool('New endpoint', () => open('create'), 'plus')),
            h('div', { className: 'endpointList' }, endpoints.map(item =>
                h('button', { key: item.id, className: 'endpoint ' + (active === item.id ? 'selected' : ''),
                    title: item.name, onClick: () => selectEndpoint(item.id) },
                    h('span', { className: 'dot' + (item.isActive ? '' : ' muted') }),
                    h('span', { className: 'truncate' }, item.name),
                    h('span', { className: 'count' }, item.total))),
                button('New endpoint', () => open('create'), 'plus', 'newEndpoint')),
            h('div', { className: 'spacer' }),
            live ? h('div', { className: 'quota' },
                h('span', null, endpoints.length, ' of 10 endpoints'), h('progress', { value: endpoints.length, max: 10 }),
                h('small', null, 'Up to 100 deliveries each · 7 days')) :
                h('div', { className: 'demoCard' },
                    h('strong', { className: 'row' }, icon('spark'), offline ? 'Local playground' : 'Ready for live events?'),
                    h('p', null, offline ? 'Explore sample events in this tab. No API is connected.' :
                        'Create a private URL to receive real webhooks.'),
                    offline ? button('Reset demo', () => open('reset'), 'reset') :
                        button('Create account', signUp, 'arrow', 'link flat')),
            h('div', { className: 'bottom row' },
                live ? button('My account', () => open('account'), 'user', 'flat') :
                    button('Reset samples', () => open('reset'), 'reset', 'flat'),
                h('div', { className: 'spacer' }),
                tool(dark ? 'Use light theme' : 'Use dark theme', () => setDark(!dark), dark ? 'sun' : 'moon'))),
        h('main', null,
            h('header', { className: 'top row' },
                h('div', { className: 'mobile' }, tool('Open menu', () => setSidebar(true), 'menu')),
                h('span', { className: 'wide' }, live ? 'Workspace' : 'Playground'),
                h('span', { className: 'wide slash' }, '/'), h('b', null, page),
                h('div', { className: 'spacer' }),
                live ? h('span', { className: 'sync' }, error ? 'Sync paused' : 'Auto-refresh · 6s') :
                    h('span', { className: 'demoTag' }, 'Demo mode'),
                !offline && (live ? button('Account', () => open('account'), 'user') :
                    button('Sign in', () => open('login'), null, 'secondary'))),
            h('div', { className: 'content' },
                (error || detailError) && h('div', { className: 'row error', role: 'alert' },
                    error || detailError, button('Retry', () => sync(), 'refresh')),
                !ep && (page !== 'Quickstart' || live) && h('section', { className: 'panel empty welcome' },
                    h('h2', null, loading ? 'Connecting to your workspace…' : 'Create a receiver'),
                    !loading && button('New endpoint', () => open('create'), 'plus', 'primary'),
                    live && button('Return to demo', () => changeSession(null), null, 'flat')),
                ep && page !== 'Quickstart' && h(React.Fragment, null,
                    h('div', { className: 'row title' },
                        h('h1', { title: ep.name }, ep.name),
                        h('span', { className: 'badge' + (!ep.isActive ? ' paused' : '') },
                            h('span', { className: 'dot' }), ep.isActive ? 'Active' : 'Paused'),
                        h('div', { className: 'spacer' }),
                        button('Settings', () => open('settings'), 'settings'), test),
                    page === 'Inspector' && h(React.Fragment, null,
                        h('div', { className: 'address row' }, icon('link'),
                            h('span', { className: 'urlLabel' }, live ? 'Endpoint URL' : 'Demo URL'),
                            h('code', { title: url }, live ? url : 'demo://hooklens/h/' + ep.slug),
                            h('div', { className: 'spacer' }),
                            live ? button('Copy URL', () => copy(url), 'copy', 'flat link') :
                                button(offline ? 'Demo guide' : 'Get live URL', offline ? () => go('Quickstart') : signUp,
                                    'arrow', 'flat link')),
                        h('div', { className: 'panes' + (showDetail ? ' reading' : '') },
                            h(Inbox, { key: ep.id, rows, loading, selected, time,
                                pick: key => { setSelected(key); setShowDetail(true); },
                                refresh: () => sync(), clear: () => open('clear'), launchTest: test }),
                            h(Detail, { key: selected, row: current, rows, copy,
                                remove: () => open('deleteRequest'), retest: () => open('retest'),
                                back: () => setShowDetail(false), busy: Boolean(selected && !detailError),
                                load: key => api.detail(ep.id, key) }))),
                    page === 'Analytics' && h(Analytics, { rows, endpoints })),
                page === 'Quickstart' && (!live || ep) && h(Guide, { url, live, copy, start: signUp, test, offline }))),
        mode && h(Dialog, { key: mode, mode, open, close: () => open(''), submit,
            endpoint: ep, user: session?.user, row: current, live }));
}

class ErrorBoundary extends React.Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() {
        if (!this.state.failed) return this.props.children;
        return h('div', { className: 'empty welcome' }, 'The inspector could not open this view.',
            button('Reload', () => location.reload(), 'refresh', 'primary'));
    }
}

ReactDOM.createRoot(document.getElementById('root')).render(h(ErrorBoundary, null, h(App)));
