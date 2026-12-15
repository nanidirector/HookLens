import { h, useState, useRef, useEffect, button, tool } from './ui.js';
import { samples } from './demo.js';

function field(label, props) {
    return h('label', null, label, h('input', props));
}
function select(label, value, set, choices) {
    return h('label', null, label, h('select', { 'aria-label': label, value, onChange: e => set(e.target.value) },
        choices.map(item => h('option', { key: item, value: item }, item))));
}

export function Dialog({ mode, close, open, submit, endpoint, live, user, row }) {
    const ref = useRef(null);
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);
    const [status, setStatus] = useState(mode === 'settings' ? endpoint.status : 200);
    const [method, setMethod] = useState(mode === 'retest' ? row.method : 'POST');
    const [text, setText] = useState(JSON.stringify(mode === 'retest' ? row.body : samples.Payment, null, 2));
    const [sample, setSample] = useState(mode === 'retest' ? 'Custom' : 'Payment');
    const auth = mode === 'login' || mode === 'register';
    const test = mode === 'send' || mode === 'retest';

    useEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    const actions = {
        create: ['New endpoint', 'Create endpoint'],
        settings: ['Endpoint settings', 'Save changes'],
        login: ['Sign in', 'Sign in'],
        register: ['Create your workspace', 'Create account'],
        remove: ['Delete endpoint?', 'Delete endpoint', 'All request history and the receiver URL will be removed.'],
        clear: ['Clear request history?', 'Clear history', 'This removes every saved request on this endpoint.'],
        deleteRequest: ['Delete request?', 'Delete request', 'This permanently removes this delivery from the inspector.'],
        rotate: ['Replace receiver URL?', 'Rotate URL', 'The existing address will stop accepting requests immediately. Update your senders afterward.'],
        pause: ['Pause endpoint?', 'Pause', 'While paused, this address returns 404 and stores no new deliveries.'],
        resume: ['Resume endpoint?', 'Resume', 'Start accepting deliveries at the same address.'],
        account: ['Your account', 'Sign out'],
        erase: ['Delete account?', 'Delete account', 'This permanently removes all endpoints, captures and sessions. Enter your password to confirm.'],
        reset: ['Reset the demo?', 'Reset demo', 'Local changes will be replaced by the original samples.'],
        send: ['Send test webhook', live ? 'Send webhook' : 'Simulate request'],
        retest: ['Retest delivery', live ? 'Send webhook' : 'Simulate request']
    };
    const [title, action, warning] = actions[mode];
    const destructive = ['remove', 'clear', 'deleteRequest', 'erase'].includes(mode);

    async function handle(event) {
        event.preventDefault();
        if (pending) return;
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        try {
            setPending(true);
            setError('');
            if (test) {
                fields.method = method;
                if (method !== 'GET') {
                    try {
                        fields.body = JSON.parse(text);
                    } catch {
                        throw Error('Check the JSON. Use double quotes and remove trailing commas.');
                    }
                    if (new TextEncoder().encode(JSON.stringify(fields.body)).length > 65536) {
                        throw Error('The payload exceeds 64 KiB.');
                    }
                }
            }
            if (mode === 'settings' || mode === 'create') {
                fields.name = fields.name.trim();
                if (!fields.name) throw Error('Give your endpoint a name.');
                fields.status = Number(status);
            }
            await submit(mode, fields);
        } catch (err) {
            setError(err.message);
        } finally {
            setPending(false);
        }
    }

    return h('dialog', { ref, 'aria-labelledby': 'dialogTitle',
        onCancel: event => { event.preventDefault(); if (!pending) close(); } },
        h('form', { onSubmit: handle },
            h('div', { className: 'row' }, h('h2', { id: 'dialogTitle' }, title),
                h('div', { className: 'spacer' }), tool('Close', close, 'close', pending)),
            warning && h('p', null, warning),
            auth && h('p', null, 'Use a separate test password. This portfolio app is for synthetic webhook data.'),
            auth && field('Email', { name: 'email', autoComplete: 'email', required: true,
                placeholder: 'you@example.com', type: 'email', maxLength: 254 }),
            (auth || mode === 'erase') && field('Password', { name: 'password', type: 'password',
                minLength: 15, maxLength: 128, placeholder: 'At least 15 characters', required: true,
                autoComplete: mode === 'register' ? 'new-password' : 'current-password' }),
            mode === 'account' && h('p', null, user.email, ' · Sessions last 24 hours.'),
            (mode === 'create' || mode === 'settings') && h(React.Fragment, null,
                field('Endpoint name', { name: 'name', required: true, maxLength: 60,
                    defaultValue: mode === 'settings' ? endpoint.name : '', placeholder: 'e.g. Checkout events' }),
                select('HTTP response status', status, setStatus, [200, 201, 202, 204, 400, 409, 422, 429, 500]),
                h('small', null, 'The chosen status is sent after a request is saved. Error codes may cause a sender to retry.')),
            mode === 'settings' && h('div', { className: 'settingActions' },
                button(endpoint.isActive ? 'Pause' : 'Resume', () => open(endpoint.isActive ? 'pause' : 'resume'),
                    endpoint.isActive ? 'pause' : 'play', 'secondary', pending),
                button('Rotate URL', () => open('rotate'), 'refresh', 'secondary', pending),
                button('Delete', () => open('remove'), 'trash', 'flat danger', pending)),
            test && h(React.Fragment, null,
                h('p', null, (live ? 'Sending to ' : 'Simulating locally on ') + endpoint.name +
                    '. Only use test data. Retests send a new request without the original headers or query.'),
                h('div', { className: 'formGrid' },
                    select('Method', method, setMethod, ['POST', 'PUT', 'PATCH', 'DELETE', 'GET']),
                    method !== 'GET' && select('Example', sample, value => {
                        setSample(value);
                        if (samples[value]) setText(JSON.stringify(samples[value], null, 2));
                    }, [...Object.keys(samples), 'Custom'])),
                method !== 'GET' && h('label', null, 'JSON payload', h('textarea', {
                    value: text, spellCheck: false,
                    onChange: e => { setText(e.target.value); setSample('Custom'); }
                }))),
            error && h('div', { role: 'alert', className: 'error' }, error),
            h('footer', { className: 'row' },
                mode === 'account' && button('Delete account', () => open('erase'), null, 'flat danger', pending),
                auth && button(mode === 'login' ? 'Create account' : 'Sign in',
                    () => open(mode === 'login' ? 'register' : 'login'), null, 'flat link', pending),
                h('div', { className: 'spacer' }),
                !auth && button('Cancel', close, null, 'secondary', pending),
                h('button', { type: 'submit', disabled: pending, className: destructive ? 'red' : 'primary' },
                    pending ? 'Working…' : action))));
}
