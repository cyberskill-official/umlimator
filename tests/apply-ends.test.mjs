// apply() and a new line's ends: one to an id that is no card or box is refused with the code validate() gives it
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../lib/umlimator.js';

test('apply() refuses a new line to an id that is no element or box, with validate()\'s code; a line to a box or an end added later in the transaction is fine', () => {
  const m = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [], views: [{ id: 'v', nodeIds: ['a', 'b'], containers: [{ id: 'box', nodeIds: ['b'] }] }] };
  assert.throws(() => apply(m, { op: 'add', element: { id: 'e', from: 'a', to: 'ghost' }, view: 'v' }), e => e.code === 'edge-unknown-end' && /"ghost" is neither a card nor a box/.test(e.message));
  assert.equal(apply(m, { op: 'add', element: { id: 'e', from: 'a', to: 'box' } }).edges.length, 1);
  assert.equal(apply(m, [{ op: 'add', element: { id: 'e', from: 'a', to: 'c' } }, { op: 'add', element: { id: 'c' }, view: 'v' }]).edges.length, 1);
  assert.equal(apply(m, [{ op: 'add', element: { id: 'e', from: 'a', to: 'b' } }, { op: 'delete', id: 'e' }]).edges.length, 0);
});
