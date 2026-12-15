const { origin, demoOnly } = window.HOOKLENS;
export const apiOrigin = origin || location.origin;
export const offline = demoOnly;

export function readSession() {
    try {
        const session = JSON.parse(sessionStorage.getItem('hooklens'));
        return !offline && session?.token && session?.user ? session : null;
    } catch {
        return null;
    }
}

export function remember(session) {
    try {
        if (session) sessionStorage.setItem('hooklens', JSON.stringify(session));
        else sessionStorage.removeItem('hooklens');
    } catch { /* Storage disabled. Keep the current in-memory session only. */ }
}

async function request(path, token, method = 'GET', body, isWebhook = false) {
    const headers = {};
    if (token && !isWebhook) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (isWebhook) headers['X-HookLens-Test'] = '1';
    let response;
    try {
        response = await fetch(apiOrigin + path, {
            method, headers, body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(65000), credentials: 'omit', redirect: 'error'
        });
    } catch {
        throw Error('Could not reach the API. Check your connection and retry. A cold server may need a minute.');
    }

    // Configured mock errors and 204 responses both carry a receipt header.
    const receipt = response.headers.get('X-HookLens-Id');
    if (isWebhook && receipt) return { id: receipt, status: response.status };
    if (response.status === 204 && !isWebhook) return;
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) {
        const message = result?.message || 'Unexpected API response. Check the deployed API origin.';
        const error = Error(message);
        error.expired = response.status === 401 && Boolean(token) && method !== 'DELETE';
        throw error;
    }
    return result.data;
}

export function signIn(mode, credentials) {
    return request('/api/auth/' + mode, null, 'POST', credentials);
}

export function liveWorkspace(token) {
    const api = (path, method, body) => request('/api/' + path, token, method, body);
    const endpoint = id => 'endpoints/' + id;
    return {
        list: () => api('endpoints'),
        history: id => api(endpoint(id) + '/requests'),
        detail: (id, key) => api(endpoint(id) + '/requests/' + key),
        create: fields => api('endpoints', 'POST', fields),
        update: (id, changes) => api(endpoint(id), 'PATCH', changes),
        remove: id => api(endpoint(id), 'DELETE'),
        clear: (id, key) => api(endpoint(id) + '/requests' + (key ? '/' + key : ''), 'DELETE'),
        send: (ep, method, body) => request('/h/' + ep.slug, null, method, body, true),
        logout: () => api('auth/logout', 'POST'),
        erase: password => api('auth/account', 'DELETE', { password })
    };
}
