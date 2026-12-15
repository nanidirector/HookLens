import test from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '../src/diff.js';
import { demoWorkspace } from '../src/demo.js';

test('diff ignores property order, distinguishes null from absence and escapes paths', () => {
    assert.deepEqual(compare({ a: 1, b: 2 }, { b: 2, a: 1 }), []);
    assert.deepEqual(compare({ 'a/b': { '~value': null } }, { 'a/b': {} }),
        [{ path: '/a~1b/~0value', old: 'null', next: '—' }]);
});

test('changed array elements and object-to-array replacements are visible', () => {
    assert.equal(compare([1, 3], [1, 4])[0].path, '/1');
    assert.equal(compare([], {})[0].path, '(root)');
    assert.equal(compare([], [1, 2, 3], 2).length, 2);
});

test('playground data stays isolated in each tab', () => {
    const a = demoWorkspace();
    const b = demoWorkspace();
    const ep = a.list()[0];
    a.clear(ep.id);
    assert.equal(a.history(ep.id).length, 0);
    assert.ok(b.list()[0].total > 0);
});

test('simulated failures create a receipt and redact test credentials', () => {
    const workspace = demoWorkspace();
    const ep = workspace.create({ name: 'Mock errors', status: 500 });
    const result = workspace.send(ep, 'POST', { event: 'charge.failed', password: 'fake' });
    assert.equal(result.status, 500);
    assert.equal(workspace.detail(ep.id, result.id).body.password, '[REDACTED]');
    assert.equal(workspace.history(ep.id).length, 1);
});

test('demo pause, rotation and new request limit', () => {
    const workspace = demoWorkspace();
    const { id, slug } = workspace.list()[0];
    workspace.update(id, { isActive: false });
    assert.throws(() => workspace.send(workspace.list()[0], 'GET'), /Resume/);
    workspace.update(id, { rotate: true });
    assert.notEqual(workspace.list()[0].slug, slug);
    workspace.update(id, { isActive: true });
    for (let i = 0; i < 108; i++) workspace.send(workspace.list()[0], 'GET');
    assert.equal(workspace.history(id).length, 100);
});
