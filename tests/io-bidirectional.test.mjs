import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readMermaidClass, writeMermaidClass } from '../src/readers/mermaid-class.js';
import { readMermaidEr, writeMermaidEr } from '../src/readers/mermaid-er.js';
import { readMermaidFlowchart, writeMermaidFlowchart } from '../src/readers/mermaid-flowchart.js';
import { readMermaidMindmap, writeMermaidMindmap } from '../src/readers/mermaid-mindmap.js';
import { readMermaidRequirement, writeMermaidRequirement } from '../src/readers/mermaid-requirement.js';
import { readMermaidSequence, writeMermaidSequence } from '../src/readers/mermaid-sequence.js';
import { readMermaidState, writeMermaidState } from '../src/readers/mermaid-state.js';

import { readDrawio } from '../src/readers/drawio.js';
import { writeDrawio } from '../src/writers/drawio.js';
import { readExcalidraw } from '../src/readers/excalidraw.js';
import { writeExcalidraw } from '../src/writers/excalidraw.js';
import { readPlantUml } from '../src/readers/plantuml-all.js';
import { writePlantUml } from '../src/writers/plantuml.js';
import { readArchimateXml } from '../src/readers/archimate.js';
import { writeArchimateXml } from '../src/writers/archimate.js';
import { readXmi } from '../src/readers/xmi.js';
import { writeXmi } from '../src/writers/xmi.js';
import { validate } from '../src/map/validate.js';
import '../src/uml/class.js';
import '../src/c4/c4.js';
import '../src/sysml/blocks.js';
import '../src/sysml/requirement.js';
import '../src/packs/ea.js';
import '../src/packs/data.js';

test('all 7 hidden Mermaid writers are exported and round-trip on v2 and v3 models', () => {
  const cls = readMermaidClass('classDiagram\n  class Order {\n    +id : String\n    +place() bool\n  }\n').model;
  assert.equal(readMermaidClass(writeMermaidClass({ ...cls, schemaVersion: 3 })).model.nodes[0].id, 'Order');

  const er = readMermaidEr('erDiagram\n  CUSTOMER ||--o{ ORDER : places\n').model;
  assert.equal(readMermaidEr(writeMermaidEr({ ...er, schemaVersion: 3 })).model.edges.length, 1);

  const fc = readMermaidFlowchart('flowchart TD\n  A[Start] --> B{Ready}\n').model;
  assert.equal(readMermaidFlowchart(writeMermaidFlowchart({ ...fc, schemaVersion: 3 })).model.nodes.length, 2);

  const mm = readMermaidMindmap('mindmap\n  root((Platform))\n    API\n    Web\n').model;
  assert.equal(readMermaidMindmap(writeMermaidMindmap({ ...mm, schemaVersion: 3 })).model.nodes.length, 3);

  const rq = readMermaidRequirement('requirementDiagram\n  requirement req1 {\n    id: 1\n    text: Must work\n    risk: low\n    verifymethod: test\n  }\n').model;
  assert.equal(readMermaidRequirement(writeMermaidRequirement({ ...rq, schemaVersion: 3 })).model.nodes.length, 1);

  const sq = readMermaidSequence('sequenceDiagram\n  participant A\n  participant B\n  A->>B: ping\n  B-->>A: pong\n').model;
  assert.equal(readMermaidSequence(writeMermaidSequence({ ...sq, schemaVersion: 3 })).model.views[0].edges.length, 2);

  const st = readMermaidState('stateDiagram-v2\n  [*] --> Idle\n  Idle --> Active : start\n').model;
  assert.equal(readMermaidState(writeMermaidState({ ...st, schemaVersion: 3 })).model.edges.length, 2);
});

test('Draw.io XML bidirectional round-trip preserves pins, containers, and waypoints', () => {
  const xml = `<mxfile host="app.diagrams.net">
  <diagram id="sys-1" name="System Architecture">
    <mxGraphModel>
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
        <mxCell id="vpc" value="Core VPC" style="swimlane;whiteSpace=wrap;html=1;" vertex="1" parent="1">
          <mxGeometry x="20" y="20" width="520" height="240" as="geometry" />
        </mxCell>
        <mxCell id="api" value="Orders API" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="vpc">
          <mxGeometry x="30" y="60" width="160" height="70" as="geometry" />
        </mxCell>
        <mxCell id="db" value="Orders DB" style="shape=cylinder3;whiteSpace=wrap;html=1;" vertex="1" parent="vpc">
          <mxGeometry x="300" y="60" width="140" height="80" as="geometry" />
        </mxCell>
        <mxCell id="e1" value="queries" style="edgeStyle=orthogonalEdgeStyle;" edge="1" parent="1" source="api" target="db">
          <mxGeometry relative="1" as="geometry">
            <Array as="points"><mxPoint x="240" y="115" /><mxPoint x="240" y="120" /></Array>
          </mxGeometry>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;

  const r1 = readDrawio(xml);
  assert.deepEqual(r1.report, []);
  assert.equal(r1.model.nodes.length, 2);
  assert.equal(r1.model.views[0].containers.length, 1);
  assert.deepEqual(r1.model.views[0].ext.drawio.pins.api, { x: 50, y: 80, w: 160, h: 70 });
  assert.deepEqual(r1.model.edges[0].ext.drawio.points, [{ x: 240, y: 115 }, { x: 240, y: 120 }]);
  assert.equal(validate(r1.model).filter(p => p.level === 'error').length, 0);

  const outXml = writeDrawio(r1.model);
  const r2 = readDrawio(outXml);
  assert.deepEqual(r2.report, []);
  assert.deepEqual(r2.model.views[0].ext.drawio.pins.api, { x: 50, y: 80, w: 160, h: 70 });
  assert.deepEqual(r2.model.views[0].ext.drawio.pins.db, { x: 320, y: 80, w: 140, h: 80 });
  assert.deepEqual(r2.model.edges[0].ext.drawio.points, [{ x: 240, y: 115 }, { x: 240, y: 120 }]);
  assert.equal(r2.model.views[0].containers[0].nodeIds.length, 2);

  // Hostile input never throws
  assert.equal(readDrawio('').model.nodes.length, 0);
  assert.equal(readDrawio('<not-drawio/>').model.nodes.length, 0);
});

test('Excalidraw v2 JSON bidirectional round-trip preserves shapes, bound labels, frames, arrows, and pins', () => {
  const ex = {
    type: 'excalidraw',
    version: 2,
    elements: [
      { id: 'fr1', type: 'frame', x: 10, y: 10, width: 500, height: 260, name: 'Backend' },
      { id: 'n1', type: 'rectangle', x: 40, y: 60, width: 150, height: 70, frameId: 'fr1' },
      { id: 't1', type: 'text', x: 50, y: 80, width: 120, height: 20, text: 'Gateway', containerId: 'n1' },
      { id: 'n2', type: 'diamond', x: 300, y: 60, width: 140, height: 80, frameId: 'fr1' },
      { id: 't2', type: 'text', x: 310, y: 85, width: 100, height: 20, text: 'Router', containerId: 'n2' },
      { id: 'a1', type: 'arrow', x: 190, y: 95, width: 110, height: 0, points: [[0, 0], [110, 0]], startBinding: { elementId: 'n1' }, endBinding: { elementId: 'n2' } },
      { id: 'ta1', type: 'text', x: 220, y: 75, width: 50, height: 20, text: 'forwards', containerId: 'a1' },
    ],
  };
  const r1 = readExcalidraw(ex);
  assert.deepEqual(r1.report, []);
  assert.equal(r1.model.nodes.length, 2);
  assert.equal(r1.model.nodes.find(n => n.id === 'n1').label, 'Gateway');
  assert.equal(r1.model.nodes.find(n => n.id === 'n2').shape, 'hexagon');
  assert.equal(r1.model.views[0].containers[0].id, 'fr1');
  assert.deepEqual(r1.model.views[0].ext.excalidraw.pins.n1, { x: 40, y: 60, w: 150, h: 70 });

  const jsonOut = writeExcalidraw(r1.model);
  const r2 = readExcalidraw(jsonOut);
  assert.deepEqual(r2.report, []);
  assert.equal(r2.model.nodes.find(n => n.id === 'n1').label, 'Gateway');
  assert.equal(r2.model.edges[0].label, 'forwards');
  assert.deepEqual(r2.model.views[0].ext.excalidraw.pins.n2, { x: 300, y: 60, w: 140, h: 80 });
  assert.equal(readExcalidraw('not-json').model.nodes.length, 0);
});

test('PlantUML bidirectional reader/writer covers C4, Class, Sequence, Component, Activity, and State', () => {
  const parcels = readFileSync(new URL('./import/parcels.puml', import.meta.url), 'utf8');
  const c4 = readPlantUml(parcels);
  assert.equal(c4.model.views[0].diagram, 'c4.component');
  assert.ok(c4.model.nodes.some(n => n.id === 'routes' && n.type === 'c4.Component'));
  assert.ok(c4.model.edges.length >= 10);
  const c4Back = readPlantUml(writePlantUml(c4.model));
  assert.equal(c4Back.model.views[0].diagram, 'c4.component');
  assert.ok(c4Back.model.nodes.some(n => n.id === 'routes'));

  const clsSrc = `@startuml\npackage core {\n  interface Repo {\n    +find(id: string): Entity\n  }\n  class OrderRepo {\n    -db: Database\n  }\n}\nOrderRepo ..|> Repo\n@enduml`;
  const cls = readPlantUml(clsSrc);
  assert.equal(cls.model.views[0].diagram, 'uml.class');
  assert.ok(cls.model.nodes.some(n => n.id === 'Repo' && n.type === 'uml.Interface'));
  const clsBack = readPlantUml(writePlantUml(cls.model));
  assert.equal(clsBack.model.edges[0].type, 'uml.InterfaceRealization');

  const seqSrc = `@startuml\nactor User\nparticipant API\nalt authenticated\n  User -> API : GET /orders\n  API -->> User : 200 OK\nelse anonymous\n  User -> API : GET /login\nend\n@enduml`;
  const seq = readPlantUml(seqSrc);
  assert.equal(seq.model.views[0].diagram, 'uml.sequence');
  assert.equal(seq.model.views[0].fragments[0].members.length, 2);
  const seqBack = readPlantUml(writePlantUml(seq.model));
  assert.equal(seqBack.model.views[0].edges.length, 3);

  const compSrc = `@startuml\ncomponent Gateway\ncomponent Auth\nGateway ..> Auth : validates\n@enduml`;
  const comp = readPlantUml(compSrc);
  assert.equal(comp.model.views[0].diagram, 'uml.component');
  assert.equal(readPlantUml(writePlantUml(comp.model)).model.edges[0].label, 'validates');

  const actSrc = `@startuml\nstart\n:Receive Order;\nif (Valid?) then (yes)\n  :Charge Card;\nelse (no)\n  :Reject;\nendif\nstop\n@enduml`;
  const act = readPlantUml(actSrc);
  assert.equal(act.model.views[0].diagram, 'uml.activity');
  assert.ok(act.model.nodes.some(n => n.type === 'uml.DecisionNode'));
  assert.ok(readPlantUml(writePlantUml(act.model)).model.nodes.some(n => n.type === 'uml.Action'));

  const stSrc = `@startuml\n[*] --> Idle\nstate Idle {\n  Idle : entry / reset\n}\nIdle --> Running : start\nRunning --> [*]\n@enduml`;
  const st = readPlantUml(stSrc);
  assert.equal(st.model.views[0].diagram, 'uml.state-machine');
  const stBack = readPlantUml(writePlantUml(st.model));
  assert.equal(stBack.model.views[0].diagram, 'uml.state-machine');
  assert.ok(stBack.model.edges.length >= 3);
});

test('ArchiMate Open Exchange XML 3.1/3.2 bidirectional round-trip maps to ea.archimate', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<model xmlns="http://www.opengroup.org/xsd/archimate/3.0/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" identifier="m1">
  <name xml:lang="en">Enterprise Portal</name>
  <elements>
    <element identifier="el-cap" xsi:type="Capability"><name xml:lang="en">Order Management</name></element>
    <element identifier="el-app" xsi:type="ApplicationComponent"><name xml:lang="en">Order Service</name></element>
    <element identifier="el-node" xsi:type="Node"><name xml:lang="en">K8s Cluster</name></element>
  </elements>
  <relationships>
    <relationship identifier="r1" source="el-app" target="el-cap" xsi:type="Realization"><name xml:lang="en">realizes</name></relationship>
    <relationship identifier="r2" source="el-node" target="el-app" xsi:type="Serving" />
  </relationships>
  <views>
    <diagrams>
      <view identifier="v1" xsi:type="Diagram">
        <name xml:lang="en">Landscape</name>
        <node identifier="vn1" elementRef="el-cap" xsi:type="Element" x="20" y="20" w="140" h="60" />
        <node identifier="vn2" elementRef="el-app" xsi:type="Element" x="20" y="140" w="140" h="60" />
        <node identifier="vn3" elementRef="el-node" xsi:type="Element" x="20" y="260" w="140" h="60" />
      </view>
    </diagrams>
  </views>
</model>`;

  const r1 = readArchimateXml(xml);
  assert.deepEqual(r1.report, []);
  assert.equal(r1.model.views[0].diagram, 'ea.archimate');
  assert.equal(r1.model.nodes.find(n => n.id === 'el-cap').props.layer, 'strategy');
  assert.equal(r1.model.nodes.find(n => n.id === 'el-app').props.layer, 'application');
  assert.equal(r1.model.nodes.find(n => n.id === 'el-node').props.layer, 'technology');
  assert.deepEqual(r1.model.views[0].ext.archimate.pins['el-app'], { x: 20, y: 140, w: 140, h: 60 });

  const back = readArchimateXml(writeArchimateXml(r1.model));
  assert.deepEqual(back.report, []);
  assert.equal(back.model.nodes.length, 3);
  assert.equal(back.model.edges.length, 2);
  assert.deepEqual(back.model.views[0].ext.archimate.pins['el-app'], { x: 20, y: 140, w: 140, h: 60 });
});

test('OMG XMI 2.5 bidirectional round-trip supports UML and SysML stereotypes', () => {
  const xmi = `<?xml version="1.0" encoding="UTF-8"?>
<xmi:XMI xmlns:xmi="http://www.omg.org/spec/XMI/20131001" xmlns:uml="http://www.omg.org/spec/UML/20131001" xmlns:sysml="http://www.omg.org/spec/SysML/20150709">
  <uml:Model xmi:type="uml:Model" xmi:id="m1" name="DroneSystem">
    <packagedElement xmi:type="uml:Class" xmi:id="b1" name="FlightController">
      <ownedAttribute xmi:type="uml:Property" xmi:id="b1-alt" name="altitude" type="Real" />
      <ownedOperation xmi:type="uml:Operation" xmi:id="b1-fly" name="hover">
        <ownedParameter xmi:type="uml:Parameter" xmi:id="p1" name="target" type="Real" />
        <ownedParameter xmi:type="uml:Parameter" xmi:id="pr" direction="return" type="Boolean" />
      </ownedOperation>
    </packagedElement>
    <packagedElement xmi:type="uml:Class" xmi:id="r1" name="MaxAltitudeReq" />
    <packagedElement xmi:type="uml:Abstraction" xmi:id="sat1" client="b1" supplier="r1" />
  </uml:Model>
  <sysml:Block xmi:id="st-b1" base_Class="b1" />
  <sysml:Requirement xmi:id="st-r1" base_Class="r1" id="REQ-01" text="Hover under 120m" />
  <sysml:Satisfy xmi:id="st-sat1" base_Abstraction="sat1" />
</xmi:XMI>`;

  const r1 = readXmi(xmi);
  assert.deepEqual(r1.report, []);
  assert.equal(r1.model.nodes.find(n => n.id === 'b1').type, 'sysml.Block');
  assert.equal(r1.model.nodes.find(n => n.id === 'r1').type, 'sysml.Requirement');
  assert.equal(r1.model.nodes.find(n => n.id === 'r1').props.reqId, 'REQ-01');
  assert.equal(r1.model.edges[0].type, 'sysml.Satisfy');

  const back = readXmi(writeXmi(r1.model));
  assert.deepEqual(back.report, []);
  assert.equal(back.model.nodes.find(n => n.id === 'b1').type, 'sysml.Block');
  assert.equal(back.model.nodes.find(n => n.id === 'r1').props.text, 'Hover under 120m');
  assert.equal(back.model.edges[0].type, 'sysml.Satisfy');
});

test('ArchiMate XML preserves native ea.* types and passes validate() on pinned ea-archimate fixture', () => {
  const src = JSON.parse(readFileSync(new URL('./fixtures/io-ea-archimate.json', import.meta.url), 'utf8'));
  const xml = writeArchimateXml(src);
  const back = readArchimateXml(xml);
  assert.deepEqual(back.report, []);
  assert.equal(back.model.nodes.find(n => n.id === 'drv').type, 'ea.Driver');
  assert.equal(back.model.nodes.find(n => n.id === 'act').type, 'ea.BusinessActor');
  assert.equal(back.model.nodes.find(n => n.id === 'act').parent, 'grp');
  assert.equal(back.model.nodes.find(n => n.id === 'app').type, 'ea.ApplicationComponent');
  assert.equal(back.model.nodes.find(n => n.id === 'node').type, 'ea.Node');
  assert.equal(back.model.edges.find(e => e.id === 'e3').type, 'ea.Serving');
  const probs = validate(back.model);
  assert.deepEqual(probs.filter(p => p.level === 'error' || p.rule === 'archimate-element' || p.rule === 'archimate-relationship'), []);
});

test('PlantUML C4 export scopes strictly to selected view without cross-view leakage', () => {
  const bookshop = JSON.parse(readFileSync(new URL('./fixtures/io-bookshop-c4.json', import.meta.url), 'utf8'));
  const ctxPuml = writePlantUml(bookshop, 'c4-context');
  assert.ok(ctxPuml.includes('c4-bookshop'));
  assert.equal(ctxPuml.includes('c4-catalogue'), false);
  assert.equal(ctxPuml.includes('c4-storefront'), false);
  assert.equal(ctxPuml.includes('c4-device'), false);
  const ctxBack = readPlantUml(ctxPuml);
  assert.equal(ctxBack.model.nodes.length, 6);
  assert.equal(ctxBack.model.views[0].diagram, 'c4.context');

  const c4Ex = JSON.parse(readFileSync(new URL('./fixtures/io-c4.json', import.meta.url), 'utf8'));
  const exCtxPuml = writePlantUml(c4Ex, 'context');
  assert.equal(exCtxPuml.includes('(catalogue,'), false);
  assert.equal(exCtxPuml.includes('(storefront,'), false);
  assert.equal(exCtxPuml.includes('(device,'), false);
  const exCtxBack = readPlantUml(exCtxPuml);
  assert.equal(exCtxBack.model.nodes.length, 6);
  assert.equal(exCtxBack.model.nodes.some(n => n.id === 'catalogue' || n.id === 'storefront' || n.id === 'device'), false);
});

test('OMG XMI preserves SysML block & property subtypes on pinned sysml-bdd fixture and passes validate()', () => {
  const src = JSON.parse(readFileSync(new URL('./fixtures/io-sysml-bdd.json', import.meta.url), 'utf8'));
  const xmi = writeXmi(src, 'ebike-blocks');
  const back = readXmi(xmi);
  assert.deepEqual(back.report, []);
  const ebike = back.model.nodes.find(n => n.id === 'ebike');
  assert.equal(ebike.type, 'sysml.Block');
  assert.equal(ebike.members.find(m => m.label === 'battery').type, 'sysml.PartProperty');
  assert.equal(ebike.members.find(m => m.label === 'dock').type, 'sysml.ReferenceProperty');
  assert.equal(ebike.members.find(m => m.label === 'batteryCapacity').type, 'sysml.ValueProperty');
  assert.equal(ebike.members.find(m => m.label === 'usable').type, 'sysml.ConstraintProperty');
  assert.equal(ebike.members.find(m => m.label === 'charge').type, 'sysml.Port');
  assert.equal(back.model.nodes.find(n => n.id === 'battery').members.find(m => m.label === 'dc').type, 'sysml.FlowProperty');
  assert.equal(back.model.nodes.find(n => n.id === 'charge-interface').type, 'sysml.InterfaceBlock');
  assert.equal(back.model.nodes.find(n => n.id === 'usable-energy').type, 'sysml.ConstraintBlock');
  assert.equal(back.model.nodes.find(n => n.id === 'energy').type, 'sysml.ValueType');
  const probs = validate(back.model);
  assert.deepEqual(probs.filter(p => p.level === 'error' || p.rule === 'member-kinds'), []);
});

test('all owned M4a src/**/*.js files contain ZERO #hex/rgb/hsl color literals', () => {
  const srcRoot = fileURLToPath(new URL('../src', import.meta.url));
  const files = [];
  const walk = dir => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.js')) files.push(full);
    }
  };
  walk(srcRoot);
  const rx = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;
  const hits = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    const m = text.match(rx);
    if (m) hits.push([f, m]);
  }
  assert.deepEqual(hits, []);
});
