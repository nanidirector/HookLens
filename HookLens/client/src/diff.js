// Compare parsed JSON by path, so reordering object keys is not a change.
const missing = Symbol('missing');

export function compare(before, after, limit = 200) {
    const changes = [];
    function visit(a, b, path) {
        if (Object.is(a, b) || changes.length >= limit) return;
        if (a && b && typeof a === 'object' && typeof b === 'object' &&
            Array.isArray(a) === Array.isArray(b)) {
            const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
            for (const key of keys) {
                const escaped = key.replaceAll('~', '~0').replaceAll('/', '~1');
                visit(Object.hasOwn(a, key) ? a[key] : missing,
                    Object.hasOwn(b, key) ? b[key] : missing, path + '/' + escaped);
            }
            return;
        }
        changes.push({ path: path || '(root)',
            old: a === missing ? '—' : JSON.stringify(a),
            next: b === missing ? '—' : JSON.stringify(b) });
    }
    visit(before, after, '');
    return changes;
}
