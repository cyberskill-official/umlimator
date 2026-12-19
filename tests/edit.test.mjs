import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { written } from '../umlimator_edit.mjs';
import { cpuMs } from './clock.mjs';

const EDIT = fileURLToPath(new URL('../umlimator_edit.mjs', import.meta.url));
const EDIT_URL = new URL('../umlimator_edit.mjs', import.meta.url).href;
const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

function runEdit(model, steps, source) {
  const payload = source === undefined ? { model, steps } : { model, steps, source };
  const r = spawnSync(process.execPath, [EDIT], { input: JSON.stringify(payload), encoding: 'utf8', timeout: 15000 });
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  return JSON.parse(r.stdout);
}

test('audit 82 [27]: written() falls back cleanly without hanging on unclosed JSON or crashing on empty/non-JSON source', () => {
  const before = { nodes: [{ id: 'a', label: 'A' }], views: [{ id: 'v', nodeIds: ['a'] }] };
  const after = { nodes: [{ id: 'a', label: 'B' }], views: [{ id: 'v', nodeIds: ['a'] }] };
  const fallback = JSON.stringify(after, null, 2) + '\n';

  for (const bad of ['', '   ', '\n\t', 'not json', '{} extra', 'true false']) {
    assert.equal(written(bad, before, after), fallback, JSON.stringify(bad));
  }

  // a guard against a hang, not a measure of speed: 30 s, so a loaded machine that takes seconds to start Node does not fail it
  for (const unclosed of ['{"a": 1', '{"a": "unclosed', '[1', '{1}', '"unclosed\\', '['.repeat(2000)]) {
    const r = spawnSync(process.execPath, [
      '--input-type=module', '-e',
      `import { written } from ${JSON.stringify(EDIT_URL)}; const [src, b, a] = JSON.parse(process.argv[1]); process.stdout.write(written(src, b, a));`,
      JSON.stringify([unclosed, before, after]),
    ], { encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 0, `written(${JSON.stringify(unclosed.slice(0, 20))}) failed: signal=${r.signal} stderr=${r.stderr}`);
    assert.equal(r.stdout, fallback);

    const cli = spawnSync(process.execPath, [EDIT], {
      input: JSON.stringify({ model: before, steps: [{ op: 'set', id: 'a', path: 'label', value: 'B' }], source: unclosed }),
      encoding: 'utf8',
      timeout: 30000,
    });
    assert.equal(cli.status, 0, `stdin written(${JSON.stringify(unclosed.slice(0, 20))}) failed: signal=${cli.signal} stderr=${cli.stderr}`);
    assert.equal(JSON.parse(cli.stdout).text, fallback);
  }

  const kept = JSON.stringify(before, null, 2) + '\n';
  assert.equal(written(kept, before, before), kept);
  assert.equal(JSON.parse(written(kept, before, after)).nodes[0].label, 'B');
});

test('audit 82 [28]: renamed() preserves element.label, command keys, and present sides when custom id matches auto-generated id', () => {
  const mm = {
    schemaVersion: 2,
    nodes: [
      { id: 'root', type: 'mindmap.Topic', label: 'Plan' },
      { id: 'hosting', type: 'mindmap.Topic', label: 'Hosting', parent: 'root' },
      { id: 'staff', type: 'mindmap.Topic', label: 'Staff', parent: 'root' },
    ],
    views: [{ id: 'plan', diagram: 'mindmap', nodeIds: ['root', 'hosting', 'staff'] }],
  };
  const mmWorker = runEdit(mm, [{ tool: 'add_card', view: 'plan', label: 'worker', id: 'worker-node', box: 'root' }]);
  assert.equal(mmWorker.error, undefined);
  assert.deepEqual(mmWorker.model.nodes.find(n => n.id === 'worker-node')?.label, 'worker');

  const mmRight = runEdit(mm, [{ tool: 'add_card', view: 'plan', label: 'right', id: 'mm-right', box: 'root' }]);
  assert.equal(mmRight.error, undefined);
  assert.equal(mmRight.model.nodes.find(n => n.id === 'mm-right')?.label, 'right');
  assert.equal(mmRight.model.views[0].present.hosting.side, 'right');
  assert.equal(mmRight.model.views[0].present.staff.side, 'left');

  for (const kw of ['view', 'parent', 'label', 'op', 'element', 'id']) {
    const res = runEdit(mm, [{ tool: 'add_card', view: 'plan', label: kw, id: `mm-${kw}`, box: 'root' }]);
    assert.equal(res.error, undefined, kw);
    const added = res.model.nodes.find(n => n.id === `mm-${kw}`);
    assert.equal(added?.label, kw, kw);
    assert.equal(res.commands.at(-1).op, 'add', kw);
  }

  for (const [file, view, type] of [
    ['bookshop-order-to-shipment.json', 'order-to-shipment', 'Task'],
    ['uml-communication.json', 'checkout', 'Lifeline'],
    ['fulfil-activity.json', 'fulfil', 'Action'],
    ['buy-book-overview.json', 'buy-book', 'Decision'],
  ]) {
    const res = runEdit(fixture(file), [{ tool: 'add_card', view, label: 'worker', ...(type ? { type } : {}), id: 'worker-node' }]);
    assert.equal(res.error, undefined, file);
    assert.equal(res.model.nodes.find(n => n.id === 'worker-node')?.label, 'worker', file);
  }

  const commMsg = runEdit(fixture('uml-communication.json'), [
    { tool: 'connect', view: 'checkout', from: 'shopper', to: 'storefront', type: 'Call', label: 'm1', id: 'my-msg' },
  ]);
  assert.equal(commMsg.error, undefined);
  assert.equal(commMsg.model.edges.find(e => e.id === 'my-msg')?.label, 'm1');

  const mapModel = { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [], views: [{ id: 'v', nodeIds: ['a', 'b'] }] };
  const mapCard = runEdit(mapModel, [{ tool: 'add_card', view: 'v', label: 'card1', id: 'my-card' }]);
  assert.equal(mapCard.error, undefined);
  assert.equal(mapCard.model.nodes.find(n => n.id === 'my-card')?.label, 'card1');
  const mapEdge = runEdit(mapModel, [{ tool: 'connect', view: 'v', from: 'a', to: 'b', label: 'line1', id: 'my-edge' }]);
  assert.equal(mapEdge.error, undefined);
  assert.equal(mapEdge.model.edges.find(e => e.id === 'my-edge')?.label, 'line1');

  const compRes = runEdit(fixture('uml-component.json'), [
    { tool: 'add_card', view: 'components', type: 'Interface', label: 'interface1', choose: 'Ball', id: 'my-ball' },
  ]);
  assert.equal(compRes.error, undefined);
  assert.equal(compRes.model.nodes.find(n => n.id === 'my-ball')?.label, 'interface1');
  assert.equal(compRes.model.views[0].present['my-ball']?.as, 'ball');

  const seqModel = {
    schemaVersion: 2,
    nodes: [
      { id: 'll1', type: 'uml.Lifeline', label: 'A' },
      { id: 'll2', type: 'uml.Lifeline', label: 'B' },
    ],
    edges: [],
    views: [{
      id: 's',
      diagram: 'uml.sequence',
      nodeIds: ['ll1', 'll2'],
      fragments: [{ id: 'ref1', type: 'uml.InteractionUse', label: 'sub', props: { covers: ['ll1', 'll2'] } }],
    }],
  };
  const seqAdd = runEdit(seqModel, [
    { tool: 'add_card', view: 's', type: 'Lifeline', label: 'lifeline1', id: 'll-custom' },
  ]);
  assert.equal(seqAdd.error, undefined);
  assert.equal(seqAdd.model.nodes.find(n => n.id === 'll-custom')?.label, 'lifeline1');
});

test('audit 82 [13]: connect() forwards choose to the type picker after choosing line kind (uml.InformationFlow and uml.RoleBinding)', () => {
  const ifModel = fixture('order-information-flow.json');

  const ask = runEdit(ifModel, [{ tool: 'connect', view: 'order-flows', from: 'shopper', to: 'payment-provider-component', type: 'Information flow' }]);
  assert.match(ask.error, /^connect asks which: "Order", /);

  const byLabel = runEdit(ifModel, [{ tool: 'connect', view: 'order-flows', from: 'shopper', to: 'payment-provider-component', type: 'Information flow', choose: 'Order', id: 'shopper-pays' }]);
  assert.equal(byLabel.error, undefined);
  assert.deepEqual(byLabel.model.edges.find(e => e.id === 'shopper-pays'), {
    id: 'shopper-pays',
    type: 'uml.InformationFlow',
    from: 'shopper',
    to: 'payment-provider-component',
    props: { conveyed: ['order-info'] },
  });

  const byIndex = runEdit(ifModel, [{ tool: 'connect', view: 'order-flows', from: 'shopper', to: 'payment-provider-component', type: 'uml.InformationFlow', choose: 1 }]);
  assert.equal(byIndex.error, undefined);
  const created = byIndex.commands.find(c => c.op === 'add')?.element;
  assert.equal(created?.type, 'uml.InformationFlow');
  assert.deepEqual(created?.props, { conveyed: ['card-details'] });

  const badEnd = runEdit(ifModel, [{ tool: 'connect', view: 'order-flows', from: 'shopper', to: 'order-info', type: 'Information flow', choose: 'Order' }]);
  assert.equal(badEnd.error, 'connect: An information flow joins two classes, interfaces, components or actors');

  const csModel = fixture('uml-composite-structure.json');
  const rbByLabel = runEdit(csModel, [{ tool: 'connect', view: 'inside', from: 'order-service.orders', to: 'order-events', type: 'Role binding', choose: 'publisher' }]);
  assert.equal(rbByLabel.error, undefined);
  const rb = rbByLabel.commands.find(c => c.op === 'add')?.element;
  assert.equal(rb?.type, 'uml.RoleBinding');
  assert.equal(rb?.label, 'publisher');
});

test('audit 82 [19]: connect() binds SysML constraint parameters and connects SysML/composite part ports', () => {
  const par = fixture('sysml-parametric-frame.json');

  const valToParam = runEdit(par, [{
    tool: 'connect', view: 'range',
    from: 'ebike.emptyConsumption', to: 'ebike.empty->range-equation.consumption',
    type: 'sysml.BindingConnector',
  }]);
  assert.equal(valToParam.error, undefined);
  const e1 = valToParam.commands.find(c => c.op === 'add')?.element;
  assert.deepEqual(e1, {
    id: e1.id,
    type: 'sysml.BindingConnector',
    from: 'ebike.emptyConsumption',
    to: 'range-equation.consumption',
    props: { ends: { to: { part: 'ebike.empty' } } },
  });

  const paramToVal = runEdit(par, [{
    tool: 'connect', view: 'range',
    from: 'ebike.empty->range-equation.consumption', to: 'ebike.emptyConsumption',
    type: 'Binding',
  }]);
  assert.equal(paramToVal.error, undefined);
  const e2 = paramToVal.commands.find(c => c.op === 'add')?.element;
  assert.equal(e2.from, 'ebike.emptyConsumption');
  assert.equal(e2.to, 'range-equation.consumption');
  assert.deepEqual(e2.props, { ends: { to: { part: 'ebike.empty' } } });

  const paramToParam = runEdit(par, [{
    tool: 'connect', view: 'range',
    from: 'ebike.usable->usable-energy.usable', to: 'ebike.empty->range-equation.energy',
    type: 'Binding',
  }]);
  assert.equal(paramToParam.error, undefined);
  assert.deepEqual(paramToParam.commands.find(c => c.op === 'add')?.element.props, {
    ends: { from: { part: 'ebike.usable' }, to: { part: 'ebike.empty' } },
  });

  const uniqueParam = runEdit(par, [{
    tool: 'connect', view: 'range',
    from: 'ebike.batteryCapacity', to: 'usable-energy.capacity',
    type: 'Binding',
  }]);
  assert.equal(uniqueParam.error, undefined);
  assert.deepEqual(uniqueParam.commands.find(c => c.op === 'add')?.element.props, {
    ends: { to: { part: 'ebike.usable' } },
  });

  const ambigParam = runEdit(par, [{
    tool: 'connect', view: 'range',
    from: 'ebike.emptyConsumption', to: 'range-equation.consumption',
    type: 'Binding',
  }]);
  assert.match(ambigParam.error, /more than one part/);
  assert.match(ambigParam.error, /ebike\.empty->range-equation\.consumption/);
  assert.match(ambigParam.error, /ebike\.laden->range-equation\.consumption/);

  const boxRefusal = runEdit(par, [{
    tool: 'connect', view: 'range',
    from: 'ebike.emptyConsumption', to: 'ebike.empty',
    type: 'Binding',
  }]);
  assert.equal(boxRefusal.error, 'connect: A binding joins values and parameters: pick a parameter of empty');

  const frameParam = runEdit(par, [{
    tool: 'connect', view: 'delivery-frame',
    from: 'delivery-range.consumption', to: 'delivery-range.round->range-equation.consumption',
    type: 'Binding',
  }]);
  assert.equal(frameParam.error, undefined);
  assert.deepEqual(frameParam.commands.find(c => c.op === 'add')?.element.props, {
    ends: { to: { part: 'delivery-range.round' } },
  });

  const ibd = fixture('sysml-internal-block.json');

  const portToPort = runEdit(ibd, [{
    tool: 'connect', view: 'inside-ebike',
    from: 'ebike.battery->battery.power', to: 'ebike.motor->motor.phases',
    type: 'sysml.Connector',
  }]);
  assert.equal(portToPort.error, undefined);
  assert.deepEqual(portToPort.commands.find(c => c.op === 'add')?.element, {
    id: portToPort.commands.find(c => c.op === 'add').element.id,
    type: 'sysml.Connector',
    from: 'battery.power',
    to: 'motor.phases',
    props: { ends: { from: { part: 'ebike.battery' }, to: { part: 'ebike.motor' } } },
  });

  const uniquePorts = runEdit(ibd, [{
    tool: 'connect', view: 'inside-ebike',
    from: 'battery.power', to: 'motor.phases',
    type: 'Connector',
  }]);
  assert.equal(uniquePorts.error, undefined);
  assert.deepEqual(uniquePorts.commands.find(c => c.op === 'add')?.element.props, {
    ends: { from: { part: 'ebike.battery' }, to: { part: 'ebike.motor' } },
  });

  const framePort = runEdit(ibd, [{
    tool: 'connect', view: 'inside-ebike',
    from: 'ebike.chargeSocket', to: 'ebike.dock->dock.charge',
    type: 'Connector',
  }]);
  assert.equal(framePort.error, undefined);
  assert.deepEqual(framePort.commands.find(c => c.op === 'add')?.element.props, {
    ends: { to: { part: 'ebike.dock' } },
  });

  const ambigPort = runEdit(ibd, [{
    tool: 'connect', view: 'inside-ebike',
    from: 'ebike.battery->battery.power', to: 'light.power',
    type: 'Connector',
  }]);
  assert.match(ambigPort.error, /more than one part/);
  assert.match(ambigPort.error, /ebike\.frontLight->light\.power/);
  assert.match(ambigPort.error, /ebike\.rearLight->light\.power/);

  const cs = fixture('uml-composite-structure.json');
  const csPorts = runEdit(cs, [{
    tool: 'connect', view: 'inside',
    from: 'order-service.checkout->checkout-flow.charges', to: 'order-service.payments',
    type: 'Connector',
  }]);
  assert.equal(csPorts.error, undefined);
  assert.deepEqual(csPorts.commands.find(c => c.op === 'add')?.element.props, {
    ends: { from: { part: 'order-service.checkout' } },
  });
});

test('audit 83 [7, 8, 26]: timing changes/constraints, c4.dynamic reuse, and sequence operand remove', () => {
  const integ = fixture('integration.json');
  const tmVid = 'dock-latch';

  // [7, 26] add_card Change & Time constraint with custom id; connect Duration constraint bare, with id, and with label
  const addChg = runEdit(integ, [{ tool: 'add_card', view: tmVid, type: 'Change', label: 'Paused @ 50', id: 'w-paused' }]);
  assert.equal(addChg.error, undefined);
  assert.equal(addChg.steps[0].id, 'w-paused');
  const tmAfterChg = addChg.model.views.find(v => v.id === tmVid).timeline;
  assert.equal(tmAfterChg.changes.at(-1).id, 'w-paused');
  assert.equal(tmAfterChg.changes.at(-1).state, 'Paused @ 50');

  const addTc = runEdit(addChg.model, [{ tool: 'add_card', view: tmVid, type: 'Time constraint', label: '{at 50}', box: 'w-paused', id: 'tc-paused' }]);
  assert.equal(addTc.error, undefined);
  assert.equal(addTc.steps[0].id, 'tc-paused');
  assert.equal(addTc.model.views.find(v => v.id === tmVid).timeline.constraints.at(-1).from, 'w-paused');

  const bareDc = runEdit(integ, [{ tool: 'connect', view: tmVid, from: 'w-idle', to: 'w-done', type: 'Duration constraint' }]);
  assert.equal(bareDc.error, undefined);
  assert.ok(typeof bareDc.steps[0].id === 'string' && bareDc.steps[0].id.length > 0);
  assert.equal(bareDc.model.views.find(v => v.id === tmVid).timeline.constraints.at(-1).id, bareDc.steps[0].id);

  const idDc = runEdit(integ, [{ tool: 'connect', view: tmVid, from: 'w-idle', to: 'w-done', type: 'Duration constraint', id: 'dc-total' }]);
  assert.equal(idDc.error, undefined);
  assert.equal(idDc.steps[0].id, 'dc-total');
  assert.equal(idDc.model.views.find(v => v.id === tmVid).timeline.constraints.at(-1).id, 'dc-total');

  const lblDc = runEdit(integ, [{ tool: 'connect', view: tmVid, from: 'w-idle', to: 'w-done', type: 'Duration constraint', label: '{<= 900 ms}', id: 'dc-lbl' }]);
  assert.equal(lblDc.error, undefined);
  assert.equal(lblDc.steps[0].id, 'dc-lbl');
  const dcObj = lblDc.model.views.find(v => v.id === tmVid).timeline.constraints.at(-1);
  assert.equal(dcObj.id, 'dc-lbl');
  assert.equal(dcObj.label, '{<= 900 ms}');

  // [8, 26] rename, remove, set_field on timing changes and constraints (with and without view)
  const renChg = runEdit(integ, [{ tool: 'rename', view: tmVid, id: 'w-idle', label: 'Ready @ 5' }]);
  assert.equal(renChg.error, undefined);
  assert.equal(renChg.model.views.find(v => v.id === tmVid).timeline.changes.find(c => c.id === 'w-idle').state, 'Ready');
  assert.equal(renChg.model.views.find(v => v.id === tmVid).timeline.changes.find(c => c.id === 'w-idle').at, 5);

  const renCon = runEdit(integ, [{ tool: 'rename', id: 'c-wait', label: '{<= 900 ms}' }]);
  assert.equal(renCon.error, undefined);
  assert.equal(renCon.model.views.find(v => v.id === tmVid).timeline.constraints.find(c => c.id === 'c-wait').label, '{<= 900 ms}');

  const sfChg = runEdit(integ, [{ tool: 'set_field', id: 'w-idle', path: 'at', value: 12 }]);
  assert.equal(sfChg.error, undefined);
  assert.equal(sfChg.model.views.find(v => v.id === tmVid).timeline.changes.find(c => c.id === 'w-idle').at, 12);

  const rmChg = runEdit(integ, [{ tool: 'remove', ids: ['w-waiting'], from_model: true }]);
  assert.equal(rmChg.error, undefined);
  assert.equal(rmChg.model.views.find(v => v.id === tmVid).timeline.changes.some(c => c.id === 'w-waiting'), false);

  const rmCon = runEdit(integ, [{ tool: 'remove', view: tmVid, ids: ['c-wait'] }]);
  assert.equal(rmCon.error, undefined);
  assert.equal(rmCon.model.views.find(v => v.id === tmVid).timeline.constraints.some(c => c.id === 'c-wait'), false);

  // [26] c4.dynamic relationship reuse with custom id (and clean refusal with label)
  const c4 = fixture('bookshop-c4.json');
  const dyn = c4.views.find(v => v.diagram === 'c4.dynamic');
  const rel = c4.edges.find(e => e.type === 'c4.Relationship' && dyn.nodeIds.includes(e.from) && dyn.nodeIds.includes(e.to) && dyn.edges.includes(e.id));
  dyn.edges = dyn.edges.filter(x => x !== rel.id);
  const c4Reuse = runEdit(c4, [{ tool: 'connect', view: dyn.id, type: 'c4.Relationship', from: rel.from, to: rel.to, id: 'custom-step-id' }]);
  assert.equal(c4Reuse.error, undefined);
  assert.equal(c4Reuse.steps[0].id, undefined);
  assert.equal(c4Reuse.commands[0].id, undefined);
  assert.ok(c4Reuse.model.views.find(v => v.id === dyn.id).edges.includes(rel.id));
  const c4Lbl = runEdit(c4, [{ tool: 'connect', view: dyn.id, type: 'c4.Relationship', from: rel.from, to: rel.to, label: 'nope' }]);
  assert.equal(c4Lbl.error, 'connect: the change adds no line to label');

  // [26] uml.sequence operand in view.fragments[].members resolved by viewsShowing when view omitted
  const seqMulti = {
    schemaVersion: 2,
    title: 'Seq',
    root: 'seq',
    nodes: [{ id: 'a', type: 'uml.Lifeline', label: 'A' }, { id: 'b', type: 'uml.Lifeline', label: 'B' }],
    edges: [{ id: 'm1', type: 'uml.Message', from: 'a', to: 'b', label: 'go' }],
    views: [
      { id: 'overview', diagram: 'map', title: 'Overview', parent: null, nodeIds: [] },
      { id: 'seq', diagram: 'uml.sequence', title: 'Seq', parent: null, nodeIds: ['a', 'b'], edges: ['m1'],
        fragments: [{ id: 'f1', props: { operator: 'opt' }, members: [{ id: 'op1', label: 'ok' }] }] },
    ],
  };
  const seqRm = runEdit(seqMulti, [{ tool: 'remove', ids: ['op1'], from_model: true }]);
  assert.equal(seqRm.error, undefined);
  assert.deepEqual(seqRm.model.views[1].fragments, []);
});

test('audit 83 [27]: rename and remove handle drawn -> geometry IDs on typed views', () => {
  // uml.composite-structure <part>-><port>
  const cs = fixture('uml-composite-structure.json');
  const csPortGeo = 'order-service.checkout->checkout-flow.requests';
  const csRen = runEdit(cs, [{ tool: 'rename', view: 'inside', id: csPortGeo, label: 'restApi' }]);
  assert.equal(csRen.error, undefined);
  assert.equal(csRen.model.nodes.find(n => n.id === 'checkout-flow').members.find(m => m.id === 'checkout-flow.requests').label, 'restApi');
  const csRm = runEdit(cs, [{ tool: 'remove', view: 'inside', ids: [csPortGeo] }]);
  assert.equal(csRm.error, undefined);
  assert.ok(csRm.commands.some(c => c.op === 'delete'));

  // sysml.internal-block <part>-><port>
  const ibd = fixture('sysml-internal-block.json');
  const ibdPortGeo = 'ebike.battery->battery.charge';
  const ibdRen = runEdit(ibd, [{ tool: 'rename', view: 'inside-ebike', id: ibdPortGeo, label: 'dcOut' }]);
  assert.equal(ibdRen.error, undefined);
  assert.equal(ibdRen.model.nodes.find(n => n.id === 'battery').members.find(m => m.id === 'battery.charge').label, 'dcOut');
  const ibdRm = runEdit(ibd, [{ tool: 'remove', view: 'inside-ebike', ids: [ibdPortGeo] }]);
  assert.equal(ibdRm.error, undefined);
  assert.ok(ibdRm.commands.some(c => c.op === 'delete'));

  // sysml.parametric <cp>-><param>
  const par = fixture('sysml-parametric-frame.json');
  const parGeo = 'ebike.usable->usable-energy.usable';
  const parRen = runEdit(par, [{ tool: 'rename', view: 'range', id: parGeo, label: 'v' }]);
  assert.equal(parRen.error, undefined);
  assert.equal(parRen.model.nodes.find(n => n.id === 'usable-energy').members.find(m => m.id === 'usable-energy.usable').label, 'v');
  const parRm = runEdit(par, [{ tool: 'remove', view: 'range', ids: [parGeo] }]);
  assert.equal(parRm.error, undefined);
  assert.ok(parRm.commands.some(c => c.op === 'delete'));

  // uml.timing ->ruler (including empty string to clear unit) and <lifeline>-><state>, plus view auto-resolution
  const tmMulti = {
    schemaVersion: 2,
    nodes: [{ id: 'l1', type: 'uml.Lifeline', label: 'Worker', props: { states: ['Idle', 'Busy'] } }],
    edges: [],
    views: [
      { id: 'overview', diagram: 'map', title: 'Overview', nodeIds: [] },
      { id: 'tm', diagram: 'uml.timing', title: 'T', nodeIds: ['l1'], timeline: { unit: 'ms', changes: [{ id: 'c1', lifeline: 'l1', at: 0, state: 'Idle' }], constraints: [] } },
    ],
  };
  const rulerSet = runEdit(tmMulti, [{ tool: 'rename', id: '->ruler', label: 's' }]);
  assert.equal(rulerSet.error, undefined);
  assert.equal(rulerSet.model.views[1].timeline.unit, 's');
  const rulerClear = runEdit(tmMulti, [{ tool: 'rename', id: '->ruler', label: '' }]);
  assert.equal(rulerClear.error, undefined);
  assert.equal('unit' in rulerClear.model.views[1].timeline, false);
  const stateRen = runEdit(tmMulti, [{ tool: 'rename', id: 'l1->Idle', label: 'Standby' }]);
  assert.equal(stateRen.error, undefined);
  assert.deepEqual(stateRen.model.nodes[0].props.states, ['Standby', 'Busy']);
  assert.equal(stateRen.model.views[1].timeline.changes[0].state, 'Standby');
  const rulerRm = runEdit(tmMulti, [{ tool: 'remove', view: 'tm', ids: ['->ruler'] }]);
  assert.match(rulerRm.error, /ruler go with their lifeline or view/);

  // sysml.requirement <owner>-><child> and <view>->frame, plus sibling sysml.block-definition <view>->frame
  const rqModel = {
    schemaVersion: 2,
    nodes: [{ id: 'r1', type: 'sysml.Requirement', label: 'R1' }, { id: 'r2', type: 'sysml.Requirement', label: 'R2', parent: 'r1' },
      { id: 'b1', type: 'sysml.Block', label: 'Bike' }],
    edges: [],
    views: [
      { id: 'overview', diagram: 'map', title: 'Overview', nodeIds: [] },
      { id: 'reqs', diagram: 'sysml.requirement', title: 'Init', nodeIds: ['r1', 'r2'] },
      { id: 'bdd', diagram: 'sysml.block-definition', title: 'BDD', nodeIds: ['b1'] },
    ],
  };
  const rqCont = runEdit(rqModel, [{ tool: 'remove', view: 'reqs', ids: ['r1->r2'] }]);
  assert.equal(rqCont.error, undefined);
  assert.equal(rqCont.model.nodes.find(n => n.id === 'r2').parent, undefined);
  const rqFrame = runEdit(rqModel, [{ tool: 'rename', id: 'reqs->frame', label: 'Bike Reqs' }]);
  assert.equal(rqFrame.error, undefined);
  assert.equal(rqFrame.model.views[1].title, 'Bike Reqs');
  const rqFrameClear = runEdit(rqModel, [{ tool: 'rename', id: 'reqs->frame', label: '' }]);
  assert.equal(rqFrameClear.error, undefined);
  assert.equal('title' in rqFrameClear.model.views[1], false);
  const bddFrame = runEdit(rqModel, [{ tool: 'rename', id: 'bdd->frame', label: 'Blocks' }]);
  assert.equal(bddFrame.error, undefined);
  assert.equal(bddFrame.model.views[2].title, 'Blocks');

  const bogus = runEdit(ibd, [{ tool: 'rename', view: 'inside-ebike', id: 'bogus->nope', label: 'x' }]);
  assert.equal(bogus.error, 'rename: "bogus->nope" is not an element');
});

test('audit 83 [28]: add_card with box handles member owners, sel-scoped types, and lane/region auto-placement', () => {
  // Member owner placement + sel-scoped Role + Port on typed Part
  const cs = fixture('uml-composite-structure.json');
  const csPart = runEdit(cs, [{ tool: 'add_card', view: 'inside', type: 'Part', label: 'audit : AuditLog', box: 'order-service' }]);
  assert.equal(csPart.error, undefined);
  assert.ok(csPart.model.nodes.find(n => n.id === 'order-service').members.some(m => m.id === csPart.steps[0].id && m.label === 'audit'));
  const csPortOnPart = runEdit(cs, [{ tool: 'add_card', view: 'inside', type: 'Port', label: 'metrics : Metrics', box: 'order-service.checkout' }]);
  assert.equal(csPortOnPart.error, undefined);
  assert.ok(csPortOnPart.model.nodes.find(n => n.id === 'checkout-flow').members.some(m => m.id === csPortOnPart.steps[0].id));
  const csWithCollab = structuredClone(cs);
  csWithCollab.nodes.push({ id: 'pub-sub', type: 'uml.Collaboration', label: 'PubSub' });
  csWithCollab.views[0].nodeIds.push('pub-sub');
  const csRole = runEdit(csWithCollab, [{ tool: 'add_card', view: 'inside', type: 'Role', label: 'broker : Broker', box: 'pub-sub' }]);
  assert.equal(csRole.error, undefined);
  assert.ok(csRole.model.nodes.find(n => n.id === 'pub-sub').members.some(m => m.id === csRole.steps[0].id));

  const ibd = fixture('sysml-internal-block.json');
  const ibdPart = runEdit(ibd, [{ tool: 'add_card', view: 'inside-ebike', type: 'Part', label: 'display : Display', box: 'ebike' }]);
  assert.equal(ibdPart.error, undefined);
  assert.ok(ibdPart.model.nodes.find(n => n.id === 'ebike').members.some(m => m.id === ibdPart.steps[0].id));

  const par = fixture('sysml-parametric-frame.json');
  const parCp = runEdit(par, [{ tool: 'add_card', view: 'range', type: 'Constraint property', label: 'grade : GradeLimit', box: 'ebike' }]);
  assert.equal(parCp.error, undefined);
  assert.ok(parCp.model.nodes.find(n => n.id === 'ebike').members.some(m => m.id === parCp.steps[0].id));

  // Component Port
  const cp = fixture('uml-component.json');
  const cpPort = runEdit(cp, [{ tool: 'add_card', view: 'components', type: 'Port', label: 'metrics : Metrics', box: 'storefront' }]);
  assert.equal(cpPort.error, undefined);
  assert.ok(cpPort.model.nodes.find(n => n.id === 'storefront').members.some(m => m.id === cpPort.steps[0].id));

  // BPMN Lane, Boundary, and Task auto-placed in pool's lane
  const bz = fixture('bookshop-order-to-shipment.json');
  const bzLane = runEdit(bz, [{ tool: 'add_card', view: 'order-to-shipment', type: 'Lane', label: 'Audit', box: 'bp-shopper' }]);
  assert.equal(bzLane.error, undefined);
  assert.ok(bzLane.model.nodes.find(n => n.id === 'bp-shopper').members.some(m => m.id === bzLane.steps[0].id));
  const bzBe = runEdit(bz, [{ tool: 'add_card', view: 'order-to-shipment', type: 'Boundary', label: '2h', box: 'place-order' }]);
  assert.equal(bzBe.error, undefined);
  const beNode = bzBe.model.nodes.find(n => n.id === bzBe.steps[0].id);
  assert.equal(beNode.props.attachedTo, 'place-order');
  assert.equal(beNode.parent, 'bp-shopper');
  const bzTask = runEdit(bz, [{ tool: 'add_card', view: 'order-to-shipment', type: 'Task', label: 'Inspect', box: 'bp-bookshop' }]);
  assert.equal(bzTask.error, undefined);
  assert.equal(bzTask.model.nodes.find(n => n.id === bzTask.steps[0].id).parent, 'bp-sales');

  // State machine Region (incl. direct substates + custom id) and Initial auto-placed in lone region
  const smLone = {
    schemaVersion: 2,
    nodes: [{ id: 's1', type: 'uml.State', label: 'Active', members: [{ id: 's1.r1', type: 'uml.Region' }] }],
    edges: [],
    views: [{ id: 'sm', diagram: 'uml.state-machine', nodeIds: ['s1'] }],
  };
  const smInit = runEdit(smLone, [{ tool: 'add_card', view: 'sm', type: 'Initial', label: 'init', box: 's1' }]);
  assert.equal(smInit.error, undefined);
  assert.equal(smInit.model.nodes.find(n => n.id === smInit.steps[0].id).parent, 's1.r1');
  const smReg = runEdit(smLone, [{ tool: 'add_card', view: 'sm', type: 'Region', label: 'Sub', box: 's1', id: 'reg-sub' }]);
  assert.equal(smReg.error, undefined);
  assert.ok(smReg.model.nodes.find(n => n.id === 's1').members.some(m => m.id === 'reg-sub' && m.type === 'uml.Region'));

  const smDirect = {
    schemaVersion: 2,
    nodes: [
      { id: 's1', type: 'uml.State', label: 'Active' },
      { id: 'sub1', type: 'uml.State', label: 'Sub1', parent: 's1' },
    ],
    edges: [],
    views: [{ id: 'sm', diagram: 'uml.state-machine', nodeIds: ['s1', 'sub1'] }],
  };
  const smRegDirect = runEdit(smDirect, [{ tool: 'add_card', view: 'sm', type: 'Region', label: 'Second', box: 's1', id: 'reg-second' }]);
  assert.equal(smRegDirect.error, undefined);
  assert.equal(smRegDirect.steps[0].id, 'reg-second');
  const s1After = smRegDirect.model.nodes.find(n => n.id === 's1');
  assert.equal(s1After.members.length, 2);
  assert.equal(s1After.members[1].id, 'reg-second');
  assert.equal(s1After.members[1].type, 'uml.Region');

  // move_to_box on member already in its owner reports already-in-box cleanly
  const mvOwn = runEdit(cs, [{ tool: 'move_to_box', view: 'inside', id: 'order-service.checkout', box: 'order-service' }]);
  assert.equal(mvOwn.error, 'move_to_box: "order-service.checkout" is in "order-service" already');

  // Preserve uml.class add + reparent behavior
  const cls = fixture('mcp-class.json');
  const clsAdd = runEdit(cls, [{ tool: 'add_card', view: 'sales', type: 'Interface', label: 'Invoice', box: 'sales' }]);
  assert.equal(clsAdd.error, undefined);
  assert.deepEqual(clsAdd.commands.map(c => c.op), ['add', 'reparent']);
  assert.equal(clsAdd.commands[1].parent, 'sales');
});

test('audit 84 [4, 19]: add_card with box succeeds when root holds a same-named classifier or package', async () => {
  const { layout, validate } = await import('../lib/umlimator-all.js');
  for (const [diagram, type, label, umlType] of [
    ['uml.class', 'Class', 'Order', 'uml.Class'],
    ['uml.class', 'Package', 'Sub', 'uml.Package'],
    ['uml.package', 'Class', 'Order', 'uml.Class'],
    ['uml.package', 'Package', 'Sub', 'uml.Package'],
    ['sysml.block-definition', 'Package', 'Sub', 'uml.Package'],
  ]) {
    const model = {
      schemaVersion: 2,
      nodes: [
        { id: 'sales', type: 'uml.Package', label: 'sales' },
        { id: 'nested', type: 'uml.Package', label: 'Nested', parent: 'sales' },
        { id: 'root_item', type: umlType, label },
      ],
      edges: [],
      views: [{ id: 'v', diagram, nodeIds: ['sales', 'nested', 'root_item'] }],
    };
    const res = runEdit(model, [{ tool: 'add_card', view: 'v', type, label, box: 'sales' }]);
    assert.equal(res.error, undefined, `${diagram} ${type} ${label}: ${res.error}`);
    assert.deepEqual(res.commands.map(c => c.op), ['add', 'reparent'], `${diagram} ${type}`);
    assert.equal(res.commands[1].parent, 'sales');
    assert.deepEqual(validate(res.model), []);
    assert.ok(layout(res.model, 'v').nodes.length >= 1);

    // nested 2-level box + custom id also works when root holds same name
    const deep = runEdit(model, [{ tool: 'add_card', view: 'v', type, label, box: 'nested', id: 'deep-item' }]);
    assert.equal(deep.error, undefined, `${diagram} nested`);
    assert.equal(deep.steps[0].id, 'deep-item');
    assert.equal(deep.model.nodes.find(n => n.id === 'deep-item')?.parent, 'nested');

    // same name already inside target box is still refused
    const clash = runEdit(res.model, [{ tool: 'add_card', view: 'v', type, label, box: 'sales' }]);
    assert.match(clash.error, /sales has a .* already/);
  }

  // missing box matching generated id refuses cleanly rather than self-parenting
  const mMissing = {
    schemaVersion: 2,
    nodes: [{ id: 'top', type: 'uml.Class', label: 'Order' }],
    edges: [],
    views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['top'] }],
  };
  const missing = runEdit(mMissing, [{ tool: 'add_card', view: 'v', type: 'Class', label: 'Order', box: 'class1' }]);
  assert.equal(missing.error, 'move_to_box: "class1" is not an element');
});

test('audit 84 [34]: pin and unpin drawn member cards on composite-structure, internal-block, and parametric views', async () => {
  const { layout, validate } = await import('../lib/umlimator-all.js');
  for (const [file, vid, memberId, col, row] of [
    ['uml-composite-structure.json', 'inside', 'order-service.checkout', 1, 2],
    ['uml-composite-structure.json', 'inside', 'publish-subscribe.publisher', 4, 2],
    ['sysml-internal-block.json', 'inside-ebike', 'ebike.battery', 1, 2],
    ['sysml-internal-block.json', 'inside-ebike', 'ebike.batteryCapacity', 1, 2],
    ['sysml-parametric-frame.json', 'range', 'ebike.usable', 2, 3.5],
    ['sysml-parametric-frame.json', 'range', 'ebike.batteryCapacity', 2, 3.5],
  ]) {
    const m = fixture(file);
    {
      const pinned = runEdit(m, [{ tool: 'pin', view: vid, id: memberId, col, row }]);
      assert.equal(pinned.error, undefined, `${file} ${memberId} pin: ${pinned.error}`);
      assert.deepEqual(pinned.commands, [{ op: 'set', view: vid, path: ['layout', memberId], value: [col, row] }]);
      assert.deepEqual(pinned.model.views.find(v => v.id === vid).layout[memberId], [col, row]);
      assert.deepEqual(validate(pinned.model).filter(p => p.level === 'error'), []);
      const gPinned = layout(pinned.model, vid);
      assert.deepEqual([gPinned.byId[memberId].col, gPinned.byId[memberId].row], [col, row], `${file} ${memberId} pinned cell`);

      const unpinned = runEdit(pinned.model, [{ tool: 'pin', view: vid, id: memberId }]);
      assert.equal(unpinned.error, undefined, `${file} ${memberId} unpin: ${unpinned.error}`);
      assert.deepEqual(unpinned.commands, [{ op: 'set', view: vid, path: ['layout', memberId] }]);
      assert.equal(Object.hasOwn(unpinned.model.views.find(v => v.id === vid).layout || {}, memberId), false);
    }
  }

  // ports, parameters, communication message rows, and unknown ids remain refused
  const ibd = fixture('sysml-internal-block.json');
  assert.match(runEdit(ibd, [{ tool: 'pin', view: 'inside-ebike', id: 'ebike.battery->battery.power', col: 1, row: 1 }]).error, /is not a card on view/);
  const par = fixture('sysml-parametric-frame.json');
  assert.match(runEdit(par, [{ tool: 'pin', view: 'range', id: 'ebike.usable->usable-energy.capacity', col: 1, row: 1 }]).error, /is not a card on view/);
  const comm = fixture('uml-communication.json');
  assert.match(runEdit(comm, [{ tool: 'pin', view: 'checkout', id: 'cm1', col: 1, row: 1 }]).error, /is not a card on view/);
  assert.match(runEdit(ibd, [{ tool: 'pin', view: 'inside-ebike', id: 'ebike.battery' }]).error, /has no pin on view/);
});

test('audit 85 [14]: C4 move_to_box ignores prototype-key view.diagram and c4.dynamic subject types without crashing', () => {
  const baseC4 = fixture('bookshop-c4.json');
  const protoKeys = ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__'];

  for (const key of protoKeys) {
    const m = structuredClone(baseC4);
    m.nodes.push(
      { id: 'mail', type: 'c4.SoftwareSystem', label: 'Mail', props: { description: 'Email' } },
      { id: 'weird', type: key, label: 'Weird' },
    );
    m.views.push(
      { id: 'badDiagram', title: 'Bad', diagram: key, nodeIds: ['c4-api', 'c4-payments'] },
      { id: 'badDyn', title: 'BadDyn', diagram: 'c4.dynamic', subject: 'weird', nodeIds: ['c4-api', 'c4-payments', 'weird'] },
    );
    // Valid move into Mail succeeds (not listed with c4-api in any view)
    const ok = runEdit(m, [{ tool: 'move_to_box', view: 'c4-containers', id: 'c4-api', box: 'mail' }]);
    assert.equal(ok.error, undefined, `move_to_box valid (${key}): ${ok.error}`);
    assert.equal(ok.model.nodes.find(n => n.id === 'c4-api')?.parent, 'mail');

    // Invalid move into Payments (listed with Storefront in c4-containers) refuses with c4-level domain message, never TypeError
    const bad = runEdit(m, [{ tool: 'move_to_box', view: 'c4-containers', id: 'c4-storefront', box: 'c4-payments' }]);
    assert.match(bad.error, /^move_to_box: An element is not listed with its owner/, `move_to_box invalid (${key})`);
  }

  // Deployment view move_to_box with hostile views in model
  const mDep = {
    schemaVersion: 2,
    nodes: [
      { id: 's1', type: 'c4.SoftwareSystem', label: 'Shop' },
      { id: 'c1', type: 'c4.Container', label: 'API', parent: 's1', props: { description: 'd', technology: 'Node' } },
      { id: 'dn1', type: 'c4.DeploymentNode', label: 'EU' },
      { id: 'dn2', type: 'c4.DeploymentNode', label: 'US' },
      { id: 'ci1', type: 'c4.ContainerInstance', label: 'API', parent: 'dn1', props: { container: 'c1' } },
      { id: 'weird', type: 'constructor', label: 'Weird' },
    ],
    edges: [],
    views: [
      { id: 'vd', title: 'Deploy', diagram: 'c4.deployment', nodeIds: ['dn1', 'dn2', 'ci1'] },
      { id: 'badDiagram', title: 'Bad', diagram: 'constructor', nodeIds: ['ci1', 'dn2'] },
      { id: 'badDyn', title: 'BadDyn', diagram: 'c4.dynamic', subject: 'weird', nodeIds: ['ci1', 'dn2', 'weird'] },
    ],
  };
  const depOk = runEdit(mDep, [{ tool: 'move_to_box', view: 'vd', id: 'ci1', box: 'dn2' }]);
  assert.equal(depOk.error, undefined, depOk.error);
  assert.equal(depOk.model.nodes.find(n => n.id === 'ci1')?.parent, 'dn2');
});

test('audit 85 [20]: BPMN add_card with box and move_to_box refuse nesting Participant, Group, and TextAnnotation', async () => {
  const { validate } = await import('../lib/umlimator-all.js');
  const bz = fixture('bookshop-order-to-shipment.json');

  // add_card with box on Participant, Group, TextAnnotation is refused
  for (const [type, label] of [
    ['bpmn.Participant', 'Nested Pool'],
    ['bpmn.Group', 'Nested Group'],
    ['bpmn.TextAnnotation', 'Nested Note'],
  ]) {
    for (const box of ['bp-take-payment', 'bp-sales', 'bp-shopper', 'pick-pack']) {
      const r = runEdit(bz, [{ tool: 'add_card', view: 'order-to-shipment', type, label, box }]);
      assert.ok(r.error && r.error.startsWith('move_to_box: '), `${type} add_card box=${box}: expected error, got ${JSON.stringify(r.error)}`);
    }
  }

  // move_to_box of existing Participant into Lane, Participant, Task, SubProcess is refused
  for (const box of ['bp-sales', 'bp-shopper', 'bp-take-payment', 'pick-pack']) {
    const r = runEdit(bz, [{ tool: 'move_to_box', view: 'order-to-shipment', id: 'bp-payment-provider', box }]);
    assert.ok(r.error && r.error.startsWith('move_to_box: '), `move_to_box Participant box=${box}: expected error, got ${JSON.stringify(r.error)}`);
  }

  // add_card of Participant without box still succeeds cleanly
  const topPool = runEdit(bz, [{ tool: 'add_card', view: 'order-to-shipment', type: 'bpmn.Participant', label: 'Courier' }]);
  assert.equal(topPool.error, undefined, topPool.error);
  const addedPool = topPool.model.nodes.find(n => n.id === topPool.steps[0].id);
  assert.equal(addedPool?.type, 'bpmn.Participant');
  assert.equal(addedPool?.parent, undefined);

  // move_to_box with box: null clears a pre-existing nested Participant back to top level cleanly
  const malformed = structuredClone(bz);
  malformed.nodes.find(n => n.id === 'bp-payment-provider').parent = 'bp-sales';
  assert.ok(validate(malformed).some(p => p.level === 'error' && p.rule === 'lane-owner' && p.ids.includes('bp-payment-provider')));
  const unnest = runEdit(malformed, [{ tool: 'move_to_box', view: 'order-to-shipment', id: 'bp-payment-provider', box: null }]);
  assert.equal(unnest.error, undefined, unnest.error);
  assert.equal(unnest.model.nodes.find(n => n.id === 'bp-payment-provider')?.parent, undefined);
  assert.deepEqual(validate(unnest.model).filter(p => p.level === 'error'), []);
});

test('audit 86 [20]: rename without view locates and renames map container boxes via viewsShowing()', async () => {
  const { validate } = await import('../lib/umlimator-all.js');
  const minimal = {
    title: 'Map With Box',
    nodes: [{ id: 'a', label: 'A' }],
    edges: [],
    views: [{ id: 'v1', title: 'V1', nodeIds: ['a'], containers: [{ id: 'box1', label: 'Old Box', nodeIds: ['a'] }] }],
  };
  const r1 = runEdit(minimal, [{ tool: 'rename', id: 'box1', label: '  New Box  ' }]);
  assert.equal(r1.error, undefined, r1.error);
  assert.deepEqual(r1.commands, [{ op: 'set', view: 'v1', path: 'containers', value: [{ id: 'box1', label: 'New Box', nodeIds: ['a'] }] }]);
  assert.equal(r1.model.views[0].containers[0].label, 'New Box');
  const rEmpty = runEdit(minimal, [{ tool: 'rename', id: 'box1', label: '   ' }]);
  assert.equal(rEmpty.error, 'rename: a name is not empty');
  const rRm = runEdit(minimal, [{ tool: 'remove', ids: ['box1'], from_model: true }]);
  assert.equal(rRm.error, 'remove: "box1" is not an element');

  // Typed view carrying an ignored containers array must not shadow a map view's container box
  const typedAndMap = {
    schemaVersion: 2,
    nodes: [{ id: 'a', type: 'uml.Class', label: 'A' }],
    edges: [],
    views: [
      { id: 'cls', diagram: 'uml.class', nodeIds: ['a'], containers: [{ id: 'box1', label: 'Ignored', nodeIds: ['a'] }] },
      { id: 'm1', diagram: 'map', nodeIds: ['a'], containers: [{ id: 'box1', label: 'Real Box', nodeIds: ['a'] }] },
    ],
  };
  const rTyped = runEdit(typedAndMap, [{ tool: 'rename', id: 'box1', label: 'Updated Box' }]);
  assert.equal(rTyped.error, undefined, rTyped.error);
  assert.equal(rTyped.commands[0].view, 'm1');
  assert.equal(rTyped.model.views[1].containers[0].label, 'Updated Box');
  assert.equal(rTyped.model.views[0].containers[0].label, 'Ignored');

  // Multiple map views defining the same container box id pick the first map view that shows it
  const twoMaps = {
    nodes: [{ id: 'a', label: 'A' }],
    edges: [],
    views: [
      { id: 'v0', nodeIds: ['a'] },
      { id: 'v1', nodeIds: ['a'], containers: [{ id: 'box1', label: 'First', nodeIds: ['a'] }] },
      { id: 'v2', nodeIds: ['a'], containers: [{ id: 'box1', label: 'Second', nodeIds: ['a'] }] },
    ],
  };
  const rTwo = runEdit(twoMaps, [{ tool: 'rename', id: 'box1', label: 'Renamed First' }]);
  assert.equal(rTwo.error, undefined, rTwo.error);
  assert.equal(rTwo.commands[0].view, 'v1');
  assert.equal(rTwo.model.views[1].containers[0].label, 'Renamed First');
  assert.equal(rTwo.model.views[2].containers[0].label, 'Second');

  // Prototype-key container id and edge touching a map container box without view
  const protoAndEdge = {
    nodes: [{ id: 'a', label: 'A' }],
    edges: [{ id: 'eb', from: 'constructor', to: 'a', label: 'feeds' }],
    views: [{ id: 'v1', nodeIds: ['a'], containers: [{ id: 'constructor', label: 'Proto Box', nodeIds: [] }] }],
  };
  const rProto = runEdit(protoAndEdge, [{ tool: 'rename', id: 'constructor', label: 'Safe Box' }]);
  assert.equal(rProto.error, undefined, rProto.error);
  assert.equal(rProto.model.views[0].containers[0].label, 'Safe Box');
  const rEdge = runEdit(protoAndEdge, [{ tool: 'rename', id: 'eb', label: 'drives' }]);
  assert.equal(rEdge.error, undefined, rEdge.error);
  assert.equal(rEdge.model.edges[0].label, 'drives');

  // Real multi-view integration fixture: rename('rides', 'Ride services') without view matches view='system'
  const integ = fixture('integration.json');
  const rNoView = runEdit(integ, [{ tool: 'rename', id: 'rides', label: 'Ride services' }]);
  const rWithView = runEdit(integ, [{ tool: 'rename', view: 'system', id: 'rides', label: 'Ride services' }]);
  assert.equal(rNoView.error, undefined, rNoView.error);
  assert.deepEqual(rNoView.commands, rWithView.commands);
  assert.deepEqual(rNoView.summary, rWithView.summary);
  assert.deepEqual(validate(rNoView.model).filter(p => p.level === 'error'), []);
});

test('audit 87 [23]: connect() on map views accepts container box endpoints in view.containers', async () => {
  const { validate, layout, check, describe } = await import('../lib/umlimator-all.js');

  // Inline map model: card -> box, box -> card, box -> box (with label, kind, custom id)
  const base = {
    title: 'Map With Boxes',
    nodes: [
      { id: 'api', label: 'API', kind: 'backend' },
      { id: 'db', label: 'DB', kind: 'database' },
      { id: 'redis', label: 'Redis', kind: 'database' },
      { id: 'off', label: 'OffView', kind: 'backend' },
    ],
    edges: [{ id: 'e0', from: 'api', to: 'db', label: 'writes' }],
    views: [
      {
        id: 'v1',
        title: 'Main',
        nodeIds: ['api', 'db', 'redis'],
        containers: [
          { id: 'data', label: 'Data', nodeIds: ['db'] },
          { id: 'cache', label: 'Cache', nodeIds: ['redis'] },
        ],
      },
      {
        id: 'v2',
        title: 'Other',
        nodeIds: ['off'],
        containers: [{ id: 'other-box', label: 'Other Box', nodeIds: ['off'] }],
      },
    ],
  };

  for (const [step, expected] of [
    [{ tool: 'connect', view: 'v1', from: 'api', to: 'data', label: 'reads', kind: 'state' }, { from: 'api', to: 'data', label: 'reads', kind: 'state' }],
    [{ tool: 'connect', view: 'v1', from: 'data', to: 'api', label: 'notifies', kind: 'triggers', id: 'data-api' }, { id: 'data-api', from: 'data', to: 'api', label: 'notifies', kind: 'triggers' }],
    [{ tool: 'connect', view: 'v1', from: 'data', to: 'cache', label: 'syncs', id: 'box-to-box' }, { id: 'box-to-box', from: 'data', to: 'cache', label: 'syncs' }],
  ]) {
    const res = runEdit(base, [step]);
    assert.equal(res.error, undefined, `${step.from}->${step.to}: ${res.error}`);
    const edge = res.model.edges.at(-1);
    for (const [k, v] of Object.entries(expected)) assert.equal(edge[k], v, `${step.from}->${step.to} ${k}`);
    if (step.id) assert.equal(res.steps[0].id, step.id);
    assert.deepEqual(validate(res.model).filter(p => p.level === 'error'), [], `${step.from}->${step.to} validate`);
    assert.ok(layout(res.model, 'v1').edges.some(e => e._id === edge.id), `${step.from}->${step.to} layout`);
    assert.ok(Array.isArray(check(res.model, 'v1')), `${step.from}->${step.to} check`);
    assert.match(describe(res.model, 'v1'), new RegExp(expected.label), `${step.from}->${step.to} describe`);
  }

  // SchemaVersion 2 map view with diagram: 'map' and explicit edges list appends new edge id to view.edges
  const v2Map = {
    schemaVersion: 2,
    title: 'Explicit Map',
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
    edges: [{ id: 'e0', from: 'a', to: 'b', label: 'init' }],
    views: [{
      id: 'm',
      diagram: 'map',
      title: 'M',
      nodeIds: ['a', 'b'],
      edges: ['e0'],
      containers: [{ id: 'box1', label: 'Box 1', nodeIds: ['b'] }],
    }],
  };
  const v2Res = runEdit(v2Map, [{ tool: 'connect', view: 'm', from: 'a', to: 'box1', label: 'feeds', kind: 'feeds', id: 'e-box' }]);
  assert.equal(v2Res.error, undefined, v2Res.error);
  assert.deepEqual(v2Res.model.views[0].edges, ['e0', 'e-box']);
  assert.deepEqual(validate(v2Res.model), []);
  assert.ok(layout(v2Res.model, 'm').edges.some(e => e._id === 'e-box'));

  // Shipped fixtures with map containers (both omitted and explicit view.edges)
  for (const [file, view, from, to, label] of [
    ['integration.json', 'system', 'monitoring', 'rides', 'scrapes'],
    ['integration.json', 'system', 'rides', 'apps', 'serves'],
    ['map-shop.json', 'shop', 'hosts', 'data', 'backs'],
    ['atlas-overview.json', 'machines', 'page', 'handle', 'drives'],
  ]) {
    const fx = fixture(file);
    const r = runEdit(fx, [{ tool: 'connect', view, from, to, label, id: 'fx-box-edge' }]);
    assert.equal(r.error, undefined, `${file} ${view} ${from}->${to}: ${r.error}`);
    assert.equal(r.steps[0].id, 'fx-box-edge');
    assert.deepEqual(validate(r.model).filter(p => p.level === 'error'), [], `${file} ${view} validate`);
    assert.ok(layout(r.model, view).edges.some(e => e._id === 'fx-box-edge' || (Array.isArray(e.ids) && e.ids.includes('fx-box-edge'))), `${file} ${view} layout`);
    assert.ok(Array.isArray(check(r.model, view)), `${file} ${view} check`);
    assert.ok(describe(r.model, view).length > 0, `${file} ${view} describe`);
  }

  // Refusals: off-view card, box from another view, edge id, missing/undefined endpoint with id-less container, colliding custom id, typed-view box
  assert.equal(runEdit(base, [{ tool: 'connect', view: 'v1', from: 'api', to: 'off' }]).error, 'connect: "off" is not a card or box on view "v1"');
  assert.equal(runEdit(base, [{ tool: 'connect', view: 'v1', from: 'api', to: 'other-box' }]).error, 'connect: "other-box" is not an element');
  assert.equal(runEdit(base, [{ tool: 'connect', view: 'v1', from: 'api', to: 'e0' }]).error, 'connect: "e0" is not a card or box on view "v1"');
  assert.equal(runEdit(base, [{ tool: 'connect', view: 'v1', from: 'api', to: 'data', id: 'data' }]).error, 'id "data" is used already');

  const noIdBox = structuredClone(base);
  noIdBox.views[0].containers.push({ label: 'MissingId' });
  assert.equal(runEdit(noIdBox, [{ tool: 'connect', view: 'v1', from: 'api' }]).error, 'connect: undefined is not an element');
  assert.equal(runEdit(noIdBox, [{ tool: 'connect', view: 'v1', from: 'api', to: null }]).error, 'connect: null is not an element');

  const cls = fixture('mcp-class.json');
  assert.match(runEdit(cls, [{ tool: 'connect', view: 'sales', from: 'customer', to: 'payments', type: 'Dependency' }]).error,
    /is not drawn as a card on view "sales" but as a box that holds cards/);
});

test('audit 88 [11]: add_card allows blank or omitted label on name:false and sequence-view-titled entries and keeps explicit Region labels', async () => {
  const { diagramOf, typedEditor } = await import('data:text/javascript;base64,' + Buffer.from(
    readFileSync(new URL('../lib/umlimator-all.js', import.meta.url), 'utf8') + '\nexport { diagramOf, typedEditor };\n',
  ).toString('base64'));
  const { layout, validate, describe } = await import('../lib/umlimator-all.js');
  const { svgOf } = await import('../src/draw/svg.js');
  await import('../src/uml/state.js');

  // 1. Blank and omitted labels succeed on uml.activity, uml.interaction-overview, uml.state-machine, and c4.deployment name:false entries
  const act = fixture('fulfil-activity.json');
  for (const labelProp of [{ label: '' }, {}]) {
    for (const [type, expectedType] of [
      ['Fork', 'uml.ForkNode'],
      ['Initial', 'uml.InitialNode'],
      ['Activity final', 'uml.ActivityFinalNode'],
      ['Flow final', 'uml.FlowFinalNode'],
      ['Join', 'uml.JoinNode'],
    ]) {
      const r = runEdit(act, [{ tool: 'add_card', view: 'fulfil', type, ...labelProp }]);
      assert.equal(r.error, undefined, `activity ${type} ${JSON.stringify(labelProp)}: ${r.error}`);
      const el = r.model.nodes.find(n => n.id === r.steps[0].id);
      assert.equal(el?.type, expectedType);
      assert.equal(el?.label, undefined);
      assert.deepEqual(validate(r.model).filter(p => p.level === 'error'), []);
    }
  }

  const ov = fixture('buy-book-overview.json');
  // Omitted type defaults to first entry (Initial, name: false) and blank/omitted InteractionUse/Interaction default label from sequence view title
  for (const step of [
    { tool: 'add_card', view: 'buy-book', type: 'Initial', label: '' },
    { tool: 'add_card', view: 'buy-book' },
    { tool: 'add_card', view: 'buy-book', type: 'Merge', label: '' },
    { tool: 'add_card', view: 'buy-book', type: 'Fork' },
    { tool: 'add_card', view: 'buy-book', type: 'Join', label: '   ' },
  ]) {
    const r = runEdit(ov, [step]);
    assert.equal(r.error, undefined, `overview ${JSON.stringify(step)}: ${r.error}`);
    assert.equal(r.model.nodes.find(n => n.id === r.steps[0].id)?.label, undefined);
  }
  for (const type of ['Interaction use', 'Inline interaction']) {
    for (const labelProp of [{ label: '' }, {}]) {
      const r = runEdit(ov, [{ tool: 'add_card', view: 'buy-book', type, choose: 0, ...labelProp }]);
      assert.equal(r.error, undefined, `overview ${type} ${JSON.stringify(labelProp)}: ${r.error}`);
      const el = r.model.nodes.find(n => n.id === r.steps[0].id);
      assert.equal(el?.label, 'Find a book');
      assert.equal(el?.opensView, 'find-book');
    }
  }
  // Explicit Merge label is preserved when given
  const ovMergeNamed = runEdit(ov, [{ tool: 'add_card', view: 'buy-book', type: 'Merge', label: 'Converge' }]);
  assert.equal(ovMergeNamed.error, undefined);
  assert.equal(ovMergeNamed.model.nodes.find(n => n.id === ovMergeNamed.steps[0].id)?.label, 'Converge');

  const sm = fixture('order-states.json');
  const smEmpty = {
    schemaVersion: 2,
    nodes: [{ id: 's1', type: 'uml.State', label: 'Empty' }],
    edges: [],
    views: [{ id: 'sm', diagram: 'uml.state-machine', nodeIds: ['s1'] }],
  };
  for (const [modelData, viewId, extra, type, expectedType, expectedKind] of [
    [smEmpty, 'sm', {}, 'Initial', 'uml.Pseudostate', 'initial'],
    [smEmpty, 'sm', { box: 's1' }, 'Shallow history', 'uml.Pseudostate', 'shallowHistory'],
    [smEmpty, 'sm', { box: 's1' }, 'Deep history', 'uml.Pseudostate', 'deepHistory'],
    [sm, 'order-life', {}, 'Fork', 'uml.Pseudostate', 'fork'],
    [sm, 'order-life', {}, 'Join', 'uml.Pseudostate', 'join'],
    [sm, 'order-life', {}, 'Choice', 'uml.Pseudostate', 'choice'],
    [sm, 'order-life', {}, 'Junction', 'uml.Pseudostate', 'junction'],
    [sm, 'order-life', {}, 'Terminate', 'uml.Pseudostate', 'terminate'],
    [sm, 'order-life', {}, 'Final state', 'uml.FinalState', undefined],
  ]) {
    const r = runEdit(modelData, [{ tool: 'add_card', view: viewId, type, label: '', ...extra }]);
    assert.equal(r.error, undefined, `state-machine ${type}: ${r.error}`);
    const el = r.model.nodes.find(n => n.id === r.steps[0].id);
    assert.equal(el?.type, expectedType);
    if (expectedKind) assert.equal(el?.props?.kind, expectedKind);
    assert.equal(el?.label, undefined);
  }

  // Empty/omitted label on c4.deployment Container instance falls back to deployed container name
  const c4 = fixture('bookshop-c4.json');
  const depBlank = runEdit(c4, [{ tool: 'add_card', view: 'c4-deployment', type: 'Container instance', label: '', choose: 0 }]);
  assert.equal(depBlank.error, undefined, depBlank.error);
  const depEl = depBlank.model.nodes.find(n => n.id === depBlank.steps[0].id);
  assert.equal(depEl?.type, 'c4.ContainerInstance');
  assert.ok(typeof depEl?.label === 'string' && depEl.label.length > 0);

  // 2. Explicit label on uml.Region is preserved in model, layout rname, describe(), and rendered SVG
  const smCustoms = runEdit(sm, [
    { tool: 'add_card', view: 'order-life', type: 'Region', box: 'fulfilling', label: 'Customs' },
  ]);
  assert.equal(smCustoms.error, undefined, smCustoms.error);
  const addedRegion = smCustoms.model.nodes.find(n => n.id === 'fulfilling').members.find(m => m.id === smCustoms.steps[0].id);
  assert.equal(addedRegion?.label, 'Customs');
  const smWithSub = runEdit(smCustoms.model, [{ tool: 'add_card', view: 'order-life', type: 'State', box: addedRegion.id, label: 'Duty check' }]);
  assert.equal(smWithSub.error, undefined, smWithSub.error);
  const smGeo = layout(smWithSub.model, 'order-life');
  assert.equal(smGeo.families.find(f => f.id === addedRegion.id)?.rname, 'Customs');
  assert.match(svgOf(smGeo), /<text class="family-title"[^>]*>Customs<\/text>/);
  assert.match(describe(smWithSub.model, 'order-life'), /Customs/);
  assert.deepEqual(validate(smWithSub.model).filter(p => p.level === 'error'), []);

  // Omitted label on uml.Region still creates an unnamed region
  const smAnonReg = runEdit(sm, [{ tool: 'add_card', view: 'order-life', type: 'Region', box: 'fulfilling' }]);
  assert.equal(smAnonReg.error, undefined, smAnonReg.error);
  const anonRegion = smAnonReg.model.nodes.find(n => n.id === 'fulfilling').members.find(m => m.id === smAnonReg.steps[0].id);
  assert.equal(anonRegion?.label, undefined);

  // 3. Named cards and map cards still refuse blank or omitted labels
  assert.equal(runEdit(act, [{ tool: 'add_card', view: 'fulfil', type: 'Action', label: '' }]).error, 'add_card: a card needs a label');
  assert.equal(runEdit(act, [{ tool: 'add_card', view: 'fulfil', type: 'Call behaviour' }]).error, 'add_card: a card needs a label');
  assert.equal(runEdit(fixture('mcp-class.json'), [{ tool: 'add_card', view: 'sales', label: ' ' }]).error, 'add_card: a card needs a label');
  assert.equal(runEdit({ nodes: [{ id: 'a', label: 'A' }], edges: [], views: [{ id: 'v', nodeIds: ['a'] }] }, [{ tool: 'add_card', view: 'v', label: '' }]).error, 'add_card: a card needs a label');

  // 4. Browser 1-arg typedEditor.I.addNode(i) still skips opening the inline prompt for name:false entries
  let promptOpened = 0;
  const cmds = [];
  const bzTypes = diagramOf(fixture('bookshop-order-to-shipment.json').views[0]).elements;
  const startIdx = bzTypes.findIndex(t => t.type === 'bpmn.StartEvent' && t.label === 'Start');
  const I = typedEditor({
    root: { addEventListener() {} }, stage: { addEventListener() {} }, can: () => true, say() {}, status() {},
    editor: () => { promptOpened++; }, picked: () => [], emit: c => cmds.push(...c),
    view: () => 'order-to-shipment', model: () => fixture('bookshop-order-to-shipment.json'),
    geo: () => ({ nodes: [], edges: [], byId: {}, slots: [{ after: 'bp-take-payment', parent: 'bp-sales', x: 0, y: 0 }] }),
    cam: () => ({ s: { cx: 0, cy: 0, k: 1 }, size: () => [800, 600], toWorld: (x, y) => [x, y] }),
    sel: () => null, drawn: () => false, rename() {}, focus() {},
  });
  I.addNode(startIdx);
  assert.equal(promptOpened, 0);
  assert.equal(cmds[0]?.element?.type, 'bpmn.StartEvent');
  assert.equal(cmds[0]?.element?.label, undefined);
});

test('audit 88 [17]: add_card on BPMN events and gateways preserves label, id slug, drawn label, and describe() text', async () => {
  const { layout, validate, describe } = await import('../lib/umlimator-all.js');
  const bz = fixture('bookshop-order-to-shipment.json');

  for (const [step, expectedId, expectedType, extraCheck] of [
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'bpmn.ExclusiveGateway', label: 'In stock?', box: 'bp-sales' }, 'in-stock', 'bpmn.ExclusiveGateway'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'Parallel gateway', label: 'Split work', box: 'bp-sales' }, 'split-work', 'bpmn.ParallelGateway'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'bpmn.BoundaryEvent', label: 'No answer in 2 minutes', box: 'cancel-order' }, 'no-answer-in-2-minutes', 'bpmn.BoundaryEvent', n => n.props?.attachedTo === 'cancel-order'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'Start', label: 'Order submitted', box: 'bp-sales' }, 'order-submitted', 'bpmn.StartEvent'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'Message start', label: 'Webhook received', box: 'bp-sales' }, 'webhook-received', 'bpmn.StartEvent'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'Timer start', label: 'Every morning', box: 'bp-sales' }, 'every-morning', 'bpmn.StartEvent'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'Intermediate catch', label: 'Invoice paid', box: 'bp-sales' }, 'invoice-paid', 'bpmn.IntermediateCatchEvent'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'Intermediate throw', label: 'Receipt sent', box: 'bp-sales' }, 'receipt-sent', 'bpmn.IntermediateThrowEvent'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'End', label: 'All done', box: 'bp-sales' }, 'all-done', 'bpmn.EndEvent'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'Message end', label: 'Reply sent', box: 'bp-sales' }, 'reply-sent', 'bpmn.EndEvent'],
    [{ tool: 'add_card', view: 'order-to-shipment', type: 'Terminate end', label: 'Abort run', box: 'bp-sales' }, 'abort-run', 'bpmn.EndEvent'],
  ]) {
    const r = runEdit(bz, [step]);
    assert.equal(r.error, undefined, `${step.type}: ${r.error}`);
    const el = r.model.nodes.find(n => n.id === r.steps[0].id);
    assert.equal(el?.id, expectedId, `${step.type} id`);
    assert.equal(el?.type, expectedType, `${step.type} type`);
    assert.equal(el?.label, step.label, `${step.type} label`);
    if (extraCheck) assert.ok(extraCheck(el), `${step.type} extraCheck`);
    assert.deepEqual(validate(r.model).filter(p => p.level === 'error'), [], `${step.type} validate`);
    const g = layout(r.model, 'order-to-shipment');
    assert.equal(g.labels?.find(l => l.id === el.id)?.lines.join(' '), step.label, `${step.type} external label drawn`);
    assert.ok(describe(r.model, 'order-to-shipment').includes(step.label), `${step.type} describe`);
  }

  // Omitted or blank label on BPMN event/gateway keeps unnamed palette behavior cleanly
  const unnamedGw = runEdit(bz, [{ tool: 'add_card', view: 'order-to-shipment', type: 'Exclusive gateway', box: 'bp-sales' }]);
  assert.equal(unnamedGw.error, undefined, unnamedGw.error);
  const gwNode = unnamedGw.model.nodes.find(n => n.id === unnamedGw.steps[0].id);
  assert.equal(gwNode?.type, 'bpmn.ExclusiveGateway');
  assert.equal(gwNode?.label, undefined);
});

test('audit 89 [4]: composite structure move_to_box and add_card(box) keep a bound collaboration use in the subject and nothing else in the subject or a collaboration', async () => {
  const { validate } = await import('../lib/umlimator-all.js');
  const cs = (bound = true) => ({
    schemaVersion: 2,
    nodes: [
      { id: 'S', type: 'uml.Class', label: 'Shop', members: [{ id: 'S.a', type: 'uml.Property', label: 'a', props: { valueType: 'A' } }] },
      { id: 'A', type: 'uml.Class', label: 'A' },
      { id: 'C', type: 'uml.Collaboration', label: 'Observer', members: [{ id: 'C.r', type: 'uml.Property', label: 'subject' }] },
      { id: 'u1', type: 'uml.CollaborationUse', label: 'watch', parent: 'S', props: { collaboration: 'Observer' } },
      { id: 'k1', type: 'uml.Comment', label: 'a note' },
      { id: 'cls1', type: 'uml.Class', label: 'Other' },
    ],
    edges: bound ? [{ id: 'b1', type: 'uml.RoleBinding', from: 'S.a', to: 'u1', label: 'subject' }] : [],
    views: [{ id: 'v', diagram: 'uml.composite-structure', subject: 'S', nodeIds: ['S', 'u1', 'C', 'k1', 'cls1'] }],
  });
  const errors = m => validate(m).filter(p => p.level === 'error').map(p => p.rule);
  assert.deepEqual(errors(cs()), []);
  // a bound collaboration use stays in the subject: out of it, or into a collaboration, is refused
  for (const box of [null, 'C', 'cls1']) {
    const r = runEdit(cs(), [{ tool: 'move_to_box', view: 'v', id: 'u1', box }]);
    assert.match(r.error || '', /binding-ends/, `u1 -> ${box}`);
  }
  // unbound: out of the subject is the default; into a collaboration or another class still refused
  const out = runEdit(cs(false), [{ tool: 'move_to_box', view: 'v', id: 'u1', box: null }]);
  assert.equal(out.error, undefined, out.error);
  assert.deepEqual(out.commands, [{ op: 'reparent', id: 'u1', parent: null }]);
  assert.match(runEdit(cs(false), [{ tool: 'move_to_box', view: 'v', id: 'u1', box: 'C' }]).error || '', /binding-ends/);
  // and back into the subject
  const back = runEdit(out.model, [{ tool: 'move_to_box', view: 'v', id: 'u1', box: 'S' }]);
  assert.equal(back.error, undefined, back.error);
  assert.deepEqual(errors(back.model), []);
  // a comment, a class or a collaboration is drawn in neither the subject nor a collaboration: refused
  for (const [id, box] of [['k1', 'S'], ['k1', 'C'], ['cls1', 'S'], ['cls1', 'C'], ['C', 'S']]) {
    const r = runEdit(cs(), [{ tool: 'move_to_box', view: 'v', id, box }]);
    assert.match(r.error || '', /cannot be owned by/, `${id} -> ${box}`);
  }
  for (const [type, box] of [['Comment', 'S'], ['Collaboration', 'C'], ['Collaboration use', 'C']]) {
    const r = runEdit(cs(), [{ tool: 'add_card', view: 'v', type, label: type === 'Collaboration use' ? 'w2 : Observer' : 'X', box }]);
    assert.ok(r.error, `add_card ${type} into ${box}: ${JSON.stringify(r.commands)}`);
  }
  // what the subject draws still goes in: a collaboration use added into the subject
  const use = runEdit(cs(), [{ tool: 'add_card', view: 'v', type: 'Collaboration use', label: 'w2 : Observer', box: 'S' }]);
  assert.equal(use.error, undefined, use.error);
  assert.equal(use.model.nodes.find(n => n.id === 'w2')?.parent, 'S');
});

test('audit 89 [19]: rename, remove and set_field without view use the typed view that draws the element before a map or mindmap that lists it', () => {
  const overview = ids => ({ id: 'overview', title: 'Overview', nodeIds: ids });
  // a BPMN lane: the pool listed first by a map overview; remove keeps what the lane held (bzRemove), not a cascade delete
  const bp = {
    schemaVersion: 2,
    nodes: [
      { id: 'pool', type: 'bpmn.Participant', label: 'Shop', members: [{ id: 'sales', type: 'bpmn.Lane', label: 'Sales' }, { id: 'ship', type: 'bpmn.Lane', label: 'Shipping' }] },
      { id: 'start', type: 'bpmn.StartEvent', label: 'Order', parent: 'sales' },
      { id: 'task', type: 'bpmn.Task', label: 'Pack', parent: 'ship' },
    ],
    edges: [{ id: 'f1', type: 'bpmn.SequenceFlow', from: 'start', to: 'task' }],
    views: [overview(['pool']), { id: 'mm', diagram: 'mindmap', nodeIds: ['pool'] }, { id: 'proc', diagram: 'bpmn', nodeIds: ['pool', 'start', 'task'] }],
  };
  const lane = runEdit(bp, [{ tool: 'remove', ids: ['sales'], from_model: true }]);
  assert.equal(lane.error, undefined, lane.error);
  assert.deepEqual(lane.model.nodes.map(n => n.id), ['pool', 'start', 'task']);
  assert.deepEqual(lane.commands, runEdit(bp, [{ tool: 'remove', view: 'proc', ids: ['sales'], from_model: true }]).commands);
  // a requirement listed by a map overview first: rqRemove keeps its children
  const rq = {
    schemaVersion: 2,
    nodes: [
      { id: 'top', type: 'sysml.Requirement', label: 'Shop', props: { reqId: 'R1', text: 'sells' } },
      { id: 'ordering', type: 'sysml.Requirement', label: 'Ordering', parent: 'top', props: { reqId: 'R2', text: 'orders' } },
      { id: 'search', type: 'sysml.Requirement', label: 'Search', parent: 'ordering', props: { reqId: 'R3', text: 'finds' } },
    ],
    edges: [],
    views: [overview(['ordering']), { id: 'reqs', diagram: 'sysml.requirement', nodeIds: ['top', 'ordering', 'search'] }],
  };
  const req = runEdit(rq, [{ tool: 'remove', ids: ['ordering'], from_model: true }]);
  assert.equal(req.error, undefined, req.error);
  assert.deepEqual(req.model.nodes.map(n => n.id), ['top', 'search']);
  assert.equal(req.model.nodes.find(n => n.id === 'search').parent, 'top');
  // a link's rename by the object type's rules: a stereotype written as a name is refused as nothing to change
  const ob = {
    schemaVersion: 2,
    nodes: [{ id: 'o1', type: 'uml.InstanceSpecification', label: 'alice' }, { id: 'o2', type: 'uml.InstanceSpecification', label: 'bob' }],
    edges: [{ id: 'lnk', type: 'uml.Link', from: 'o1', to: 'o2', label: '', props: { association: 'orders', stereotypes: ['rel'] } }],
    views: [overview(['o1', 'o2']), { id: 'obj', diagram: 'uml.object', nodeIds: ['o1', 'o2'] }],
  };
  assert.equal(runEdit(ob, [{ tool: 'rename', id: 'lnk', label: '\u00abrel\u00bb' }]).error, 'rename: nothing to change');
  // a port of a component: the component view, not a package view listed first that does not draw ports
  const cp = {
    schemaVersion: 2,
    nodes: [{ id: 'c1', type: 'uml.Component', label: 'Auth', members: [{ id: 'c1.p', type: 'uml.Port', label: 'p' }] }],
    edges: [],
    views: [overview(['c1']), { id: 'pk', diagram: 'uml.package', nodeIds: ['c1'] }, { id: 'cmp', diagram: 'uml.component', nodeIds: ['c1'] }],
  };
  const port = runEdit(cp, [{ tool: 'rename', id: 'c1.p', label: 'q : Api' }]);
  assert.deepEqual(port.commands, runEdit(cp, [{ tool: 'rename', view: 'cmp', id: 'c1.p', label: 'q : Api' }]).commands);
  assert.notEqual(port.model.nodes[0].members[0].label, 'q : Api');
  // set_field by the class type's field hook: an interface is refused as an association class
  const cl = {
    schemaVersion: 2,
    nodes: [{ id: 'iface', type: 'uml.Interface', label: 'I' }, { id: 'k', type: 'uml.Class', label: 'K' }],
    edges: [{ id: 'e1', type: 'uml.Association', from: 'iface', to: 'k' }],
    views: [overview(['iface', 'k']), { id: 'cls', diagram: 'uml.class', nodeIds: ['iface', 'k'] }],
  };
  assert.match(runEdit(cl, [{ tool: 'set_field', id: 'iface', path: 'props.associationClass', value: 'e1' }]).error || '', /association-class/);
  // a map-only element still edits on the map view
  const plain = { nodes: [{ id: 'a', label: 'A' }], edges: [], views: [{ id: 'v', nodeIds: ['a'] }] };
  assert.equal(runEdit(plain, [{ tool: 'rename', id: 'a', label: 'B' }]).model.nodes[0].label, 'B');
});

test('Findings [3, 4]: umlimator_edit.mjs set_field refuses cleared-label collisions and typedEditor renders inherited enum tag select', async () => {
  const clashModel = {
    schemaVersion: 2,
    nodes: [
      { id: 'c1', type: 'uml.Class', label: 'Order' },
      { id: 'Order', type: 'uml.Class', label: 'OrderV2' },
      { id: 'p1', type: 'uml.Package', label: 'Billing' },
      { id: 'Billing', type: 'uml.Package', label: 'BillingV2' },
      { id: 'prof', type: 'uml.Profile', label: 'P' },
      { id: 's1', type: 'uml.Stereotype', label: 'Entity', parent: 'prof' },
      { id: 'Entity', type: 'uml.Stereotype', label: 'EntityV2', parent: 'prof' },
    ],
    edges: [],
    views: [
      { id: 'vc', diagram: 'uml.class', nodeIds: ['c1', 'Order'] },
      { id: 'vp', diagram: 'uml.package', nodeIds: ['p1', 'Billing'] },
      { id: 'vpr', diagram: 'uml.profile', nodeIds: ['prof', 's1', 'Entity'] },
    ],
  };
  for (const [view, id, value, pat] of [
    ['vc', 'Order', '', /classifier named Order already/],
    ['vc', 'Order', undefined, /classifier named Order already/],
    ['vp', 'Billing', '', /package named Billing already/],
    ['vpr', 'Entity', '', /stereotype entity already/],
  ]) {
    const res = runEdit(clashModel, [{ tool: 'set_field', view, id, path: 'label', ...(value !== undefined ? { value } : {}) }]);
    assert.match(res.error || '', pat, `${view} ${id}`);
  }
  const okM = {
    schemaVersion: 2,
    nodes: [{ id: 'UniqueId', type: 'uml.Class', label: 'TempLabel' }],
    edges: [],
    views: [{ id: 'vc', diagram: 'uml.class', nodeIds: ['UniqueId'] }],
  };
  const cleared = runEdit(okM, [{ tool: 'set_field', view: 'vc', id: 'UniqueId', path: 'label', value: '' }]);
  assert.equal(cleared.error, undefined);

  await import('../lib/umlimator-all.js');
  await import('../src/map/typed.js');
  await import('../src/typed/edit.js');
  await import('../src/uml/profile.js');
  const { layout } = await import('../src/map/api.js');
  const { typedEditor } = await import('../src/canvas/edit.js');
  const m = {
    schemaVersion: 2,
    nodes: [
      { id: 'p1', type: 'uml.Profile', label: 'BaseProf' },
      { id: 'en', type: 'uml.Enumeration', label: 'Tier', parent: 'p1', members: [{ id: 'l1', type: 'uml.EnumerationLiteral', label: 'GOLD' }, { id: 'l2', type: 'uml.EnumerationLiteral', label: 'SILVER' }] },
      { id: 's1', type: 'uml.Stereotype', label: 'Base', parent: 'p1', members: [{ id: 't1', type: 'uml.Property', label: 'tier', props: { valueType: 'Tier', multiplicity: '0..1' } }] },
      { id: 'mc', type: 'uml.MetaclassReference', label: 'Class', parent: 'p1' },
      { id: 'p2', type: 'uml.Profile', label: 'AppProf' },
      { id: 's2', type: 'uml.Stereotype', label: 'Sub', parent: 'p2' },
      { id: 'pkg', type: 'uml.Package', label: 'App' },
      { id: 'c', type: 'uml.Class', label: 'Svc', parent: 'pkg', props: { stereotypes: ['Sub'], tags: { Sub: { tier: 'GOLD' } } } },
    ],
    edges: [
      { id: 'ex', type: 'uml.Extension', from: 's1', to: 'mc' },
      { id: 'g', type: 'uml.Generalization', from: 's2', to: 's1' },
      { id: 'pa', type: 'uml.ProfileApplication', from: 'pkg', to: 'p2' },
    ],
    views: [{ id: 'v', diagram: 'uml.profile', nodeIds: ['p1', 'en', 's1', 'mc', 'p2', 's2', 'pkg', 'c'] }],
  };
  const mk = tag => ({
    tagName: tag.toUpperCase(), _html: '', children: [], dataset: {}, style: {}, hidden: false,
    setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {},
    appendChild(x) { this.children.push(x); return x; }, remove() {},
    querySelector(s) { const k = s.match(/^\.([\w-]+)$/); return k ? this.children.find(c => (c.className || '').split(/\s+/).includes(k[1])) || null : null; },
    querySelectorAll: () => [], contains: () => false,
    set innerHTML(h) { this._html = h; if (tag === 'aside') for (const [, cls] of h.matchAll(/<section class="([^"]+)"/g)) { const sec = mk('section'); sec.className = cls; this.children.push(sec); } },
    get innerHTML() { return this._html; },
  });
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: mk };
  try {
    const host = mk('div'), st = mk('div'); host.appendChild(st);
    typedEditor({
      root: host, stage: st, can: () => true, model: () => m, view: () => 'v',
      sel: () => ({ type: 'node', id: 'c', view: 'v' }), picked: () => [{ type: 'node', id: 'c', view: 'v' }],
      geo: () => layout(m, 'v'), cam: () => ({ s: { cx: 0, cy: 0, k: 1 } }), toWorld: (x, y) => [x, y],
      emit() {}, status() {}, say() {}, drawn: () => true, touch() {},
    }).mount();
    const html = host.querySelector('.um-editor')?.querySelector('.um-props')?.innerHTML || '';
    assert.match(html, /<select[^>]*data-key="p:Sub:tier"[^>]*>.*<option value="GOLD" selected>GOLD<\/option><option value="SILVER">SILVER<\/option><\/select>/);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('Finding [24]: typedEditor put() preserves focus across removed member rows, show buttons, last member deletion, empty sections, and mock DOMs', async () => {
  await import('../lib/umlimator-all.js');
  await import('../src/map/typed.js');
  await import('../src/typed/edit.js');
  const { typedEditor } = await import('../src/canvas/edit.js');
  // Parse serialized HTML fragments generated by typedEditor sections into a lightweight DOM tree with closest/contains/focus tracking
  const unesc = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  function createMockDom() {
    const root = { activeElement: null, children: [], appendChild(c) { c.parentNode = root; root.children.push(c); return c; }, addEventListener() {} };
    const mkNode = (tagName, attrs = {}) => {
      const n = {
        tagName: tagName.toUpperCase(), parentNode: null, children: [], style: {}, dataset: {},
        hidden: Object.hasOwn(attrs, 'hidden'), disabled: Object.hasOwn(attrs, 'disabled'),
        type: attrs.type || '', value: attrs.value ?? '', checked: Object.hasOwn(attrs, 'checked'),
        className: attrs.class || '', _html: '',
        setAttribute(k, v) { if (k === 'class') n.className = v; else if (k.startsWith('data-')) n.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v; },
        removeAttribute() {}, addEventListener() {}, removeEventListener() {},
        appendChild(c) { c.parentNode = n; n.children.push(c); return c; },
        remove() { if (n.parentNode) n.parentNode.children = n.parentNode.children.filter(c => c !== n); n.parentNode = null; },
        contains(x) { for (let p = x; p; p = p.parentNode) if (p === n) return true; return false; },
        closest(s) {
          const wantHidden = s === '[hidden]';
          for (let p = n; p; p = p.parentNode) {
            if (wantHidden && p.hidden) return p;
            if (!wantHidden && s.toUpperCase() === p.tagName) return p;
          }
          return null;
        },
        focus() { root.activeElement = n; },
        querySelectorAll(sel) {
          const out = [], walk = cur => {
            for (const c of cur.children) {
              const cls = (c.className || '').split(/\s+/);
              const ok = sel === '[data-f]' ? c.dataset && c.dataset.f != null
                : sel === 'ul' ? c.tagName === 'UL'
                : sel === 'li' ? c.tagName === 'LI'
                : sel.startsWith('.') ? cls.includes(sel.slice(1)) : false;
              if (ok) out.push(c);
              walk(c);
            }
          };
          walk(n); return out;
        },
        querySelector(sel) { return n.querySelectorAll(sel)[0] || null; },
        set innerHTML(h) {
          n._html = h; n.children = [];
          const stack = [n];
          const re = /<(\/?)(section|ul|li|label|button|input|select|option|textarea|h3|p|div|dl|dt|dd|small)\b([^>]*)>/gi;
          for (const m of String(h).matchAll(re)) {
            const [, close, t, raw] = m;
            if (close) { if (stack.length > 1) stack.pop(); continue; }
            const a = {};
            for (const am of raw.matchAll(/([a-zA-Z0-9:-]+)(?:="([^"]*)")?/g)) a[am[1]] = am[2] !== undefined ? unesc(am[2]) : '';
            const c = mkNode(t, a);
            for (const [k, v] of Object.entries(a)) if (k.startsWith('data-')) c.dataset[k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())] = v;
            stack.at(-1).appendChild(c);
            if (!['input'].includes(t.toLowerCase())) stack.push(c);
          }
        },
        get innerHTML() { return n._html; },
      };
      return n;
    };
    return { root, createElement: mkNode };
  }

  let m = {
    schemaVersion: 2,
    nodes: [
      { id: 'c1', type: 'uml.Class', label: 'Order', members: [
        { id: 'c1.a', type: 'uml.Property', label: 'a' },
        { id: 'c1.b', type: 'uml.Property', label: 'b' },
      ] },
      { id: 'hid1', type: 'uml.Class', label: 'Catalog' },
      { id: 'hid2', type: 'uml.Class', label: 'Audit' },
    ],
    edges: [],
    views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['c1'] }],
  };
  let curSel = { type: 'node', id: 'c1', view: 'v' }, canOps = new Set(['add', 'rename', 'delete', 'reorder', 'move']), focusHits = 0;
  const dom = createMockDom(), stage = dom.createElement('div'); dom.root.appendChild(stage);
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: dom.createElement };
  try {
    const I = typedEditor({
      root: dom.root, stage, can: op => canOps.has(op), model: () => m, view: () => 'v',
      sel: () => curSel, picked: () => (curSel ? [curSel] : []), geo: () => ({ nodes: [], edges: [], byId: {} }),
      cam: () => ({ s: { cx: 0, cy: 0, k: 1 } }), toWorld: (x, y) => [x, y],
      emit() {}, status() {}, say() {}, drawn: id => m.views[0].nodeIds.includes(id), touch() {}, selectId: () => true,
      focus() { focusHits++; },
    });
    I.mount();
    const panel = dom.root.children.find(c => c.className === 'um-editor');
    const findF = f => panel.querySelectorAll('[data-f]').find(x => x.dataset.f === f);

    // 1. Removing first member moves focus to next member row's mx button; removing last member moves focus to [data-f="new"]
    findF('mx:c1.a').focus();
    m = { ...m, nodes: m.nodes.map(n => (n.id === 'c1' ? { ...n, members: n.members.slice(1) } : n)) };
    I.refresh();
    assert.equal(dom.root.activeElement?.dataset?.f, 'mx:c1.b');

    m = { ...m, nodes: m.nodes.map(n => (n.id === 'c1' ? { ...n, members: [] } : n)) };
    I.refresh();
    assert.equal(dom.root.activeElement?.dataset?.f, 'new');

    // 2. Showing element from outline moves to safe go:<id> (not destructive x:<id>) when not filtered, or next show:<id> when orphans=true
    findF('show:hid1').focus();
    m = { ...m, views: [{ ...m.views[0], nodeIds: [...m.views[0].nodeIds, 'hid1'] }] };
    I.refresh();
    assert.equal(dom.root.activeElement?.dataset?.f, 'go:hid1');

    // 3. Clearing selection (hide) leaves .um-props without focusable controls -> moves focus to another visible section rather than body
    findF('hide').focus();
    curSel = null;
    I.refresh();
    assert.ok(dom.root.activeElement && dom.root.activeElement.dataset?.f, 'focus landed on a visible control in panel');

    // 4. Deleting an element in outline moves to next row's x:<id>; hiding palette falls back to live controls or api.focus() when none are visible
    findF('x:hid1').focus();
    m = { ...m, nodes: m.nodes.filter(n => n.id !== 'hid1'), views: [{ ...m.views[0], nodeIds: m.views[0].nodeIds.filter(id => id !== 'hid1') }] };
    I.refresh();
    assert.equal(dom.root.activeElement?.dataset?.f, 'x:hid2');

    m = { ...m, nodes: [], views: [{ id: 'v', diagram: 'uml.class', nodeIds: [] }] };
    I.refresh();
    findF('add:0').focus();
    panel.querySelector('.um-els').hidden = true;
    canOps = new Set();
    I.refresh();
    assert.equal(focusHits, 1);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('audit 91 [14, 15]: remove breaks BPMN lane cycles cleanly and set_field clears SysML IBD props.itemFlow', () => {
  const bzCycle = {
    schemaVersion: 2,
    nodes: [
      {
        id: 'p1', type: 'bpmn.Participant', label: 'Pool',
        members: [
          { id: 'l1', type: 'bpmn.Lane', label: 'L1', parent: 'l2' },
          { id: 'l2', type: 'bpmn.Lane', label: 'L2', parent: 'l1' },
        ],
      },
      { id: 't1', type: 'bpmn.Task', label: 'T1', parent: 'l1' },
    ],
    edges: [],
    views: [{ id: 'v', diagram: 'bpmn', nodeIds: ['p1', 't1'] }],
  };
  const rmOne = runEdit(bzCycle, [{ tool: 'remove', view: 'v', ids: ['l1'], from_model: false }]);
  assert.equal(rmOne.error, undefined);
  assert.deepEqual(rmOne.model.nodes[0].members, [{ id: 'l2', type: 'bpmn.Lane', label: 'L2' }]);
  assert.equal(rmOne.model.nodes[1].parent, 'p1');
  const rmAll = runEdit(bzCycle, [{ tool: 'remove', view: 'v', ids: ['l1', 'l2'], from_model: true }]);
  assert.equal(rmAll.error, undefined);
  assert.deepEqual(rmAll.model.nodes[0].members, []);

  const ibd = fixture('sysml-internal-block.json');
  const clrItem = runEdit(ibd, [{ tool: 'set_field', view: 'inside-ebike', id: 'dock-charges-battery', path: 'props.itemFlow.item', value: '' }]);
  assert.equal(clrItem.error, undefined);
  assert.equal(clrItem.model.edges.find(e => e.id === 'dock-charges-battery').props.itemFlow, undefined);
  assert.deepEqual(clrItem.problems.filter(p => p.rule === 'item-flow'), []);

  const clrBoth = runEdit(ibd, [
    { tool: 'set_field', view: 'inside-ebike', id: 'dock-charges-battery', path: 'props.itemFlow.direction' },
    { tool: 'set_field', view: 'inside-ebike', id: 'dock-charges-battery', path: 'props.itemFlow.item' },
  ]);
  assert.equal(clrBoth.error, undefined);
  assert.equal(clrBoth.model.edges.find(e => e.id === 'dock-charges-battery').props.itemFlow, undefined);
  assert.deepEqual(clrBoth.problems.filter(p => p.rule === 'item-flow'), []);
});

test('audit 93 [20]: pin() rejects unpinnable boxes, aside pools/lanes/groups, and host-attached BPMN boundary events', async () => {
  const { layout } = await import('../lib/umlimator-all.js');

  const boxCases = [
    ['uml-package.json', 'packages', 'sales'],
    ['uml-package.json', 'packages', 'payments'],
    ['bookshop-c4.json', 'c4-containers', 'c4-bookshop'],
    ['bookshop-c4.json', 'c4-components', 'c4-api'],
    ['use-case-shop.json', 'shopping', 'bookshop'],
    ['uml-component.json', 'components', 'shop-api'],
    ['order-states.json', 'order-life', 'fulfilling'],
    ['order-states.json', 'order-life', 'fulfilling.parcel'],
    ['order-states.json', 'order-life', 'delivery'],
    ['mcp-bpmn.json', 'order-to-shipment-expanded', 'pick-pack'],
    ['bookshop-aws.json', 'aws-on-aws', 'aws-cloud'],
    ['uml-composite-structure.json', 'inside', 'order-service'],
    ['sysml-internal-block.json', 'inside-ebike', 'ebike'],
  ];
  for (const [file, viewId, id] of boxCases) {
    const m = fixture(file);
    for (const [col, row] of [[0, 0], [15, 15]]) {
      const res = runEdit(m, [{ tool: 'pin', view: viewId, id, col, row }]);
      assert.match(res.error || '', /is a box on view .* moves with its contents/, `${file} ${id} (${col},${row})`);
      assert.equal(res.model, undefined, `${file} ${id} should not emit model`);
    }
  }

  for (const [file, viewId, id] of [
    ['bookshop-order-to-shipment.json', 'order-to-shipment', 'bp-bookshop'],
    ['bookshop-order-to-shipment.json', 'order-to-shipment', 'bp-shopper'],
    ['bookshop-order-to-shipment.json', 'order-to-shipment', 'bp-sales'],
    ['bookshop-order-to-shipment.json', 'order-to-shipment', 'dispatch'],
    ['fulfil-activity.json', 'fulfil', 'lane-worker'],
  ]) {
    const m = fixture(file);
    for (const [col, row] of [[0, 0], [15, 15]]) {
      const res = runEdit(m, [{ tool: 'pin', view: viewId, id, col, row }]);
      assert.match(res.error || '', /cannot be pinned to a cell on view/, `${file} ${id} (${col},${row})`);
      assert.equal(res.model, undefined);
    }
  }

  {
    const m = fixture('bookshop-order-to-shipment.json');
    const res = runEdit(m, [{ tool: 'pin', view: 'order-to-shipment', id: 'payment-timeout', col: 15, row: 15 }]);
    assert.match(res.error || '', /is attached to .* and cannot be pinned to a cell/);
    assert.equal(res.model, undefined);
  }

  {
    const m = fixture('bookshop-order-to-shipment.json');
    m.nodes.push({ id: 'empty-grp', type: 'bpmn.Group', label: 'Empty group' });
    m.views[0].nodeIds.push('empty-grp');
    const res = runEdit(m, [{ tool: 'pin', view: 'order-to-shipment', id: 'empty-grp', col: 5, row: 5 }]);
    assert.match(res.error || '', /is not a card on view/);
  }

  {
    const m = fixture('uml-component.json');
    m.views[0].nodeIds.push('shop-api.orders');
    const res = runEdit(m, [{ tool: 'pin', view: 'components', id: 'shop-api.orders', col: 1, row: 1 }]);
    assert.match(res.error || '', /is not a card on view/);
  }

  // Regular leaf cards, detached boundary events, empty container types, collapsed subprocesses, map cards, and unpinning remain intact
  for (const [file, viewId, id, col, row] of [
    ['uml-package.json', 'packages', 'money', 4, 4],
    ['bookshop-c4.json', 'c4-containers', 'c4-shopper', 4, 4],
    ['uml-component.json', 'components', 'storefront', 4, 4],
    ['order-states.json', 'order-life', 'created', 4, 4],
    ['use-case-shop.json', 'shopping', 'browse', 1, 2],
  ]) {
    const res = runEdit(fixture(file), [{ tool: 'pin', view: viewId, id, col, row }]);
    assert.equal(res.error, undefined, `${file} ${id}: ${res.error}`);
    assert.deepEqual(res.model.views.find(v => v.id === viewId).layout[id], [col, row]);
  }

  {
    const m = fixture('bookshop-order-to-shipment.json');
    m.nodes.push({ id: 'loose-be', type: 'bpmn.BoundaryEvent', label: 'Detached' });
    m.views[1].nodeIds.push('loose-be');
    const res = runEdit(m, [{ tool: 'pin', view: 'pick-and-pack', id: 'loose-be', col: 2, row: 2 }]);
    assert.equal(res.error, undefined, res.error);
    assert.deepEqual(res.model.views[1].layout['loose-be'], [2, 2]);
  }

  for (const [file, viewId, type] of [
    ['uml-package.json', 'packages', 'uml.Package'],
    ['order-states.json', 'order-life', 'uml.State'],
  ]) {
    const m = fixture(file);
    m.nodes.push({ id: 'empty-card', type, label: 'EmptyCard' });
    m.views[0].nodeIds.push('empty-card');
    const res = runEdit(m, [{ tool: 'pin', view: viewId, id: 'empty-card', col: 4, row: 4 }]);
    assert.equal(res.error, undefined, res.error);
    assert.deepEqual(res.model.views[0].layout['empty-card'], [4, 4]);
  }

  {
    const m = fixture('mcp-bpmn.json');
    const g0 = layout(m, 'order-to-shipment').byId['pick-pack'];
    const res = runEdit(m, [{ tool: 'pin', view: 'order-to-shipment', id: 'pick-pack', col: g0.col + 1, row: g0.row }]);
    assert.equal(res.error, undefined, res.error);
    assert.deepEqual(res.model.views[0].layout['pick-pack'], [g0.col + 1, g0.row]);
  }

  {
    const res = runEdit(fixture('map-shop.json'), [{ tool: 'pin', view: 'shop', id: 'shoppers', col: 2, row: 2 }]);
    assert.equal(res.error, undefined, res.error);
    assert.deepEqual(res.model.views[0].layout['shoppers'], [2, 2]);
  }

  for (const [file, viewId, id] of [
    ['uml-package.json', 'packages', 'sales'],
    ['bookshop-order-to-shipment.json', 'order-to-shipment', 'bp-bookshop'],
    ['bookshop-order-to-shipment.json', 'order-to-shipment', 'payment-timeout'],
  ]) {
    const m = fixture(file);
    m.views.find(v => v.id === viewId).layout = { [id]: [2, 2] };
    const res = runEdit(m, [{ tool: 'pin', view: viewId, id }]);
    assert.equal(res.error, undefined, res.error);
    assert.equal(Object.hasOwn(res.model.views.find(v => v.id === viewId).layout || {}, id), false);
  }
});

test('audit 94 [20]: pin() validates keepsRank and full-delta keepsRow against post-column-move geoCol', async () => {
  const { layout } = await import('../lib/umlimator-all.js');

  // Partitioned uml.activity: cross-column target sees siblings in target column, not starting column
  for (const [id, col, row, wantCell] of [
    ['ship', 10, 0, [10, 1]],
    ['stock', 12, 0, [12, 1]],
    ['stock', 12, 2, [12, 2]],
  ]) {
    const res = runEdit(fixture('fulfil-activity.json'), [{ tool: 'pin', view: 'fulfil', id, col, row }]);
    assert.equal(res.error, undefined, `${id} -> [${col},${row}]: ${res.error}`);
    const g = layout(res.model, 'fulfil').byId[id];
    assert.deepEqual([g.col, g.row], wantCell);
  }
  for (const [id, col, row, msg] of [
    ['packed-and-paid', 0, 5, /only node of Warehouse/],
    ['packed-and-paid', 12, 5, /last node of Warehouse/],
    ['stock', 12, 5, /last node of Warehouse/],
    ['stock', 0, 2, /only node of Warehouse/],
  ]) {
    const res = runEdit(fixture('fulfil-activity.json'), [{ tool: 'pin', view: 'fulfil', id, col, row }]);
    assert.match(res.error || '', msg, `${id} -> [${col},${row}]`);
    assert.equal(res.model, undefined);
  }

  // Down-directed partitioned activity keeps the same logical (col, row) validation
  {
    const mDown = fixture('fulfil-activity.json');
    mDown.views[0].dir = 'down';
    const okShip = runEdit(mDown, [{ tool: 'pin', view: 'fulfil', id: 'ship', col: 10, row: 0 }]);
    assert.equal(okShip.error, undefined, okShip.error);
    const badDead = runEdit(mDown, [{ tool: 'pin', view: 'fulfil', id: 'packed-and-paid', col: 0, row: 5 }]);
    assert.match(badDead.error || '', /only node of Warehouse/);
    assert.equal(badDead.model, undefined);
  }

  // Lane-based bpmn: cross-column and multi-cell row deltas use full deltas against geoCol
  for (const [id, col, row, wantCell] of [
    ['bp-take-payment', 5, 7, [5, 4]],
    ['cancel-order', 6, 0, [6, 2]],
    ['send-invoice', 11, 0, [11, 2]],
    ['send-invoice', 11, 2, [11, 3]],
  ]) {
    const res = runEdit(fixture('bookshop-order-to-shipment.json'), [{ tool: 'pin', view: 'order-to-shipment', id, col, row }]);
    assert.equal(res.error, undefined, `${id} -> [${col},${row}]: ${res.error}`);
    const g = layout(res.model, 'order-to-shipment').byId[id];
    assert.deepEqual([g.col, g.row], wantCell);
  }
  for (const [id, col, row] of [
    ['cancel-order', 6, 7],
    ['send-invoice', 11, 5],
    ['pick-pack', 11, 5],
    ['pick-pack', 11, 0],
    ['bp-stock', 3, 0],
    ['bp-stock', 11, 7],
  ]) {
    const res = runEdit(fixture('bookshop-order-to-shipment.json'), [{ tool: 'pin', view: 'order-to-shipment', id, col, row }]);
    assert.match(res.error || '', /^pin: /, `${id} -> [${col},${row}]`);
    assert.equal(res.model, undefined);
  }

  // uml.use-case keepsRank only (keepsRank runs against geo with full rank delta)
  {
    const res = runEdit(fixture('use-case-shop.json'), [{ tool: 'pin', view: 'shopping', id: 'shopper', col: 2, row: 0 }]);
    assert.match(res.error || '', /actors' row/);
    assert.equal(res.model, undefined);
  }
});

test('audit 96 [20]: viewsShowing() and remove() resolve props.ends.*.part, view.subject, and multi-id rankings for viewless connector edits', () => {
  const ibd = fixture('sysml-internal-block.json');
  const bdd = fixture('sysml-block-definition.json');
  const cs = fixture('uml-composite-structure.json');
  const par = fixture('sysml-parametric-frame.json');

  // 1. SysML IBD single-view and empty-nodeIds (subject-only) viewless set_field + rename
  for (const [label, model] of [
    ['ibd', ibd],
    ['ibd empty nodeIds', { ...ibd, views: [{ ...ibd.views[0], nodeIds: [] }] }],
    ['bdd + ibd', { schemaVersion: 2, nodes: ibd.nodes, edges: [...ibd.edges, ...bdd.edges], views: [bdd.views[0], ibd.views[0]] }],
    ['outer ibd + inner ibd', {
      schemaVersion: 2,
      nodes: [...ibd.nodes, { id: 'fleet', type: 'sysml.Block', label: 'Fleet' }],
      edges: ibd.edges,
      views: [{ id: 'outer', diagram: 'sysml.internal-block', subject: 'fleet', nodeIds: ['fleet', 'ebike'] }, ibd.views[0]],
    }],
    ['c4.dynamic (no edges) + ibd', {
      schemaVersion: 2,
      nodes: ibd.nodes,
      edges: ibd.edges,
      views: [{ id: 'dyn', diagram: 'c4.dynamic', nodeIds: ['ebike'] }, ibd.views[0]],
    }],
  ]) {
    const sfWith = runEdit(model, [{ tool: 'set_field', view: 'inside-ebike', id: 'battery-feeds-controller', path: 'props.itemFlow.item', value: '' }]);
    const sfNoView = runEdit(model, [{ tool: 'set_field', id: 'battery-feeds-controller', path: 'props.itemFlow.item', value: '' }]);
    assert.equal(sfNoView.error, undefined, `${label} set_field: ${sfNoView.error}`);
    assert.deepEqual(sfNoView.commands, sfWith.commands, `${label} set_field commands`);
    assert.deepEqual(sfNoView.problems, [], `${label} set_field problems`);
    assert.equal(sfNoView.model.edges.find(e => e.id === 'battery-feeds-controller')?.props?.itemFlow, undefined, `${label} itemFlow cleared`);

    const renWith = runEdit(model, [{ tool: 'rename', view: 'inside-ebike', id: 'battery-feeds-controller', label: 'UpdatedPower' }]);
    const renNoView = runEdit(model, [{ tool: 'rename', id: 'battery-feeds-controller', label: 'UpdatedPower' }]);
    assert.equal(renNoView.error, undefined, `${label} rename: ${renNoView.error}`);
    assert.deepEqual(renNoView.commands, renWith.commands, `${label} rename commands`);
    assert.equal(renNoView.model.edges.find(e => e.id === 'battery-feeds-controller')?.props?.itemFlow?.item, 'UpdatedPower', `${label} item updated`);
    assert.equal(renNoView.model.edges.find(e => e.id === 'battery-feeds-controller')?.label, undefined, `${label} label stays unset`);
  }

  // Multi-view IBD remove picking inside-ebike over bdd when block precedes connector or part->port geometry id is included
  const ibdMulti = { schemaVersion: 2, nodes: ibd.nodes, edges: [...ibd.edges, ...bdd.edges], views: [bdd.views[0], ibd.views[0]] };
  for (const ids of [
    ['ebike.battery', 'battery-feeds-controller'],
    ['ebike', 'battery-feeds-controller'],
    ['battery-feeds-controller', 'ebike.battery->battery.power'],
  ]) {
    const rmWith = runEdit(ibdMulti, [{ tool: 'remove', view: 'inside-ebike', ids, from_model: true }]);
    const rmNoView = runEdit(ibdMulti, [{ tool: 'remove', ids, from_model: true }]);
    assert.equal(rmNoView.error, undefined, `ibd remove ${ids.join(',')}: ${rmNoView.error}`);
    assert.deepEqual(rmNoView.commands, rmWith.commands, `ibd remove ${ids.join(',')} commands`);
    assert.deepEqual(rmNoView.steps[0].said, rmWith.steps[0].said, `ibd remove ${ids.join(',')} said`);
  }

  // 2. UML composite-structure with leading map overview and uml.component view (no edges)
  const csMulti = {
    ...cs,
    views: [
      { id: 'overview', diagram: 'map', title: 'Overview', nodeIds: ['order-service', 'order-events'] },
      { id: 'cmp', diagram: 'uml.component', title: 'Components', nodeIds: ['order-service', 'order-events'] },
      ...cs.views,
    ],
  };
  for (const ids of [
    ['checkout-to-pricing', 'order-service.checkout'],
    ['checkout-to-pricing', 'order-service.checkout->checkout-flow.quotes'],
  ]) {
    const rmWith = runEdit(csMulti, [{ tool: 'remove', view: 'inside', ids, from_model: true }]);
    const rmNoView = runEdit(csMulti, [{ tool: 'remove', ids, from_model: true }]);
    assert.equal(rmNoView.error, undefined, `cs remove ${ids.join(',')}: ${rmNoView.error}`);
    assert.deepEqual(rmNoView.commands, rmWith.commands, `cs remove ${ids.join(',')} commands`);
    assert.deepEqual(rmNoView.steps[0].said, rmWith.steps[0].said, `cs remove ${ids.join(',')} said`);
  }

  // 3. SysML parametric multi-view remove with part->parameter geometry id and connector rename without view
  const parMulti = {
    ...par,
    views: [
      { id: 'overview', diagram: 'map', title: 'Overview', nodeIds: ['ebike'] },
      { id: 'ebike-bdd', diagram: 'sysml.block-definition', title: 'BDD', nodeIds: ['ebike'] },
      ...par.views,
    ],
  };
  const parRmWith = runEdit(parMulti, [{ tool: 'remove', view: 'range', ids: ['bind-capacity', 'ebike.usable->usable-energy.capacity'], from_model: true }]);
  const parRmNoView = runEdit(parMulti, [{ tool: 'remove', ids: ['bind-capacity', 'ebike.usable->usable-energy.capacity'], from_model: true }]);
  assert.equal(parRmNoView.error, undefined, parRmNoView.error);
  assert.deepEqual(parRmNoView.commands, parRmWith.commands);
  assert.deepEqual(parRmNoView.steps[0].said, parRmWith.steps[0].said);

  const parRenWith = runEdit(parMulti, [{ tool: 'rename', view: 'range', id: 'bind-capacity', label: '\u00abeq\u00bb Cap' }]);
  const parRenNoView = runEdit(parMulti, [{ tool: 'rename', id: 'bind-capacity', label: '\u00abeq\u00bb Cap' }]);
  assert.equal(parRenNoView.error, undefined, parRenNoView.error);
  assert.deepEqual(parRenNoView.commands, parRenWith.commands);
});

test('audit 97 [21]: remove() with from_model: true handles synthetic -> IDs and typed hooks regardless of ids order', () => {
  const cs = fixture('uml-composite-structure.json');
  const ibd = fixture('sysml-internal-block.json');
  const par = fixture('sysml-parametric-frame.json');

  // 1. UML composite structure: map view, uml.class view, or unlisted node preceding synthetic <part>-><port> ID
  for (const [label, views, extraNode] of [
    ['map', [{ id: 'overview', diagram: 'map', title: 'Overview', nodeIds: ['extra'] }, ...cs.views], { id: 'extra', label: 'ExtraNote' }],
    ['uml.class', [{ id: 'cls', diagram: 'uml.class', title: 'Classes', nodeIds: ['extra'] }, ...cs.views], { id: 'extra', type: 'uml.Class', label: 'ExtraClass' }],
    ['unlisted', [{ id: 'overview', diagram: 'map', title: 'Overview', nodeIds: [] }, ...cs.views], { id: 'extra', label: 'ExtraNote' }],
  ]) {
    const m = { ...cs, nodes: [...cs.nodes, extraNode], views };
    const synFirst = runEdit(m, [{ tool: 'remove', from_model: true, ids: ['order-service.checkout->checkout-flow.requests', 'extra'] }]);
    const extraFirst = runEdit(m, [{ tool: 'remove', from_model: true, ids: ['extra', 'order-service.checkout->checkout-flow.requests'] }]);
    assert.equal(synFirst.error, undefined, `${label} synFirst: ${synFirst.error}`);
    assert.equal(extraFirst.error, undefined, `${label} extraFirst: ${extraFirst.error}`);
    assert.deepEqual(extraFirst.model, synFirst.model, `${label} final model`);
    assert.deepEqual(extraFirst.steps[0].said, synFirst.steps[0].said, `${label} said`);
    assert.equal(extraFirst.model.nodes.some(n => n.id === 'extra'), false);
    assert.equal(extraFirst.model.nodes.find(n => n.id === 'checkout-flow').members.some(p => p.id === 'checkout-flow.requests'), false);
  }

  // Real member part + extra card on leading map view preserves typed csRemove said and commands in both orders
  const csMap = {
    ...cs,
    nodes: [...cs.nodes, { id: 'extra', label: 'ExtraNote' }],
    views: [{ id: 'overview', diagram: 'map', title: 'Overview', nodeIds: ['extra'] }, ...cs.views],
  };
  const partFirst = runEdit(csMap, [{ tool: 'remove', from_model: true, ids: ['order-service.checkout', 'extra'] }]);
  const extraPart = runEdit(csMap, [{ tool: 'remove', from_model: true, ids: ['extra', 'order-service.checkout'] }]);
  assert.equal(partFirst.error, undefined);
  assert.equal(extraPart.error, undefined);
  assert.deepEqual(extraPart.model, partFirst.model);
  assert.deepEqual(extraPart.steps[0].said, partFirst.steps[0].said);

  // 2. SysML internal-block and parametric synthetic IDs mixed with another view's card in either order
  for (const [base, synId, ownerId, portId] of [
    [ibd, 'ebike.battery->battery.power', 'battery', 'battery.power'],
    [par, 'ebike.usable->usable-energy.capacity', 'usable-energy', 'usable-energy.capacity'],
  ]) {
    const m = {
      ...base,
      nodes: [...base.nodes, { id: 'extra', label: 'ExtraNote' }],
      views: [{ id: 'overview', diagram: 'map', title: 'Overview', nodeIds: ['extra'] }, ...base.views],
    };
    const r1 = runEdit(m, [{ tool: 'remove', from_model: true, ids: [synId, 'extra'] }]);
    const r2 = runEdit(m, [{ tool: 'remove', from_model: true, ids: ['extra', synId] }]);
    assert.equal(r1.error, undefined, `${synId} first: ${r1.error}`);
    assert.equal(r2.error, undefined, `${synId} second: ${r2.error}`);
    assert.deepEqual(r2.model, r1.model);
    assert.equal(r2.model.nodes.some(n => n.id === 'extra'), false);
    assert.equal(r2.model.nodes.find(n => n.id === ownerId).members.some(p => p.id === portId), false);
  }

  // 3. SysML requirement containment synthetic ID and parent removal with leading map view
  const rq = {
    schemaVersion: 2,
    nodes: [
      { id: 'r1', type: 'sysml.Requirement', label: 'R1' },
      { id: 'r2', type: 'sysml.Requirement', label: 'R2', parent: 'r1' },
      { id: 'extra', label: 'Extra' },
    ],
    edges: [],
    views: [
      { id: 'overview', diagram: 'map', title: 'Overview', nodeIds: ['extra'] },
      { id: 'reqs', diagram: 'sysml.requirement', title: 'Reqs', nodeIds: ['r1', 'r2'] },
    ],
  };
  const rqSynA = runEdit(rq, [{ tool: 'remove', from_model: true, ids: ['r1->r2', 'extra'] }]);
  const rqSynB = runEdit(rq, [{ tool: 'remove', from_model: true, ids: ['extra', 'r1->r2'] }]);
  assert.equal(rqSynA.error, undefined);
  assert.equal(rqSynB.error, undefined);
  assert.deepEqual(rqSynB.model, rqSynA.model);
  assert.equal(rqSynB.model.nodes.find(n => n.id === 'r2').parent, undefined);
  assert.equal(rqSynB.model.nodes.some(n => n.id === 'extra'), false);

  const rqParA = runEdit(rq, [{ tool: 'remove', from_model: true, ids: ['r1', 'extra'] }]);
  const rqParB = runEdit(rq, [{ tool: 'remove', from_model: true, ids: ['extra', 'r1'] }]);
  assert.equal(rqParA.error, undefined);
  assert.equal(rqParB.error, undefined);
  assert.deepEqual(rqParB.model, rqParA.model);
  assert.deepEqual(rqParB.model.nodes.map(n => n.id), ['r2']);
  assert.equal(rqParB.model.nodes[0].parent, undefined);

  // 4. Cross-view multiple synthetic IDs across different views/diagram types succeed in any order
  const combined = {
    schemaVersion: 2,
    nodes: [...cs.nodes, ...ibd.nodes, ...rq.nodes],
    edges: [...cs.edges, ...ibd.edges],
    views: [...cs.views, ...ibd.views, ...rq.views],
  };
  const twoSynA = runEdit(combined, [{ tool: 'remove', from_model: true, ids: ['order-service.checkout->checkout-flow.requests', 'ebike.battery->battery.power'] }]);
  const twoSynB = runEdit(combined, [{ tool: 'remove', from_model: true, ids: ['ebike.battery->battery.power', 'order-service.checkout->checkout-flow.requests'] }]);
  assert.equal(twoSynA.error, undefined, twoSynA.error);
  assert.equal(twoSynB.error, undefined, twoSynB.error);
  assert.deepEqual(twoSynB.model, twoSynA.model);
  assert.equal(twoSynB.model.nodes.find(n => n.id === 'checkout-flow').members.some(p => p.id === 'checkout-flow.requests'), false);
  assert.equal(twoSynB.model.nodes.find(n => n.id === 'battery').members.some(p => p.id === 'battery.power'), false);

  const mixSynA = runEdit(combined, [{ tool: 'remove', from_model: true, ids: ['r1->r2', 'order-service.checkout->checkout-flow.requests', 'extra'] }]);
  const mixSynB = runEdit(combined, [{ tool: 'remove', from_model: true, ids: ['extra', 'order-service.checkout->checkout-flow.requests', 'r1->r2'] }]);
  assert.equal(mixSynA.error, undefined, mixSynA.error);
  assert.equal(mixSynB.error, undefined, mixSynB.error);
  assert.deepEqual(mixSynB.model, mixSynA.model);
  assert.equal(mixSynB.model.nodes.find(n => n.id === 'r2').parent, undefined);
  assert.equal(mixSynB.model.nodes.some(n => n.id === 'extra'), false);

  // Two views showing parts of the same typed class sharing the same underlying port
  const sharedPortModel = {
    schemaVersion: 2,
    nodes: [
      { id: 's1', type: 'uml.Class', label: 'S1', members: [{ id: 'p1', type: 'uml.Property', label: 'p1', props: { valueType: 'Shared' } }] },
      { id: 's2', type: 'uml.Class', label: 'S2', members: [{ id: 'p2', type: 'uml.Property', label: 'p2', props: { valueType: 'Shared' } }] },
      { id: 'shared', type: 'uml.Class', label: 'Shared', members: [{ id: 'shared.port', type: 'uml.Port', label: 'port' }] },
    ],
    edges: [],
    views: [
      { id: 'v1', diagram: 'uml.composite-structure', subject: 's1', nodeIds: ['s1'] },
      { id: 'v2', diagram: 'uml.composite-structure', subject: 's2', nodeIds: ['s2'] },
    ],
  };
  const sharedRm = runEdit(sharedPortModel, [{ tool: 'remove', from_model: true, ids: ['p1->shared.port', 'p2->shared.port'] }]);
  assert.equal(sharedRm.error, undefined, sharedRm.error);
  assert.deepEqual(sharedRm.model.nodes.find(n => n.id === 'shared').members, []);

  // 5. Negative controls: bogus synthetic IDs, frame IDs, and timing ruler/state IDs refuse consistently regardless of order
  for (const pair of [
    ['order-service.checkout->checkout-flow.requests', 'bogus->nope'],
    ['bogus->nope', 'order-service.checkout->checkout-flow.requests'],
    ['extra', 'reqs->frame'],
    ['reqs->frame', 'extra'],
  ]) {
    const res = runEdit(combined, [{ tool: 'remove', from_model: true, ids: pair }]);
    assert.match(res.error || '', /is not an element/, pair.join(','));
  }

  const tmModel = {
    schemaVersion: 2,
    nodes: [
      { id: 'l1', type: 'uml.Lifeline', label: 'Worker', props: { states: ['Idle', 'Busy'] } },
      { id: 'extra', label: 'Extra' },
    ],
    edges: [],
    views: [
      { id: 'overview', diagram: 'map', title: 'Overview', nodeIds: ['extra'] },
      { id: 'tm', diagram: 'uml.timing', title: 'T', nodeIds: ['l1'], timeline: { unit: 'ms', changes: [{ id: 'c1', lifeline: 'l1', at: 0, state: 'Idle' }], constraints: [] } },
    ],
  };
  for (const pair of [['extra', '->ruler'], ['->ruler', 'extra'], ['extra', 'l1->Idle'], ['l1->Idle', 'extra']]) {
    const res = runEdit(tmModel, [{ tool: 'remove', from_model: true, ids: pair }]);
    assert.match(res.error || '', /ruler go with their lifeline or view/, pair.join(','));
  }
});

test('audit 99 [7] sibling: canvas typedEditor.remove cascade scales linearly on reverse-ordered view.nodes (timed)', async () => {
  const { typedEditor } = await import('../src/canvas/edit.js');
  const lib = await import('data:text/javascript;base64,' + Buffer.from(
    readFileSync(new URL('../lib/umlimator-all.js', import.meta.url), 'utf8') + '\nexport { typedEditor };\n',
  ).toString('base64'));
  const mkRev = n => {
    const other = { id: 'other', type: 'uml.Class', label: 'Other' };
    const extra = { id: 'extra', type: 'uml.Class', label: 'Extra' };
    const vn = [];
    for (let i = n - 1; i >= 0; i--) {
      vn.push({ id: `vc${i}`, type: 'uml.Class', label: `VC${i}`, parent: i === 0 ? undefined : `vc${i - 1}` });
    }
    const edges = [];
    for (let i = 0; i < n; i++) edges.push({ id: `e${i}`, type: 'uml.Dependency', from: `vc${i}`, to: 'other' });
    const model = {
      schemaVersion: 2,
      nodes: [other, extra],
      edges,
      views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['other', 'extra', ...vn.map(x => x.id)], nodes: vn }],
    };
    const ids = ['vc0', 'extra', ...edges.map(e => e.id)];
    const emitted = [];
    const ed = typedEditor({
      root: { addEventListener() {} }, stage: { addEventListener() {} }, can: () => true,
      say() {}, status() {}, emit: c => { emitted.length = 0; emitted.push(...c); return true; },
      view: () => 'v', model: () => model,
      picked: () => ids.map(id => ({ type: 'node', id, view: 'v' })),
      sel: () => null, geo: () => ({ byId: {}, nodes: [], edges: [], families: [] }), cam: () => null, focus() {}, touch() {},
    });
    return { ed, emitted, model, ids };
  };
  const q = mkRev(800), f = mkRev(3200);
  for (let w = 0; w < 2; w++) { q.ed.remove(false); f.ed.remove(false); }
  let bq = Infinity, bf = Infinity;
  for (let i = 0; i < 5; i++) {
    let t0 = cpuMs(); q.ed.remove(false); bq = Math.min(bq, cpuMs() - t0);
    t0 = cpuMs(); f.ed.remove(false); bf = Math.min(bf, cpuMs() - t0);
  }
  const ratio = bf / Math.max(bq, 1);
  assert.ok(ratio < 8, `canvas remove cascade 4x scaling (${bq.toFixed(2)}ms -> ${bf.toFixed(2)}ms, ${ratio.toFixed(2)}x)`);
  assert.deepEqual(f.emitted, [{ op: 'hide', id: 'extra', view: 'v' }, { op: 'delete', id: 'vc0' }]);

  const libEmitted = [];
  const libEd = lib.typedEditor({
    root: { addEventListener() {} }, stage: { addEventListener() {} }, can: () => true,
    say() {}, status() {}, emit: c => { libEmitted.push(...c); return true; },
    view: () => 'v', model: () => q.model,
    picked: () => q.ids.map(id => ({ type: 'node', id, view: 'v' })),
    sel: () => null, geo: () => ({ byId: {}, nodes: [], edges: [], families: [] }), cam: () => null, focus() {}, touch() {},
  });
  assert.equal(libEd.remove(false), true);
  assert.deepEqual(libEmitted, [{ op: 'hide', id: 'extra', view: 'v' }, { op: 'delete', id: 'vc0' }]);
});

test('audit 99 [14]: remove() with from_model: true runs split-view hook groups sequentially on evolving post-apply model state', async () => {
  const { validate } = await import('../lib/umlimator-all.js');

  // 1. sysml.requirement parent and child in separate views (both deleted, and both orders)
  const rqPair = {
    schemaVersion: 2,
    nodes: [
      { id: 'r1', type: 'sysml.Requirement', label: 'R1', props: { reqId: 'R-1', text: 't1' } },
      { id: 'r2', type: 'sysml.Requirement', label: 'R2', parent: 'r1', props: { reqId: 'R-2', text: 't2' } },
    ],
    edges: [],
    views: [
      { id: 'v1', diagram: 'sysml.requirement', nodeIds: ['r2'] },
      { id: 'v2', diagram: 'sysml.requirement', nodeIds: ['r1'] },
    ],
    root: 'v1',
  };
  for (const [views, ids] of [
    [rqPair.views, ['r1', 'r2']],
    [rqPair.views, ['r2', 'r1']],
    [[rqPair.views[1], rqPair.views[0]], ['r1', 'r2']],
  ]) {
    const res = runEdit({ ...rqPair, views }, [{ tool: 'remove', from_model: true, ids }]);
    assert.equal(res.error, undefined, res.error);
    assert.deepEqual(res.model.nodes, []);
    assert.deepEqual(validate(res.model), []);
  }

  // 2. sysml.requirement grandparent and parent in separate views with surviving grandchild (and surviving ancestor)
  const rqThree = {
    schemaVersion: 2,
    nodes: [
      { id: 'r0', type: 'sysml.Requirement', label: 'R0', props: { reqId: 'R-0', text: 't0' } },
      { id: 'r1', type: 'sysml.Requirement', label: 'R1', parent: 'r0', props: { reqId: 'R-1', text: 't1' } },
      { id: 'r2', type: 'sysml.Requirement', label: 'R2', parent: 'r1', props: { reqId: 'R-2', text: 't2' } },
      { id: 'r3', type: 'sysml.Requirement', label: 'R3', parent: 'r2', props: { reqId: 'R-3', text: 't3' } },
    ],
    edges: [],
    views: [
      { id: 'v1', diagram: 'sysml.requirement', nodeIds: ['r1'] },
      { id: 'v2', diagram: 'sysml.requirement', nodeIds: ['r2', 'r3'] },
    ],
    root: 'v1',
  };
  for (const views of [rqThree.views, [rqThree.views[1], rqThree.views[0]]]) {
    const res = runEdit({ ...rqThree, views }, [{ tool: 'remove', from_model: true, ids: ['r1', 'r2'] }]);
    assert.equal(res.error, undefined, res.error);
    assert.deepEqual(res.model.nodes.map(n => ({ id: n.id, parent: n.parent })), [
      { id: 'r0', parent: undefined },
      { id: 'r3', parent: 'r0' },
    ]);
    assert.deepEqual(validate(res.model), []);
  }

  // 3. sysml.requirement split containment cut r2->r3 while deleting r1 in another view (both view orders) and r0,r1 + r1->r2
  const rqCut = {
    schemaVersion: 2,
    nodes: [
      { id: 'r1', type: 'sysml.Requirement', label: 'R1', props: { reqId: 'R-1', text: 't1' } },
      { id: 'r2', type: 'sysml.Requirement', label: 'R2', parent: 'r1', props: { reqId: 'R-2', text: 't2' } },
      { id: 'r3', type: 'sysml.Requirement', label: 'R3', parent: 'r2', props: { reqId: 'R-3', text: 't3' } },
    ],
    edges: [],
    views: [
      { id: 'v1', diagram: 'sysml.requirement', nodeIds: ['r1'] },
      { id: 'v2', diagram: 'sysml.requirement', nodeIds: ['r2', 'r3'] },
    ],
    root: 'v1',
  };
  for (const [views, ids] of [
    [rqCut.views, ['r1', 'r2->r3']],
    [[rqCut.views[1], rqCut.views[0]], ['r2->r3', 'r1']],
  ]) {
    const res = runEdit({ ...rqCut, views }, [{ tool: 'remove', from_model: true, ids }]);
    assert.equal(res.error, undefined, res.error);
    assert.deepEqual(res.model.nodes.map(n => ({ id: n.id, parent: n.parent })), [
      { id: 'r2', parent: undefined },
      { id: 'r3', parent: undefined },
    ]);
    assert.deepEqual(validate(res.model), []);
  }
  const rqCutGone = {
    ...rqCut,
    views: [
      { id: 'v1', diagram: 'sysml.requirement', nodeIds: ['r1'] },
      { id: 'v2', diagram: 'sysml.requirement', nodeIds: ['r1', 'r2'] },
      { id: 'v3', diagram: 'sysml.requirement', nodeIds: ['r3'] },
    ],
  };
  const resCutGone = runEdit(rqCutGone, [{ tool: 'remove', from_model: true, ids: ['r1', 'r1->r2', 'r3'] }]);
  assert.equal(resCutGone.error, undefined, resCutGone.error);
  assert.deepEqual(resCutGone.model.nodes.map(n => ({ id: n.id, parent: n.parent })), [{ id: 'r2', parent: undefined }]);

  // 4. Map view holding parent requirement + sysml.requirement + uml.activity reparents surviving requirement rather than cascading via plain delete
  const mixedHook = {
    schemaVersion: 2,
    nodes: [
      { id: 'r1', type: 'sysml.Requirement', label: 'R1', props: { reqId: 'R-1', text: 't1' } },
      { id: 'r2', type: 'sysml.Requirement', label: 'R2', parent: 'r1', props: { reqId: 'R-2', text: 't2' } },
      { id: 'r3', type: 'sysml.Requirement', label: 'R3', parent: 'r2', props: { reqId: 'R-3', text: 't3' } },
      { id: 'p1', type: 'uml.ActivityPartition', label: 'P1' },
    ],
    edges: [],
    views: [
      { id: 'ov', diagram: 'map', nodeIds: ['r1'] },
      { id: 'rq', diagram: 'sysml.requirement', nodeIds: ['r2', 'r3'] },
      { id: 'ac', diagram: 'uml.activity', nodeIds: ['p1'] },
    ],
  };
  const resMixed = runEdit(mixedHook, [{ tool: 'remove', from_model: true, ids: ['r1', 'r2', 'p1'] }]);
  assert.equal(resMixed.error, undefined, resMixed.error);
  assert.deepEqual(resMixed.model.nodes.map(n => ({ id: n.id, parent: n.parent })), [{ id: 'r3', parent: undefined }]);
  assert.deepEqual(validate(resMixed.model), []);

  // 5. uml.activity split action + partition and nested partition chain with surviving action
  const actSplit = {
    schemaVersion: 2,
    nodes: [
      { id: 'p1', type: 'uml.ActivityPartition', label: 'P1' },
      { id: 'p2', type: 'uml.ActivityPartition', label: 'P2', parent: 'p1' },
      { id: 'a1', type: 'uml.Action', label: 'A1', parent: 'p2' },
    ],
    edges: [],
    views: [
      { id: 'v1', diagram: 'uml.activity', nodeIds: ['a1'] },
      { id: 'v2', diagram: 'uml.activity', nodeIds: ['p1'] },
      { id: 'v3', diagram: 'uml.activity', nodeIds: ['p2'] },
    ],
  };
  const actKeepA1 = runEdit(actSplit, [{ tool: 'remove', from_model: true, ids: ['p1', 'p2'] }]);
  assert.equal(actKeepA1.error, undefined, actKeepA1.error);
  assert.deepEqual(actKeepA1.model.nodes.map(n => ({ id: n.id, parent: n.parent })), [{ id: 'a1', parent: undefined }]);
  assert.deepEqual(validate(actKeepA1.model), []);

  const actDelAll = runEdit({
    ...actSplit,
    nodes: [{ id: 'p1', type: 'uml.ActivityPartition', label: 'P1' }, { id: 'a1', type: 'uml.Action', label: 'A1', parent: 'p1' }],
    views: [{ id: 'v1', diagram: 'uml.activity', nodeIds: ['a1'] }, { id: 'v2', diagram: 'uml.activity', nodeIds: ['p1'] }],
  }, [{ tool: 'remove', from_model: true, ids: ['p1', 'a1'] }]);
  assert.equal(actDelAll.error, undefined, actDelAll.error);
  assert.deepEqual(actDelAll.model.nodes, []);

  // 6. bpmn split task + nested lanes in separate views (including surviving sibling task)
  const bzSplit = {
    schemaVersion: 2,
    nodes: [
      {
        id: 'pool1',
        type: 'bpmn.Participant',
        label: 'Pool',
        members: [
          { id: 'lane1', type: 'bpmn.Lane', label: 'Lane1' },
          { id: 'lane2', type: 'bpmn.Lane', label: 'Lane2', parent: 'lane1' },
        ],
      },
      { id: 't1', type: 'bpmn.Task', label: 'T1', parent: 'lane2' },
      { id: 't2', type: 'bpmn.Task', label: 'T2', parent: 'lane1' },
    ],
    edges: [],
    views: [
      { id: 'v1', diagram: 'bpmn', nodeIds: ['t1'] },
      { id: 'v2', diagram: 'bpmn', nodeIds: ['pool1', 't2'] },
    ],
  };
  for (const views of [bzSplit.views, [bzSplit.views[1], bzSplit.views[0]]]) {
    const res = runEdit({ ...bzSplit, views }, [{ tool: 'remove', from_model: true, ids: ['lane1', 'lane2', 't1'] }]);
    assert.equal(res.error, undefined, res.error);
    assert.deepEqual(res.model.nodes.find(n => n.id === 'pool1').members, []);
    assert.deepEqual(res.model.nodes.filter(n => n.id !== 'pool1').map(n => ({ id: n.id, parent: n.parent })), [{ id: 't2', parent: 'pool1' }]);
    assert.deepEqual(validate(res.model).filter(p => p.level === 'error'), []);
  }

  // 7. uml.communication split connectors carrying shared message m1 delete m1 cleanly when final carrier goes
  const commSplit = {
    schemaVersion: 2,
    nodes: [
      { id: 'l1', type: 'uml.Lifeline', label: 'L1' },
      { id: 'l2', type: 'uml.Lifeline', label: 'L2' },
    ],
    edges: [
      { id: 'c1', type: 'uml.Connector', from: 'l1', to: 'l2' },
      { id: 'c2', type: 'uml.Connector', from: 'l1', to: 'l2' },
      { id: 'm1', type: 'uml.Message', from: 'l1', to: 'l2', label: 'ping' },
    ],
    views: [
      { id: 'v1', diagram: 'uml.communication', nodeIds: ['l1', 'l2'], edges: ['c1', 'm1'] },
      { id: 'v2', diagram: 'uml.communication', nodeIds: ['l1', 'l2'], edges: ['c2', 'm1'] },
    ],
  };
  const commRes = runEdit(commSplit, [{ tool: 'remove', from_model: true, ids: ['c1', 'c2'] }]);
  assert.equal(commRes.error, undefined, commRes.error);
  assert.deepEqual(commRes.model.edges, []);
  assert.deepEqual(validate(commRes.model), []);

  // 8. uml.timing unremovable synthetic ID still refuses when preceding view deletes its lifeline
  const tmSeq = {
    schemaVersion: 2,
    nodes: [
      { id: 'l1', type: 'uml.Lifeline', label: 'Worker', props: { states: ['Idle', 'Busy'] } },
      { id: 'l2', type: 'uml.Lifeline', label: 'DB' },
    ],
    edges: [{ id: 'm1', type: 'uml.Message', from: 'l1', to: 'l2', label: 'q' }],
    views: [
      { id: 'sq', diagram: 'uml.sequence', nodeIds: ['l1', 'l2'], edges: ['m1'] },
      { id: 'tm', diagram: 'uml.timing', nodeIds: ['l1'], timeline: { changes: [{ id: 'c1', lifeline: 'l1', at: 0, state: 'Idle' }], constraints: [] } },
    ],
  };
  const tmBad = runEdit(tmSeq, [{ tool: 'remove', from_model: true, ids: ['m1', 'l1', 'l1->Idle'] }]);
  assert.match(tmBad.error || '', /ruler go with their lifeline or view/);
});

test('audit 100 [13]: viewless from_model remove routes kind-matched typed views before map, mindmap, or views[0] fallbacks', async () => {
  const { validate } = await import('../lib/umlimator-all.js');

  // 1. sysml.Requirement on map view with surviving child on sysml.requirement
  const reqSplit = {
    schemaVersion: 2,
    nodes: [
      { id: 'r1', type: 'sysml.Requirement', label: 'R1', props: { reqId: 'R-1', text: 't1' } },
      { id: 'r2', type: 'sysml.Requirement', label: 'R2', parent: 'r1', props: { reqId: 'R-2', text: 't2' } },
    ],
    edges: [],
    views: [
      { id: 'ov', diagram: 'map', nodeIds: ['r1'] },
      { id: 'rq', diagram: 'sysml.requirement', nodeIds: ['r2'] },
    ],
  };
  const reqRes = runEdit(reqSplit, [{ tool: 'remove', from_model: true, ids: ['r1'] }]);
  assert.equal(reqRes.error, undefined, reqRes.error);
  assert.deepEqual(reqRes.model.nodes.map(n => ({ id: n.id, parent: n.parent })), [{ id: 'r2', parent: undefined }]);
  assert.deepEqual(validate(reqRes.model), []);

  // 2. Unshown uml.ActivityPartition when views[0] is a map view and uml.activity holds surviving Action
  const actSplit = {
    schemaVersion: 2,
    nodes: [
      { id: 'a0', type: 'uml.Action', label: 'A0' },
      { id: 'p1', type: 'uml.ActivityPartition', label: 'P1' },
      { id: 'a1', type: 'uml.Action', label: 'A1', parent: 'p1' },
    ],
    edges: [],
    views: [
      { id: 'ov', diagram: 'map', nodeIds: ['a0'] },
      { id: 'ac', diagram: 'uml.activity', nodeIds: ['a1'] },
    ],
  };
  const actRes = runEdit(actSplit, [{ tool: 'remove', from_model: true, ids: ['p1'] }]);
  assert.equal(actRes.error, undefined, actRes.error);
  assert.deepEqual(actRes.model.nodes.map(n => ({ id: n.id, parent: n.parent })), [
    { id: 'a0', parent: undefined },
    { id: 'a1', parent: undefined },
  ]);
  assert.deepEqual(validate(actRes.model), []);

  // 3. bpmn.Lane under pool on map view with surviving tasks on bpmn view
  const bzSplit = {
    schemaVersion: 2,
    nodes: [
      { id: 'pool1', type: 'bpmn.Participant', label: 'Pool', members: [{ id: 'lane1', type: 'bpmn.Lane', label: 'L1' }] },
      { id: 's1', type: 'bpmn.StartEvent', label: 'Start', parent: 'lane1', props: { definition: 'none' } },
      { id: 't1', type: 'bpmn.Task', label: 'T1', parent: 'lane1' },
      { id: 'e1', type: 'bpmn.EndEvent', label: 'End', parent: 'lane1', props: { definition: 'none' } },
    ],
    edges: [
      { id: 'f1', type: 'bpmn.SequenceFlow', from: 's1', to: 't1' },
      { id: 'f2', type: 'bpmn.SequenceFlow', from: 't1', to: 'e1' },
    ],
    views: [
      { id: 'ov', diagram: 'map', nodeIds: ['pool1'] },
      { id: 'bp', diagram: 'bpmn', nodeIds: ['s1', 't1', 'e1'] },
    ],
  };
  const bzRes = runEdit(bzSplit, [{ tool: 'remove', from_model: true, ids: ['lane1'] }]);
  assert.equal(bzRes.error, undefined, bzRes.error);
  assert.deepEqual(bzRes.model.nodes.filter(n => n.id !== 'pool1').map(n => ({ id: n.id, parent: n.parent })), [
    { id: 's1', parent: 'pool1' },
    { id: 't1', parent: 'pool1' },
    { id: 'e1', parent: 'pool1' },
  ]);
  assert.deepEqual(validate(bzRes.model), []);

  // 4. Mindmap listing requirement before sysml.requirement, and multi-ID split (map parent + activity partition)
  const mmBeforeRq = { ...reqSplit, views: [{ id: 'mm', diagram: 'mindmap', nodeIds: ['r1'] }, reqSplit.views[1]] };
  const mmRes = runEdit(mmBeforeRq, [{ tool: 'remove', from_model: true, ids: ['r1'] }]);
  assert.equal(mmRes.error, undefined, mmRes.error);
  assert.deepEqual(mmRes.model.nodes.map(n => ({ id: n.id, parent: n.parent })), [{ id: 'r2', parent: undefined }]);

  const multiSplit = {
    schemaVersion: 2,
    nodes: [...reqSplit.nodes, ...actSplit.nodes.slice(1)],
    edges: [],
    views: [
      { id: 'ov', diagram: 'map', nodeIds: ['r1'] },
      { id: 'rq', diagram: 'sysml.requirement', nodeIds: ['r2'] },
      { id: 'ac', diagram: 'uml.activity', nodeIds: ['p1', 'a1'] },
    ],
  };
  const multiRes = runEdit(multiSplit, [{ tool: 'remove', from_model: true, ids: ['r1', 'p1'] }]);
  assert.equal(multiRes.error, undefined, multiRes.error);
  assert.deepEqual(multiRes.model.nodes.map(n => ({ id: n.id, parent: n.parent })), [
    { id: 'r2', parent: undefined },
    { id: 'a1', parent: undefined },
  ]);

  // 5. uml.Package on uml.package + uml.component holding sysml.Requirement on sysml.requirement
  const pkgSplit = {
    schemaVersion: 2,
    nodes: [
      { id: 'pkg1', type: 'uml.Package', label: 'Pkg' },
      { id: 'r2', type: 'sysml.Requirement', label: 'R2', parent: 'pkg1', props: { reqId: 'R-2', text: 't2' } },
      { id: 'cmp1', type: 'uml.Component', label: 'C', members: [{ id: 'p0', type: 'uml.Port', label: 'p0' }] },
    ],
    edges: [],
    views: [
      { id: 'pk', diagram: 'uml.package', nodeIds: ['pkg1'] },
      { id: 'cp', diagram: 'uml.component', nodeIds: ['cmp1'] },
      { id: 'rq', diagram: 'sysml.requirement', nodeIds: ['r2'] },
    ],
  };
  const pkgOnly = runEdit(pkgSplit, [{ tool: 'remove', from_model: true, ids: ['pkg1'] }]);
  assert.deepEqual(pkgOnly.model.nodes.map(n => n.id), ['r2', 'cmp1']);
  assert.equal(pkgOnly.model.nodes[0].parent, undefined);
  const pkgAndPort = runEdit(pkgSplit, [{ tool: 'remove', from_model: true, ids: ['pkg1', 'p0'] }]);
  assert.deepEqual(pkgAndPort.model.nodes.map(n => n.id), ['r2', 'cmp1']);
  assert.deepEqual(pkgAndPort.model.nodes[1].members, []);

  // 6. uml.Class on map conveyed in uml.information-flow alongside uml.composite-structure
  const ifSplit = {
    schemaVersion: 2,
    nodes: [
      { id: 'item', type: 'uml.Class', label: 'Order' },
      { id: 'a', type: 'uml.Class', label: 'A' },
      { id: 'b', type: 'uml.Class', label: 'B' },
      { id: 's1', type: 'uml.Class', label: 'S1', members: [{ id: 'part1', type: 'uml.Property', label: 'p' }] },
    ],
    edges: [{ id: 'f1', type: 'uml.InformationFlow', from: 'a', to: 'b', props: { conveyed: ['item'] } }],
    views: [
      { id: 'ov', diagram: 'map', nodeIds: ['item'] },
      { id: 'cs', diagram: 'uml.composite-structure', subject: 's1', nodeIds: ['s1'] },
      { id: 'ifv', diagram: 'uml.information-flow', nodeIds: ['a', 'b'] },
    ],
  };
  const ifRes = runEdit(ifSplit, [{ tool: 'remove', from_model: true, ids: ['item', 'part1'] }]);
  assert.equal(ifRes.error, undefined, ifRes.error);
  assert.deepEqual(ifRes.model.edges, []);
  assert.deepEqual(validate(ifRes.model), []);
});

test('audit 100 [14]: connect() with label invokes typed rename hooks and validation across diagram types', async () => {
  const { layout, describe } = await import('../lib/umlimator-all.js');

  // 1. uml.state-machine Transition: plain & structured labels parse into props, render in layout/describe, and enforce transition rules
  const sm = fixture('order-states.json');
  for (const [lbl, wantProps] of [
    ['refund', { trigger: 'refund' }],
    ['pay [ok] / log', { trigger: 'pay', guard: 'ok', effect: 'log' }],
  ]) {
    const r = runEdit(sm, [{ tool: 'connect', view: 'order-life', from: 'placed', to: 'cancelled', type: 'Transition', label: lbl, id: 'tr-custom' }]);
    assert.equal(r.error, undefined, lbl);
    const el = r.commands.find(c => c.op === 'add')?.element;
    assert.equal(el?.id, 'tr-custom');
    assert.equal(el?.label, undefined);
    assert.deepEqual(el?.props, wantProps);
    const gEdge = layout(r.model, 'order-life').edges.find(e => e.id === 'tr-custom');
    assert.equal(gEdge?.lbl?.text, lbl);
    assert.ok(describe(r.model, 'order-life').includes(lbl));
    assert.deepEqual(r.problems, []);
  }
  assert.ok(runEdit(sm, [{ tool: 'connect', view: 'order-life', from: 'placed', to: 'cancelled', type: 'Transition', label: '[bad(' }]).error);
  assert.match(runEdit(sm, [{ tool: 'connect', view: 'order-life', from: 'created', to: 'cancelled', type: 'Transition', label: 'go [ok]' }]).error || '', /initial-out/);

  // 2. uml.activity & uml.interaction-overview ControlFlow: structured guard parsing and DecisionNode 2nd-exit 'else' preservation
  const act = fixture('fulfil-activity.json');
  const rAct = runEdit(act, [{ tool: 'connect', view: 'fulfil', from: 'pick', to: 'ship', type: 'Control flow', label: 'done [ready]' }]);
  assert.equal(rAct.error, undefined);
  assert.equal(rAct.commands[0].element.label, 'done');
  assert.equal(rAct.commands[0].element.props?.guard, 'ready');

  for (const [dg, nodeType] of [['uml.activity', 'uml.Action'], ['uml.interaction-overview', 'uml.InteractionUse']]) {
    const decM = {
      schemaVersion: 2,
      nodes: [{ id: 'd', type: 'uml.DecisionNode', label: 'Ok?' }, { id: 'a1', type: nodeType, label: 'A1' }, { id: 'a2', type: nodeType, label: 'A2' }],
      edges: [{ id: 'f1', type: 'uml.ControlFlow', from: 'd', to: 'a1', props: { guard: 'yes' } }],
      views: [{ id: 'v', diagram: dg, nodeIds: ['d', 'a1', 'a2'] }],
    };
    const keepElse = runEdit(decM, [{ tool: 'connect', view: 'v', from: 'd', to: 'a2', type: 'Control flow', label: 'fallback' }]);
    assert.equal(keepElse.error, undefined, dg);
    assert.equal(keepElse.commands[0].element.label, 'fallback');
    assert.equal(keepElse.commands[0].element.props?.guard, 'else');
    const overrideGuard = runEdit(decM, [{ tool: 'connect', view: 'v', from: 'd', to: 'a2', type: 'Control flow', label: 'fallback [retry]' }]);
    assert.equal(overrideGuard.commands[0].element.label, 'fallback');
    assert.equal(overrideGuard.commands[0].element.props?.guard, 'retry');
    assert.ok(runEdit(decM, [{ tool: 'connect', view: 'v', from: 'd', to: 'a2', type: 'Control flow', label: '[bad(' }]).error);
  }

  // 3. uml.use-case Extend: condition parsing
  const uc = fixture('use-case-shop.json');
  const rUc = runEdit(uc, [{ tool: 'connect', view: 'shopping', from: 'browse', to: 'check-out', type: 'Extend', label: 'optional [if promo]' }]);
  assert.equal(rUc.error, undefined);
  assert.equal(rUc.commands[0].element.label, 'optional');
  assert.equal(rUc.commands[0].element.props?.condition, 'if promo');

  // 4. uml.information-flow: 'pays : Order' conveyed override, bare 'pays' label, matching 'Order', and unknown item refusal
  const ifM = fixture('order-information-flow.json');
  const rIfStruct = runEdit(ifM, [{ tool: 'connect', view: 'order-flows', from: 'shopper', to: 'payment-provider-component', type: 'Information flow', choose: 'Card details', label: 'pays : Order' }]);
  assert.equal(rIfStruct.error, undefined);
  assert.equal(rIfStruct.commands[0].element.label, 'pays');
  assert.deepEqual(rIfStruct.commands[0].element.props?.conveyed, ['order-info']);
  const rIfBare = runEdit(ifM, [{ tool: 'connect', view: 'order-flows', from: 'shopper', to: 'payment-provider-component', type: 'Information flow', choose: 'Order', label: 'pays' }]);
  assert.equal(rIfBare.error, undefined);
  assert.equal(rIfBare.commands[0].element.label, 'pays');
  assert.deepEqual(rIfBare.commands[0].element.props?.conveyed, ['order-info']);
  const rIfSame = runEdit(ifM, [{ tool: 'connect', view: 'order-flows', from: 'shopper', to: 'payment-provider-component', type: 'Information flow', choose: 'Order', label: 'Order' }]);
  assert.equal(rIfSame.error, undefined);
  assert.deepEqual(rIfSame.commands[0].element.props?.conveyed, ['order-info']);
  assert.ok(runEdit(ifM, [{ tool: 'connect', view: 'order-flows', from: 'shopper', to: 'payment-provider-component', type: 'Information flow', choose: 'Order', label: 'pays : Missing' }]).error);

  // 5. uml.timing Message & uml.package PackageImport prefix stripping
  const integ = fixture('integration.json');
  const rTm = runEdit(integ, [{ tool: 'connect', view: 'dock-latch', from: 'w-idle', to: 'w-done', type: 'Call', label: 'ping @ 10 -> 30' }]);
  assert.equal(rTm.error, undefined);
  assert.equal(rTm.commands.at(-1).element.label, 'ping');
  assert.equal(rTm.commands.at(-1).element.props?.sentAt, 10);
  assert.equal(rTm.commands.at(-1).element.props?.receivedAt, 30);
  assert.ok(runEdit(integ, [{ tool: 'connect', view: 'dock-latch', from: 'w-idle', to: 'w-done', type: 'Call', label: 'ping @ 50 -> 10' }]).error);

  const pkg = {
    schemaVersion: 2,
    nodes: [{ id: 'p1', type: 'uml.Package', label: 'A' }, { id: 'p2', type: 'uml.Package', label: 'B' }],
    edges: [],
    views: [{ id: 'packages', diagram: 'uml.package', nodeIds: ['p1', 'p2'] }],
  };
  const rPkg = runEdit(pkg, [{ tool: 'connect', view: 'packages', from: 'p1', to: 'p2', type: 'Import', label: '«import» uses' }]);
  assert.equal(rPkg.error, undefined);
  assert.equal(rPkg.commands[0].element.label, 'uses');

  // 6. Empty/whitespace/non-string labels & unnamed/unlabeled lines refused (including flowchart Decision 2nd-exit preservation)
  const cls = fixture('uml-class.json');
  for (const bad of ['', '   ', 123]) {
    assert.ok(runEdit(cls, [{ tool: 'connect', view: 'sales', from: 'customer', to: 'order', type: 'Association', label: bad }]).error);
  }
  const fcDec = {
    schemaVersion: 2,
    nodes: [{ id: 'd', type: 'flow.Decision', label: 'Ok?' }, { id: 'a', type: 'flow.Process', label: 'A' }, { id: 'b', type: 'flow.Process', label: 'B' }],
    edges: [{ id: 'e1', type: 'flow.Flow', from: 'd', to: 'a', label: 'yes' }],
    views: [{ id: 'v', diagram: 'flowchart', nodeIds: ['d', 'a', 'b'] }],
  };
  assert.ok(runEdit(fcDec, [{ tool: 'connect', view: 'v', from: 'd', to: 'b', type: 'Flow', label: '' }]).error);
  assert.equal(runEdit(fcDec, [{ tool: 'connect', view: 'v', from: 'd', to: 'b', type: 'Flow', label: 'fallback' }]).commands[0].element.label, 'fallback');

  const comm = fixture('uml-communication.json');
  assert.match(runEdit(comm, [{ tool: 'connect', view: 'checkout', from: 'shopper', to: 'bank', type: 'Connector', label: 'dead' }]).error || '', /connector has no name/i);
  const cs = fixture('uml-composite-structure.json');
  const csWithCmt = {
    ...cs,
    nodes: [...cs.nodes, { id: 'c1', type: 'uml.Comment', label: 'hi' }],
    views: cs.views.map(v => (v.id === 'inside' ? { ...v, nodeIds: [...v.nodeIds, 'c1'] } : v)),
  };
  assert.match(runEdit(csWithCmt, [{ tool: 'connect', view: 'inside', from: 'c1', to: 'order-service.orders', type: 'Comment link', label: 'dead' }]).error || '', /comment link has no name/i);
  const smWithCmt = {
    schemaVersion: 2,
    nodes: [{ id: 's1', type: 'uml.State', label: 'S1' }, { id: 'c1', type: 'uml.Comment', label: 'C1' }],
    edges: [],
    views: [{ id: 'v', diagram: 'uml.state-machine', nodeIds: ['s1', 'c1'] }],
  };
  assert.match(runEdit(smWithCmt, [{ tool: 'connect', view: 'v', from: 'c1', to: 's1', type: 'Comment link', label: 'dead' }]).error || '', /comment link has no name/i);
});

test('audit 100 [16]: written() scales linearly via Map lookup on large ID-keyed arrays and objects under 1 MiB (timed)', () => {
  const mkArr = n => {
    const before = {
      nodes: Array.from({ length: n }, (_, i) => ({ id: String(i) })),
      views: [{ id: 'v', nodeIds: ['0'] }],
    };
    const after = {
      nodes: before.nodes.map((x, i) => (i === 0 ? { id: '0', label: 'Changed' } : x)),
      views: [{ id: 'v', nodeIds: ['0'] }],
    };
    return { before, after, src: JSON.stringify(before) + '\n' };
  };
  const q = mkArr(12500), f = mkArr(50000);
  assert.ok(Buffer.byteLength(f.src) < 1024 * 1024);

  for (let w = 0; w < 2; w++) {
    written(q.src, q.before, q.after);
    written(f.src, f.before, f.after);
  }
  let bq = Infinity, bf = Infinity, outQ, outF;
  for (let i = 0; i < 5; i++) {
    let t0 = cpuMs();
    outQ = written(q.src, q.before, q.after);
    bq = Math.min(bq, cpuMs() - t0);
    t0 = cpuMs();
    outF = written(f.src, f.before, f.after);
    bf = Math.min(bf, cpuMs() - t0);
  }
  const ratio = bf / Math.max(bq, 1);
  assert.ok(ratio < 8, `written() 4x ID-array scaling (${bq.toFixed(2)}ms -> ${bf.toFixed(2)}ms, ${ratio.toFixed(2)}x)`);
  assert.deepEqual(JSON.parse(outQ), q.after);
  assert.deepEqual(JSON.parse(outF), f.after);

  // Duplicate IDs and prototype-name keys preserve exact output
  const dupBefore = { nodes: [{ id: 'a', v: 1 }, { id: 'a', v: 2 }, { id: '__proto__', v: 3 }, { id: 'constructor', v: 4 }], views: [{ id: 'v', nodeIds: ['a'] }] };
  const dupAfter = { nodes: [{ id: 'a', v: 1 }, { id: 'a', v: 99 }, { id: '__proto__', v: 30 }, { id: 'constructor', v: 40 }], views: [{ id: 'v', nodeIds: ['a'] }] };
  const dupOut = written(JSON.stringify(dupBefore, null, 2) + '\n', dupBefore, dupAfter);
  assert.deepEqual(JSON.parse(dupOut), dupAfter);

  // Large multi-key object (view.layout) also scales linearly
  const mkObj = n => {
    const layout = {};
    for (let i = 0; i < n; i++) layout[`k${i}`] = [i, 0];
    const before = { nodes: [], views: [{ id: 'v', layout }] };
    const after = { nodes: [], views: [{ id: 'v', layout: { ...layout, k0: [9, 9] } }] };
    return { before, after, src: JSON.stringify(before) + '\n' };
  };
  const oq = mkObj(8000), of_ = mkObj(32000);
  assert.ok(Buffer.byteLength(of_.src) < 1024 * 1024);
  for (let w = 0; w < 2; w++) {
    written(oq.src, oq.before, oq.after);
    written(of_.src, of_.before, of_.after);
  }
  let obq = Infinity, obf = Infinity;
  for (let i = 0; i < 5; i++) {
    let t0 = cpuMs();
    written(oq.src, oq.before, oq.after);
    obq = Math.min(obq, cpuMs() - t0);
    t0 = cpuMs();
    written(of_.src, of_.before, of_.after);
    obf = Math.min(obf, cpuMs() - t0);
  }
  const objRatio = obf / Math.max(obq, 1);
  assert.ok(objRatio < 8, `written() 4x object-key scaling (${obq.toFixed(2)}ms -> ${obf.toFixed(2)}ms, ${objRatio.toFixed(2)}x)`);
});
