// Every demo lives only in this page. No request travels to the API.
export const samples = {
    Payment: {
        event: 'payment.captured',
        id: 'evt_82Kr7sA91',
        data: {
            payment_id: 'pay_J8s0rbT4',
            amount: 249900,
            currency: 'INR',
            status: 'captured',
            method: 'upi',
            order_id: 'ord_4902'
        },
        test_mode: true
    },
    Order: { event: 'order.created', id: 'ord_4902', items: 3, country: 'IN' },
    Push: { event: 'push', ref: 'refs/heads/main', commits: [{ message: 'Update the checkout page' }] },
    Subscription: { event: 'subscription.updated', plan: 'Pro', seats: 6 }
};

function payment(state) {
    const sample = samples.Payment;
    return { ...sample, event: 'payment.' + state, id: 'evt_71YsKb2P',
        data: { ...sample.data, status: state } };
}

const examples = [
    ['Payment events', [
        ['POST', samples.Payment, 200, 14],
        ['POST', payment('authorized'), 200, 78],
        ['POST', samples.Order, 201, 240],
        ['PATCH', samples.Subscription, 200, 480],
        ['POST', payment('failed'), 422, 755],
        ['GET', null, 200, 1200],
        ['POST', { event: 'refund.created', amount: 49900 }, 202, 2450],
        ['POST', { event: 'invoice.paid', items: 4 }, 200, 4620],
        ['PUT', { event: 'customer.updated', country: 'IN' }, 200, 6400],
        ['POST', { event: 'order.paid', items: 1 }, 200, 12880],
        ['POST', { event: 'checkout.created', items: 2 }, 200, 23600],
        ['POST', { event: 'payout.sent', amount: 19900 }, 200, 43400]
    ]],
    ['GitHub pushes', [
        ['POST', samples.Push, 200, 65],
        ['POST', { event: 'pull_request.opened', number: 29 }, 200, 400],
        ['POST', { event: 'issues.closed', number: 42 }, 200, 8500]
    ]],
    ['Order updates', [
        ['POST', samples.Order, 201, 53],
        ['PUT', { event: 'order.fulfilled', id: 'ord_4901' }, 200, 620],
        ['PATCH', { event: 'order.updated', id: 'ord_4901' }, 200, 710],
        ['DELETE', { event: 'order.deleted', id: 'ord_4823' }, 200, 7000]
    ]]
];

function clean(key, value) {
    return /pass|token|secret|api.?key|auth|cookie|session|signature|credential|private.?key|cvv|card.?number/i
        .test(key) ? '[REDACTED]' : value;
}

function event(endpointId, method, input, status, seconds = 0) {
    const empty = method === 'GET';
    const text = empty ? '' : JSON.stringify(input);
    const body = empty ? null : JSON.parse(JSON.stringify(input, clean));
    const contentType = empty ? '' : 'application/json';
    const size = new TextEncoder().encode(text).length;
    return {
        id: crypto.randomUUID(), endpointId, method, contentType, size, status, body,
        kind: empty ? 'empty' : 'json',
        label: [body?.event, body?.type].find(v => typeof v === 'string' && v.length <= 96) ||
            (empty ? 'Endpoint check' : 'Webhook request'),
        receivedAt: new Date(Date.now() - seconds * 1000).toISOString(),
        headers: { 'content-type': contentType, 'content-length': size,
            'user-agent': 'HookLens Playground', 'x-hooklens-test': '1' },
        query: seconds ? { source: 'sandbox', version: '1' } : {}
    };
}

export function demoWorkspace() {
    let endpoints = [];
    const events = new Map();

    function find(id) {
        const ep = endpoints.find(e => e.id === id);
        if (!ep) throw Error('Unknown endpoint.');
        return ep;
    }

    function create({ name, status = 200 }) {
        if (endpoints.length === 10) throw Error('This workspace already has 10 endpoints.');
        if (endpoints.some(e => e.name.toLowerCase() === name.toLowerCase())) {
            throw Error('Choose a different endpoint name.');
        }
        const ep = { id: crypto.randomUUID(), name, status, slug: crypto.randomUUID(),
            isActive: true, revision: 0 };
        endpoints.push(ep);
        events.set(ep.id, []);
        return ep;
    }

    for (const [name, history] of examples) {
        const ep = create({ name });
        events.set(ep.id, history.map(args => event(ep.id, ...args)));
    }

    return {
        list: () => endpoints.map(ep => ({ ...ep, total: events.get(ep.id).length })),
        history: id => events.get(id).slice(),
        detail: (id, key) => events.get(id).find(r => r.id === key),
        create,
        update(id, changes) {
            const ep = find(id);
            if (changes.name && endpoints.some(other => other.id !== id &&
                other.name.toLowerCase() === changes.name.toLowerCase())) {
                throw Error('Choose a different endpoint name.');
            }
            if (changes.rotate) ep.slug = crypto.randomUUID();
            else Object.assign(ep, changes);
            ep.revision++;
        },
        remove(id) {
            events.delete(id);
            endpoints = endpoints.filter(ep => ep.id !== id);
        },
        clear(id, key) {
            events.set(id, key ? events.get(id).filter(e => e.id !== key) : []);
            find(id).revision++;
        },
        send(ep, method, body) {
            if (!ep.isActive) throw Error('Resume this endpoint first.');
            const row = event(ep.id, method, body, ep.status);
            events.set(ep.id, [row, ...events.get(ep.id)].slice(0, 100));
            find(ep.id).revision++;
            return row;
        }
    };
}
