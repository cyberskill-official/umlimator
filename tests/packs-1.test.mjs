import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import '../src/packs/ea.js';
import '../src/packs/sec.js';
import '../src/packs/data.js';
import '../src/packs/charts.js';
import '../src/packs/ops.js';

import { diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe } from '../src/map/insight.js';
import { svgOf } from '../src/draw/svg.js';
import { overlapIssues } from '../src/layout/audit.js';
import { mapContext } from '../src/map/context.js';
import { tablesOf } from '../src/page/print.js';

const PACK_FILES = ['ea.js', 'sec.js', 'data.js', 'charts.js', 'ops.js'];

const EXPECTED_TYPES = {
  ea: ['ea.archimate', 'ea.capability-map', 'ea.it-state', 'ea.arch-delta', 'ea.control-stack', 'ea.rbac-matrix'],
  sec: ['sec.threat-model', 'infra.k8s', 'infra.network', 'infra.rack'],
  data: ['data.medallion', 'data.dp-integration', 'data.db-schema', 'data.event-modeling', 'data.event-storming'],
  charts: ['chart.sankey', 'chart.bar', 'chart.line', 'chart.scatter', 'chart.heatmap', 'chart.treemap', 'chart.waterfall', 'chart.unit-grid'],
  ops: ['ops.swimlane', 'ops.service-blueprint', 'ops.gantt', 'ops.schedule-network', 'ops.kanban', 'ops.procedure'],
};

const FIXTURES = {
  'ea.archimate': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'grp', type: 'ea.Grouping', label: 'Core Platform' },
      { id: 'actor', type: 'ea.BusinessActor', label: 'Customer', parent: 'grp' },
      { id: 'app', type: 'ea.ApplicationComponent', label: 'Order Portal', parent: 'grp' },
      { id: 'node', type: 'ea.Node', label: 'K8s Cluster' },
    ],
    edges: [
      { id: 'e1', type: 'ea.Serving', from: 'app', to: 'actor', label: 'serves' },
      { id: 'e2', type: 'ea.Realization', from: 'node', to: 'app', label: 'hosts' },
    ],
    views: [{ id: 'v', title: 'ArchiMate View', diagram: 'ea.archimate', nodeIds: ['grp', 'actor', 'app', 'node'] }],
  }),
  'ea.capability-map': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'dom', type: 'ea.CapabilityGroup', label: 'Commerce', props: { owner: 'VP Product' } },
      { id: 'c1', type: 'ea.Capability', label: 'Checkout', parent: 'dom', props: { level: 'L2', maturity: 4, heat: 'high', status: 'invest' } },
      { id: 'c2', type: 'ea.Capability', label: 'Pricing', parent: 'dom', props: { level: 'L2', maturity: 2, heat: 'critical', status: 'target' } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Capability Heatmap', diagram: 'ea.capability-map', nodeIds: ['dom', 'c1', 'c2'] }],
  }),
  'ea.it-state': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'ext', type: 'ea.ExternalSystem', label: 'Payments Provider' },
      { id: 'app', type: 'ea.Application', label: 'Billing API', props: { lifecycle: 'invest', tech: 'Go', owner: 'Payments' } },
      { id: 'db', type: 'ea.Database', label: 'Ledger DB', props: { lifecycle: 'tolerate', tech: 'Postgres' } },
    ],
    edges: [
      { id: 'e1', type: 'ea.IntegrationFlow', from: 'app', to: 'ext', label: 'charges', props: { protocol: 'HTTPS' } },
      { id: 'e2', type: 'ea.DataFeed', from: 'app', to: 'db', label: 'writes' },
    ],
    views: [{ id: 'v', title: 'IT Landscape', diagram: 'ea.it-state', nodeIds: ['ext', 'app', 'db'] }],
  }),
  'ea.arch-delta': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'old', type: 'ea.SystemNode', label: 'Legacy Monolith', props: { state: 'decommission', phase: 'before' } },
      { id: 'gw', type: 'ea.ServiceNode', label: 'API Gateway', props: { state: 'modernize', phase: 'transition' } },
      { id: 'svc', type: 'ea.ServiceNode', label: 'Order Microservice', props: { state: 'introduce', phase: 'after' } },
    ],
    edges: [
      { id: 'e1', type: 'ea.DeltaFlow', from: 'old', to: 'gw', label: 'strangle', props: { state: 'retired' } },
      { id: 'e2', type: 'ea.DeltaFlow', from: 'gw', to: 'svc', label: 'routes', props: { state: 'new' } },
    ],
    views: [{ id: 'v', title: 'Modernization Delta', diagram: 'ea.arch-delta', nodeIds: ['old', 'gw', 'svc'] }],
  }),
  'ea.control-stack': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'l1', type: 'ea.ControlLayer', label: 'Identity & Access', props: { order: 1, domain: 'IAM' } },
      { id: 'l2', type: 'ea.ControlLayer', label: 'Data Protection', props: { order: 2, domain: 'Crypto' } },
      { id: 'c1', type: 'ea.Control', label: 'SSO + MFA', parent: 'l1', props: { controlId: 'AC-2', framework: 'SOC2', coverage: 'full', automated: true } },
      { id: 'c2', type: 'ea.Control', label: 'KMS Envelope', parent: 'l2', props: { controlId: 'SC-12', framework: 'ISO27001', coverage: 'partial', automated: false } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Control Stack', diagram: 'ea.control-stack', nodeIds: ['l1', 'l2', 'c1', 'c2'] }],
  }),
  'ea.rbac-matrix': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'admin', type: 'ea.Subject', label: 'Platform Admin', props: { scope: 'global' } },
      { id: 'viewer', type: 'ea.Subject', label: 'Auditor', props: { scope: 'read' } },
      { id: 'ledger', type: 'ea.Resource', label: 'Ledger Table', props: { classification: 'PII' } },
      { id: 'secrets', type: 'ea.Resource', label: 'Vault Secrets', props: { classification: 'Restricted' } },
    ],
    edges: [
      { id: 'p1', type: 'ea.Permission', from: 'admin', to: 'ledger', props: { effect: 'allow', actions: ['R', 'W'] } },
      { id: 'p2', type: 'ea.Permission', from: 'viewer', to: 'ledger', props: { effect: 'allow', actions: ['R'] } },
      { id: 'p3', type: 'ea.Permission', from: 'viewer', to: 'secrets', props: { effect: 'deny', actions: ['DENY'] } },
    ],
    views: [{ id: 'v', title: 'RBAC Matrix', diagram: 'ea.rbac-matrix', nodeIds: ['admin', 'viewer', 'ledger', 'secrets'] }],
  }),
  'sec.threat-model': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'dmz', type: 'sec.TrustBoundary', label: 'DMZ Boundary', props: { zone: 'dmz' } },
      { id: 'user', type: 'sec.Actor', label: 'External User' },
      { id: 'api', type: 'sec.Process', label: 'Public API', parent: 'dmz' },
      { id: 'db', type: 'sec.DataStore', label: 'User DB' },
      { id: 'thr', type: 'sec.Threat', label: 'Token Replay', props: { stride: 'S', severity: 'high', mitigated: true } },
      { id: 'mit', type: 'sec.Mitigation', label: 'Short JWT TTL' },
    ],
    edges: [
      { id: 'e1', type: 'sec.DataFlow', from: 'user', to: 'api', label: 'HTTPS', props: { encrypted: true, authenticated: true } },
      { id: 'e2', type: 'sec.DataFlow', from: 'api', to: 'db', label: 'TLS SQL', props: { encrypted: true, authenticated: true } },
      { id: 'e3', type: 'sec.AttackPath', from: 'thr', to: 'api', label: 'replay' },
      { id: 'e4', type: 'sec.Mitigates', from: 'mit', to: 'thr', label: 'mitigates' },
    ],
    views: [{ id: 'v', title: 'Threat Model', diagram: 'sec.threat-model', nodeIds: ['dmz', 'user', 'api', 'db', 'thr', 'mit'] }],
  }),
  'infra.k8s': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'ns', type: 'k8s.Namespace', label: 'prod' },
      { id: 'ing', type: 'k8s.Ingress', label: 'api-ing', parent: 'ns' },
      { id: 'svc', type: 'k8s.Service', label: 'api-svc', parent: 'ns', props: { serviceType: 'ClusterIP' } },
      { id: 'pod', type: 'k8s.Pod', label: 'api-pod', parent: 'ns' },
      { id: 'hpa', type: 'k8s.HPA', label: 'api-hpa', parent: 'ns', props: { minReplicas: 2, maxReplicas: 10 } },
      { id: 'pvc', type: 'k8s.PVC', label: 'data-pvc', parent: 'ns', props: { size: '50Gi' } },
    ],
    edges: [
      { id: 'e1', type: 'k8s.RoutesTo', from: 'ing', to: 'svc', props: { port: 443 } },
      { id: 'e2', type: 'k8s.Selects', from: 'svc', to: 'pod' },
      { id: 'e3', type: 'k8s.Scales', from: 'hpa', to: 'pod' },
      { id: 'e4', type: 'k8s.Mounts', from: 'pod', to: 'pvc' },
    ],
    views: [{ id: 'v', title: 'K8s Production', diagram: 'infra.k8s', nodeIds: ['ns', 'ing', 'svc', 'pod', 'hpa', 'pvc'] }],
  }),
  'infra.network': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'vpc', type: 'net.VPC', label: 'prod-vpc', props: { cidr: '10.0.0.0/16' } },
      { id: 'pub', type: 'net.Subnet', label: 'public-a', parent: 'vpc', props: { cidr: '10.0.1.0/24', tier: 'public', az: 'us-east-1a' } },
      { id: 'priv', type: 'net.Subnet', label: 'private-a', parent: 'vpc', props: { cidr: '10.0.2.0/24', tier: 'private', az: 'us-east-1a' } },
      { id: 'igw', type: 'net.Gateway', label: 'IGW', parent: 'pub' },
      { id: 'fw', type: 'net.Firewall', label: 'WAF', parent: 'pub' },
      { id: 'app', type: 'net.Endpoint', label: 'App Node', parent: 'priv' },
    ],
    edges: [
      { id: 'e1', type: 'net.Route', from: 'igw', to: 'fw', props: { cidr: '0.0.0.0/0' } },
      { id: 'e2', type: 'net.Allows', from: 'fw', to: 'app', label: '443' },
    ],
    views: [{ id: 'v', title: 'VPC Network', diagram: 'infra.network', nodeIds: ['vpc', 'pub', 'priv', 'igw', 'fw', 'app'] }],
  }),
  'infra.rack': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'cab1', type: 'rack.Cabinet', label: 'Rack A1', props: { totalU: 12, location: 'DC-West' } },
      { id: 'sw1', type: 'rack.Device', label: 'ToR Switch', parent: 'cab1', props: { deviceType: 'switch', uStart: 10, uHeight: 2, powerW: 250 } },
      { id: 'srv1', type: 'rack.Device', label: 'Compute-01', parent: 'cab1', props: { deviceType: 'server', uStart: 5, uHeight: 2, powerW: 600 } },
      { id: 'ups1', type: 'rack.Device', label: 'UPS-01', parent: 'cab1', props: { deviceType: 'ups', uStart: 1, uHeight: 3, powerW: 100 } },
    ],
    edges: [{ id: 'e1', type: 'rack.Link', from: 'srv1', to: 'sw1', label: '25GbE', props: { speed: '25G', media: 'fiber' } }],
    views: [{ id: 'v', title: 'Rack Elevation', diagram: 'infra.rack', nodeIds: ['cab1', 'sw1', 'srv1', 'ups1'] }],
  }),
  'data.medallion': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'src', type: 'data.Source', label: 'Kafka Clickstream' },
      { id: 'brz', type: 'data.BronzeTable', label: 'raw_events', props: { format: 'Delta', owner: 'Data Eng' } },
      { id: 'slv', type: 'data.SilverTable', label: 'clean_sessions', props: { format: 'Delta', sla: '15m' } },
      { id: 'gld', type: 'data.GoldTable', label: 'daily_revenue', props: { format: 'Iceberg', sla: '1h' } },
      { id: 'qp', type: 'data.QualityPolicy', label: 'Non-null IDs', props: { rules: 'not_null(id)', onFail: 'quarantine' } },
    ],
    edges: [
      { id: 'e1', type: 'data.Ingests', from: 'src', to: 'brz', label: 'stream' },
      { id: 'e2', type: 'data.Transforms', from: 'brz', to: 'slv', label: 'dedupe' },
      { id: 'e3', type: 'data.EnforcesQuality', from: 'qp', to: 'slv', label: 'checks' },
      { id: 'e4', type: 'data.Publishes', from: 'slv', to: 'gld', label: 'rollup' },
    ],
    views: [{ id: 'v', title: 'Lakehouse Medallion', diagram: 'data.medallion', nodeIds: ['src', 'brz', 'slv', 'gld', 'qp'] }],
  }),
  'data.dp-integration': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'erp', type: 'data.SourceSystem', label: 'SAP ERP', props: { owner: 'Finance IT' } },
      { id: 'ing', type: 'data.IngestionPipeline', label: 'CDC Pipeline' },
      { id: 'dp', type: 'data.DataProduct', label: 'Orders Product', props: { domain: 'Commerce', sla: '99.9%', owner: 'Data Mesh' } },
      { id: 'cat', type: 'data.Catalog', label: 'Data Catalog' },
      { id: 'bi', type: 'data.Consumer', label: 'BI Dashboards', props: { owner: 'Analytics' } },
    ],
    edges: [
      { id: 'e1', type: 'data.Batch', from: 'erp', to: 'ing', label: 'CDC' },
      { id: 'e2', type: 'data.Stream', from: 'ing', to: 'dp', label: 'Avro' },
      { id: 'e3', type: 'data.Contract', from: 'cat', to: 'dp', label: 'v2 schema' },
      { id: 'e4', type: 'data.API', from: 'dp', to: 'bi', label: 'SQL' },
    ],
    views: [{ id: 'v', title: 'Integration Hub', diagram: 'data.dp-integration', nodeIds: ['erp', 'ing', 'dp', 'cat', 'bi'] }],
  }),
  'data.db-schema': () => ({
    schemaVersion: 2,
    nodes: [
      {
        id: 'users', type: 'data.Table', label: 'users',
        members: [
          { id: 'users.id', type: 'data.Column', label: 'id', props: { dataType: 'uuid', primaryKey: true, nullable: false } },
          { id: 'users.email', type: 'data.Column', label: 'email', props: { dataType: 'text', unique: true, nullable: false } },
          { id: 'users.idx', type: 'data.Index', label: 'idx_users_email', props: { method: 'btree', unique: true, columns: ['email'] } },
        ],
      },
      {
        id: 'orders', type: 'data.Table', label: 'orders',
        members: [
          { id: 'orders.id', type: 'data.Column', label: 'id', props: { dataType: 'uuid', primaryKey: true, nullable: false } },
          { id: 'orders.uid', type: 'data.Column', label: 'user_id', props: { dataType: 'uuid', foreignKey: true, references: 'users.id' } },
        ],
      },
    ],
    edges: [{ id: 'fk1', type: 'data.ForeignKey', from: 'users', to: 'orders', props: { fromColumn: 'id', toColumn: 'user_id' } }],
    views: [{ id: 'v', title: 'Core SQL Schema', diagram: 'data.db-schema', nodeIds: ['users', 'orders'] }],
  }),
  'data.event-modeling': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'ui', type: 'em.UIView', label: 'Checkout Page', props: { step: 0, actor: 'Shopper' } },
      { id: 'cmd', type: 'em.Command', label: 'PlaceOrder', props: { step: 1, slice: 'Order' } },
      { id: 'evt', type: 'em.Event', label: 'OrderPlaced', props: { step: 2, slice: 'Order' } },
      { id: 'rm', type: 'em.ReadModel', label: 'OrderSummary', props: { step: 3, slice: 'Order' } },
    ],
    edges: [
      { id: 'e1', type: 'em.Triggers', from: 'ui', to: 'cmd' },
      { id: 'e2', type: 'em.Produces', from: 'cmd', to: 'evt' },
      { id: 'e3', type: 'em.Projects', from: 'evt', to: 'rm' },
    ],
    views: [{ id: 'v', title: 'Checkout Event Model', diagram: 'data.event-modeling', nodeIds: ['ui', 'cmd', 'evt', 'rm'] }],
  }),
  'data.event-storming': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'bc', type: 'es.BoundedContext', label: 'Billing' },
      { id: 'act', type: 'es.Actor', label: 'Subscriber', parent: 'bc' },
      { id: 'cmd', type: 'es.Command', label: 'RenewPlan', parent: 'bc' },
      { id: 'agg', type: 'es.Aggregate', label: 'Subscription', parent: 'bc' },
      { id: 'evt', type: 'es.DomainEvent', label: 'PlanRenewed', parent: 'bc' },
      { id: 'pol', type: 'es.Policy', label: 'Send Invoice', parent: 'bc' },
      { id: 'cmd2', type: 'es.Command', label: 'IssueInvoice', parent: 'bc' },
    ],
    edges: [
      { id: 'e1', type: 'es.Flow', from: 'act', to: 'cmd' },
      { id: 'e2', type: 'es.Flow', from: 'cmd', to: 'agg' },
      { id: 'e3', type: 'es.Flow', from: 'agg', to: 'evt' },
      { id: 'e4', type: 'es.Flow', from: 'evt', to: 'pol' },
      { id: 'e5', type: 'es.Flow', from: 'pol', to: 'cmd2' },
    ],
    views: [{ id: 'v', title: 'Billing Event Storming', diagram: 'data.event-storming', nodeIds: ['bc', 'act', 'cmd', 'agg', 'evt', 'pol', 'cmd2'] }],
  }),
  'chart.sankey': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'web', type: 'chart.Stage', label: 'Web', props: { column: 0 } },
      { id: 'mob', type: 'chart.Stage', label: 'Mobile', props: { column: 0 } },
      { id: 'cart', type: 'chart.Stage', label: 'Cart', props: { column: 1 } },
      { id: 'paid', type: 'chart.Stage', label: 'Paid', props: { column: 2 } },
    ],
    edges: [
      { id: 'f1', type: 'chart.Flow', from: 'web', to: 'cart', props: { value: 60 } },
      { id: 'f2', type: 'chart.Flow', from: 'mob', to: 'cart', props: { value: 40 } },
      { id: 'f3', type: 'chart.Flow', from: 'cart', to: 'paid', props: { value: 85 } },
    ],
    views: [{ id: 'v', title: 'Funnel Sankey', diagram: 'chart.sankey', nodeIds: ['web', 'mob', 'cart', 'paid'] }],
  }),
  'chart.bar': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'q1', type: 'chart.Bar', label: 'Q1', props: { value: 42, series: 'ARR' } },
      { id: 'q2', type: 'chart.Bar', label: 'Q2', props: { value: 58, series: 'ARR' } },
      { id: 'q3', type: 'chart.Bar', label: 'Q3', props: { value: 76, series: 'ARR' } },
      { id: 'q4', type: 'chart.Bar', label: 'Q4', props: { value: 94, series: 'ARR' } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Quarterly ARR', diagram: 'chart.bar', nodeIds: ['q1', 'q2', 'q3', 'q4'] }],
  }),
  'chart.line': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'p1', type: 'chart.Point', label: 'Jan', props: { series: 'Latency', x: 1, y: 120 } },
      { id: 'p2', type: 'chart.Point', label: 'Feb', props: { series: 'Latency', x: 2, y: 95 } },
      { id: 'p3', type: 'chart.Point', label: 'Mar', props: { series: 'Latency', x: 3, y: 62 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'P95 Latency Trend', diagram: 'chart.line', nodeIds: ['p1', 'p2', 'p3'] }],
  }),
  'chart.scatter': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 's1', type: 'chart.Bubble', label: 'Auth', props: { x: 20, y: 80, size: 14, category: 'Core' } },
      { id: 's2', type: 'chart.Bubble', label: 'Search', props: { x: 65, y: 55, size: 28, category: 'Edge' } },
      { id: 's3', type: 'chart.Bubble', label: 'Billing', props: { x: 85, y: 90, size: 22, category: 'Core' } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Risk vs Value', diagram: 'chart.scatter', nodeIds: ['s1', 's2', 's3'] }],
  }),
  'chart.heatmap': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'c11', type: 'chart.Cell', label: 'US/API', props: { row: 'US', col: 'API', value: 12 } },
      { id: 'c12', type: 'chart.Cell', label: 'US/DB', props: { row: 'US', col: 'DB', value: 84 } },
      { id: 'c21', type: 'chart.Cell', label: 'EU/API', props: { row: 'EU', col: 'API', value: 45 } },
      { id: 'c22', type: 'chart.Cell', label: 'EU/DB', props: { row: 'EU', col: 'DB', value: 68 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Latency Heatmap', diagram: 'chart.heatmap', nodeIds: ['c11', 'c12', 'c21', 'c22'] }],
  }),
  'chart.treemap': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'cloud', type: 'chart.Group', label: 'Cloud Spend' },
      { id: 'comp', type: 'chart.Tile', label: 'Compute', parent: 'cloud', props: { value: 55 } },
      { id: 'stor', type: 'chart.Tile', label: 'Storage', parent: 'cloud', props: { value: 25 } },
      { id: 'net', type: 'chart.Tile', label: 'Egress', parent: 'cloud', props: { value: 20 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Spend Treemap', diagram: 'chart.treemap', nodeIds: ['cloud', 'comp', 'stor', 'net'] }],
  }),
  'chart.waterfall': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'w1', type: 'chart.Step', label: 'Base ARR', props: { kind: 'start', value: 100 } },
      { id: 'w2', type: 'chart.Step', label: 'Expansion', props: { kind: 'increase', value: 35 } },
      { id: 'w3', type: 'chart.Step', label: 'Churn', props: { kind: 'decrease', value: -15 } },
      { id: 'w4', type: 'chart.Step', label: 'Ending ARR', props: { kind: 'total', value: 120 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'ARR Bridge', diagram: 'chart.waterfall', nodeIds: ['w1', 'w2', 'w3', 'w4'] }],
  }),
  'chart.unit-grid': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'pass', type: 'chart.Segment', label: 'Passing', props: { value: 82 } },
      { id: 'warn', type: 'chart.Segment', label: 'Warning', props: { value: 12 } },
      { id: 'fail', type: 'chart.Segment', label: 'Failing', props: { value: 6 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'SLO Waffle Grid', diagram: 'chart.unit-grid', nodeIds: ['pass', 'warn', 'fail'] }],
  }),
  'ops.swimlane': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'l1', type: 'ops.Lane', label: 'Sales', props: { order: 0 } },
      { id: 'l2', type: 'ops.Lane', label: 'Legal', props: { order: 1 } },
      { id: 's0', type: 'ops.Start', label: 'Quote Requested', parent: 'l1' },
      { id: 's1', type: 'ops.Step', label: 'Draft Contract', parent: 'l1', props: { sla: '2h' } },
      { id: 's2', type: 'ops.Step', label: 'Redline Review', parent: 'l2', props: { sla: '1d' } },
      { id: 's3', type: 'ops.End', label: 'Signed', parent: 'l1' },
    ],
    edges: [
      { id: 'e1', type: 'ops.Handoff', from: 's0', to: 's1' },
      { id: 'e2', type: 'ops.Handoff', from: 's1', to: 's2', label: 'MSA' },
      { id: 'e3', type: 'ops.Handoff', from: 's2', to: 's3', label: 'Approved' },
    ],
    views: [{ id: 'v', title: 'Deal Desk Swimlanes', diagram: 'ops.swimlane', nodeIds: ['l1', 'l2', 's0', 's1', 's2', 's3'] }],
  }),
  'ops.service-blueprint': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'ev', type: 'ops.Evidence', label: 'Checkout Receipt' },
      { id: 'ca', type: 'ops.CustomerAction', label: 'Submit Order' },
      { id: 'fs', type: 'ops.FrontstageAction', label: 'Show Confirmation', props: { touchpoint: 'Web UI' } },
      { id: 'bs', type: 'ops.BackstageAction', label: 'Charge Card', props: { system: 'Payment Gateway', failPoint: true } },
      { id: 'sp', type: 'ops.SupportProcess', label: 'Fraud Screening' },
    ],
    edges: [
      { id: 'e1', type: 'ops.Interaction', from: 'ca', to: 'ev' },
      { id: 'e2', type: 'ops.Interaction', from: 'ca', to: 'fs' },
      { id: 'e3', type: 'ops.Interaction', from: 'fs', to: 'bs' },
      { id: 'e4', type: 'ops.SupportFlow', from: 'bs', to: 'sp' },
    ],
    views: [{ id: 'v', title: 'Checkout Service Blueprint', diagram: 'ops.service-blueprint', nodeIds: ['ev', 'ca', 'fs', 'bs', 'sp'] }],
  }),
  'ops.gantt': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 't1', type: 'ops.Task', label: 'Design RFC', props: { duration: 3, progress: 100 } },
      { id: 't2', type: 'ops.Task', label: 'Core Engine', props: { duration: 5, progress: 60 } },
      { id: 't3', type: 'ops.Task', label: 'Docs Draft', props: { duration: 2, progress: 40 } },
      { id: 'm1', type: 'ops.Milestone', label: 'GA Release' },
    ],
    edges: [
      { id: 'd1', type: 'ops.Dependency', from: 't1', to: 't2' },
      { id: 'd2', type: 'ops.Dependency', from: 't1', to: 't3' },
      { id: 'd3', type: 'ops.Dependency', from: 't2', to: 'm1' },
      { id: 'd4', type: 'ops.Dependency', from: 't3', to: 'm1' },
    ],
    views: [{ id: 'v', title: 'Release Gantt', diagram: 'ops.gantt', nodeIds: ['t1', 't2', 't3', 'm1'] }],
  }),
  'ops.schedule-network': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'start', type: 'ops.StartMilestone', label: 'Kickoff' },
      { id: 'a1', type: 'ops.Activity', label: 'Schema', props: { optimistic: 2, mostLikely: 4, pessimistic: 6 } },
      { id: 'a2', type: 'ops.Activity', label: 'UI', props: { duration: 2 } },
      { id: 'end', type: 'ops.EndMilestone', label: 'Launch' },
    ],
    edges: [
      { id: 'p1', type: 'ops.Precedence', from: 'start', to: 'a1' },
      { id: 'p2', type: 'ops.Precedence', from: 'start', to: 'a2' },
      { id: 'p3', type: 'ops.Precedence', from: 'a1', to: 'end' },
      { id: 'p4', type: 'ops.Precedence', from: 'a2', to: 'end' },
    ],
    views: [{ id: 'v', title: 'Launch PERT Network', diagram: 'ops.schedule-network', nodeIds: ['start', 'a1', 'a2', 'end'] }],
  }),
  'ops.kanban': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'c1', type: 'ops.Column', label: 'In Progress', props: { order: 0, wipLimit: 3 } },
      { id: 'c2', type: 'ops.Column', label: 'Done', props: { order: 1 } },
      { id: 'k1', type: 'ops.Card', label: 'Build Packs', parent: 'c1', props: { priority: 'high', assignee: 'Alex', points: 5 } },
      { id: 'k2', type: 'ops.Card', label: 'Security Audit', parent: 'c1', props: { priority: 'urgent', blocked: true, blockedReason: 'Awaiting pen-test' } },
      { id: 'k3', type: 'ops.Card', label: 'RFC Signoff', parent: 'c2', props: { priority: 'low', points: 2 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Sprint Board', diagram: 'ops.kanban', nodeIds: ['c1', 'c2', 'k1', 'k2', 'k3'] }],
  }),
  'ops.procedure': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'st1', type: 'ops.Stage', label: 'Pre-flight', props: { order: 1, gate: 'Lead Approval' } },
      { id: 's1', type: 'ops.Step', label: 'Run Smoke Suite', parent: 'st1', props: { stepNumber: '1.1', automated: true, owner: 'CI' } },
      { id: 'g1', type: 'ops.Gate', label: 'Change Freeze Check', parent: 'st1', props: { owner: 'Release Mgr' } },
      { id: 's2', type: 'ops.Step', label: 'Canary Rollout', props: { stepNumber: '2.1', owner: 'SRE', rollback: 'Revert Helm' } },
    ],
    edges: [
      { id: 'e1', type: 'ops.Next', from: 's1', to: 'g1' },
      { id: 'e2', type: 'ops.Next', from: 'g1', to: 's2' },
      { id: 'e3', type: 'ops.Rollback', from: 's2', to: 's1', label: 'abort' },
    ],
    views: [{ id: 'v', title: 'Production Release SOP', diagram: 'ops.procedure', nodeIds: ['st1', 's1', 'g1', 's2'] }],
  }),
};

test('all 5 pack files have ZERO color literals and follow build.mjs single-line import/export rules', () => {
  for (const file of PACK_FILES) {
    const src = readFileSync(new URL(`../src/packs/${file}`, import.meta.url), 'utf8');
    const found = src.match(/#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g) || [];
    assert.deepEqual(found, [], `${file} contains forbidden color literals: ${found.join(', ')}`);
    const lines = src.trimEnd().split('\n');
    let seenBody = false;
    lines.forEach((l, idx) => {
      if (l.startsWith('import ')) assert.equal(seenBody, false, `${file}:${idx + 1} import after body`);
      else if (l !== '') seenBody = true;
    });
    assert.ok(lines[lines.length - 1].startsWith('export {'), `${file} must end with single-line export { ... };`);
  }
});

test('all 29 diagram types are registered with complete descriptors', () => {
  const allIds = Object.values(EXPECTED_TYPES).flat();
  assert.equal(allIds.length, 29);
  for (const [pack, ids] of Object.entries(EXPECTED_TYPES)) {
    for (const id of ids) {
      const T = diagramOf({ diagram: id });
      assert.ok(T, `missing registered diagram type ${id}`);
      assert.equal(T.pack, pack, `${id} pack mismatch`);
      assert.ok(typeof T.title === 'string' && T.title.length > 0, `${id} missing title`);
      assert.ok(Array.isArray(T.elements) && T.elements.length > 0, `${id} missing elements`);
      assert.ok(Array.isArray(T.lines), `${id} missing lines`);
      assert.ok(T.props && typeof T.props === 'object', `${id} missing props`);
      assert.ok(typeof T.layout === 'function' || (T.layout && typeof T.layout.run === 'function'), `${id} missing layout`);
      assert.equal(typeof T.validate, 'function', `${id} missing validate`);
      assert.ok(T.rules && typeof T.rules === 'object', `${id} missing rules`);
      assert.equal(typeof T.describe, 'function', `${id} missing describe`);
      assert.ok(T.edits && typeof T.edits.add === 'function', `${id} missing edits.add`);
    }
  }
});

test('all 29 diagram types pass validate(), layout(), svgOf(), check(), describe(), apply(), diff(), direction, grid, and stableFrom', () => {
  for (const id of Object.values(EXPECTED_TYPES).flat()) {
    const makeModel = FIXTURES[id];
    assert.ok(makeModel, `missing test fixture for ${id}`);
    const m = makeModel();

    // 1. validate()
    const probs = validate(m);
    const errs = probs.filter(p => p.level === 'error');
    assert.deepEqual(errs, [], `${id} validate errors: ${JSON.stringify(errs)}`);

    // 2. layout() determinism & geometry contract
    const g1 = layout(m, 'v');
    const g2 = layout(m, 'v');
    const geoSig = g => JSON.stringify({
      nodes: g.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
      edges: g.edges.map(e => [e.id, e.from, e.to, e.pts, e.lbl]),
      families: (g.families || []).map(f => [f.id, f.x, f.y, f.w, f.h]),
      bounds: g.bounds,
      slots: g.slots,
      order: g.order,
    });
    assert.equal(geoSig(g1), geoSig(g2), `${id} layout not deterministic`);
    assert.ok(Array.isArray(g1.nodes) && g1.nodes.length > 0, `${id} empty nodes`);
    assert.ok(g1.byId && typeof g1.byId === 'object', `${id} missing byId`);
    assert.ok(g1.bounds && g1.bounds.w > 0 && g1.bounds.h > 0, `${id} invalid bounds`);
    assert.ok(Array.isArray(g1.slots) && g1.slots.length > 0, `${id} missing slots`);
    assert.ok(Array.isArray(g1.legend) && g1.legend.length > 0, `${id} missing legend`);
    assert.deepEqual(overlapIssues(g1, id), [], `${id} has node overlaps`);
    assert.deepEqual(check(m, 'v').filter(i => /overlap/i.test(i.message)), [], `${id} check() reported overlap`);

    // 3. svgOf() + draw() markup & zero color literals in SVG
    const T = diagramOf({ diagram: id });
    const layers = typeof T.draw === 'function' ? T.draw(g1) : { under: '', over: '' };
    const svg = svgOf(g1, { title: m.views[0].title, under: layers.under, over: layers.over });
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), `${id} invalid svg`);
    assert.deepEqual(svg.match(/#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g) || [], [], `${id} SVG baked in color literal`);
    for (const n of g1.nodes) {
      assert.ok(svg.includes(`data-id="${n.id}"`), `${id} SVG missing node ${n.id}`);
    }

    // 4. direction: 'down' & grid: 4 snapping
    const mDownGrid = { ...m, grid: 4, views: [{ ...m.views[0], direction: 'down', grid: 4 }] };
    const gd = layout(mDownGrid, 'v');
    for (const n of gd.nodes) {
      assert.equal(n.x % 4, 0, `${id} node ${n.id}.x (${n.x}) not snapped to grid 4`);
      assert.equal(n.y % 4, 0, `${id} node ${n.id}.y (${n.y}) not snapped to grid 4`);
      assert.equal(n.w % 4, 0, `${id} node ${n.id}.w (${n.w}) not snapped to grid 4`);
      assert.equal(n.h % 4, 0, `${id} node ${n.id}.h (${n.h}) not snapped to grid 4`);
    }

    // 5. describe()
    const desc = describe(m, 'v');
    assert.ok(typeof desc === 'string' && desc.includes(m.views[0].title), `${id} describe() invalid`);

    // 6. apply() via edits + diff() + stableFrom
    const entry = T.elements[T.elements.length - 1];
    const addCmds = T.edits.add(m, m.views[0], entry, 'Added Item', {});
    const m2 = apply(m, addCmds);
    assert.equal(m2.nodes.length, m.nodes.length + 1, `${id} apply(edits.add) failed`);
    const d = diff(m, m2);
    assert.ok(d.model && d.stableFrom, `${id} diff missing model or stableFrom`);
    const gs = layout(d.model, 'v', { stableFrom: d.stableFrom });
    assert.ok(gs.nodes.length >= g1.nodes.length, `${id} layout after diff/stableFrom failed`);
  }
});

test('domain validation rules & CPM/WIP/rack/SQL checks fire accurately', () => {
  // Rack U-overlap error
  const rackBad = FIXTURES['infra.rack']();
  rackBad.nodes[2].props.uStart = 10; // collides with sw1 at U10..U11
  assert.ok(validate(rackBad).some(p => p.rule === 'rack-u-overlap' && p.level === 'error'));

  // K8s HPA bounds error
  const k8sBad = FIXTURES['infra.k8s']();
  k8sBad.nodes.find(n => n.id === 'hpa').props = { minReplicas: 12, maxReplicas: 4 };
  assert.ok(validate(k8sBad).some(p => p.rule === 'k8s-hpa-bounds' && p.level === 'error'));

  // Kanban WIP limit & blockedReason warning
  const kanBad = FIXTURES['ops.kanban']();
  kanBad.nodes[0].props.wipLimit = 1;
  delete kanBad.nodes[3].props.blockedReason;
  const kanProbs = validate(kanBad);
  assert.ok(kanProbs.some(p => p.rule === 'kanban-wip'));
  assert.ok(kanProbs.some(p => p.rule === 'kanban-blocked-reason'));

  // PERT/CPM slack calculation & critical path
  const pert = FIXTURES['ops.schedule-network']();
  const pertGeo = layout(pert, 'v');
  assert.equal(pertGeo.byId.a1.dur, 4);
  assert.equal(pertGeo.byId.a1.slack, 0);
  assert.equal(pertGeo.byId.a1.critical, true);
  assert.equal(pertGeo.byId.a2.slack, 2);
  assert.equal(pertGeo.byId.a2.critical, false);

  // DB Schema member edit + validation
  const db = FIXTURES['data.db-schema']();
  const dbT = diagramOf({ diagram: 'data.db-schema' });
  const db2 = apply(db, dbT.edits.member(db, db.views[0], 'orders', null, 'total numeric'));
  assert.equal(db2.nodes.find(n => n.id === 'orders').members.length, 3);

  // edits.connect & edits.rename across packs
  for (const id of ['ea.archimate', 'sec.threat-model', 'data.medallion', 'chart.sankey', 'ops.procedure']) {
    const m = FIXTURES[id]();
    const T = diagramOf({ diagram: id });
    const n0 = m.nodes.find(n => !T.boxes || !T.boxes(m, m.views[0]).some(b => b.id === n.id));
    const n1 = [...m.nodes].reverse().find(n => n.id !== n0.id && (!T.boxes || !T.boxes(m, m.views[0]).some(b => b.id === n.id)));
    const renamed = apply(m, T.edits.rename(m, m.views[0], n0.id, 'Renamed Node'));
    assert.equal(renamed.nodes.find(n => n.id === n0.id).label, 'Renamed Node', `${id} rename failed`);
    if (T.edits.connect && n0 && n1) {
      const connected = apply(m, T.edits.connect(m, m.views[0], n0.id, n1.id, {}, T.lines[0]));
      assert.equal(connected.edges.length, m.edges.length + 1, `${id} connect failed`);
    }
  }
});

test('stableFrom pins and explicit view.layout pins preserve unchanged node cells', () => {
  for (const id of ['ea.it-state', 'sec.threat-model', 'data.medallion', 'ops.schedule-network']) {
    const m1 = FIXTURES[id]();
    const g1 = layout(m1, 'v');
    const first = g1.nodes[0];
    const mPinned = { ...m1, views: [{ ...m1.views[0], layout: { [first.id]: [first.col, first.row + 1] } }] };
    const gp = layout(mPinned, 'v');
    assert.equal(gp.byId[first.id].row, first.row + 1, `${id} explicit layout pin not honored`);

    const T = diagramOf({ diagram: id });
    const m2 = apply(m1, T.edits.add(m1, m1.views[0], T.elements[T.elements.length - 1], 'Extra', {}));
    const gStable = layout(m2, 'v', { stableFrom: m1 });
    assert.ok(gStable.byId[first.id], `${id} stableFrom lost existing node`);
  }
});

test('concatenating all 5 packs with src/ core+typed parses cleanly with zero symbol collisions', () => {
  const root = new URL('../', import.meta.url);
  const strip = rel => {
    const src = readFileSync(new URL(rel, root), 'utf8').replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '');
    const lines = src.trimEnd().split('\n');
    let j = lines.length; if (lines[j - 1].startsWith('export {')) j--;
    return lines.slice(0, j).join('\n');
  };
  const files = [
    'src/core/model.js', 'src/core/registry.js', 'src/core/warn.js', 'src/core/text.js', 'src/core/history.js', 'src/core/apply.js',
    'src/draw/shapes.js', 'src/draw/lines.js', 'src/draw/svg.js',
    'src/layout/tune.js', 'src/layout/layered.js', 'src/layout/audit.js', 'src/layout/lanes.js',
    'src/map/kinds.js', 'src/map/typed.js', 'src/map/cards.js', 'src/map/context.js', 'src/map/api.js',
    'src/typed/layout.js', 'src/typed/draw.js', 'src/typed/edit.js',
    'src/packs/ea.js', 'src/packs/sec.js', 'src/packs/data.js', 'src/packs/charts.js', 'src/packs/ops.js',
  ];
  const tmp = mkdtempSync(join(tmpdir(), 'umlimator-packs1-'));
  try {
    const bundle = join(tmp, 'packs1-bundle.mjs');
    writeFileSync(bundle, files.map(strip).join('\n') + '\n');
    const res = spawnSync(process.execPath, ['--check', bundle], { encoding: 'utf8' });
    assert.equal(res.status, 0, `concatenated bundle failed --check:\n${res.stderr}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('all 29 M2a types define word, rows, text hooks and satisfy audit 30 & audit 35', () => {
  const cells = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w, drawnAs = w => (w === 'Line' ? 'a plain line' : an(w.toLowerCase()));
  const allIds = Object.values(EXPECTED_TYPES).flat();
  const warn = console.warn; console.warn = () => {};
  try {
    for (const d of allIds) {
      const T = diagramOf({ diagram: d });
      assert.equal(typeof T.word, 'function', `${d} missing word hook`);
      assert.equal(typeof T.rows, 'function', `${d} missing rows hook`);
      assert.equal(typeof T.text, 'function', `${d} missing text hook`);

      // audit 30 check across undefined, "", and "fooBar"
      const seen = {};
      for (const type of [undefined, '', 'fooBar']) {
        const has = type === undefined ? {} : { type }, q = JSON.stringify(type);
        const not = eg => (type === undefined ? `has no <notation>.<Name> type (${eg})` : `type ${q} is not <notation>.<Name> (${eg})`);
        const m = {
          schemaVersion: 2,
          nodes: [{ id: 'x', label: 'Thing', ...has, members: [{ id: 'mm', label: 'zork', ...has }] }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
          edges: [],
          views: [{ id: 'v', diagram: d, title: 'V', nodeIds: ['x', 'a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'qux', ...has }] }],
        };
        const g = layout(m, 'v'), n = g.nodes.find(y => y.id === 'x'), e = g.edges.find(y => y.id === 'e' || (y.ids || []).includes('e'));
        const ps = validate(m), at = p => (ps.find(y => y.path === p) || {}).message, ctx = mapContext(m), [els, lines] = tablesOf(ctx, ctx.V.v, ctx.buildGeo('v'));
        const row = els.rows.find(r => r.includes('<b>Thing</b>')), k = row && cells(row)[1], desc = describe(m, 'v'), lr = lines.rows[0], lk = lr && cells(lr).at(-1);
        const word = n && typeof n.aria === 'string' && n.aria.includes(' Thing') ? n.aria.slice(0, n.aria.indexOf(' Thing')) : null;
        if (type !== 'fooBar') seen.node ??= n && n.aria; else assert.equal(word, k, `${d} fooBar node word mismatch`);
        if (type === '') assert.equal(n && n.aria, seen.node, `${d} "" node aria differs from undefined`);
        if (type !== 'fooBar') {
          assert.ok(word && k === word, `${d} ${q} node Kind mismatch: ${n?.aria} vs ${k}`);
          assert.ok(new RegExp(`\\b${word}`, 'i').test(desc) && /Thing/.test(desc), `${d} ${q} describe missing ${word} Thing`);
          if (type === '') assert.equal(at('nodes[0].type'), `type "" is not <notation>.<Name> (uml.Class): drawn as ${an(String(word).toLowerCase())}`);
          assert.ok(!JSON.stringify(g).includes('zork'), `${d} ${q} drew untyped member zork`);
          assert.equal(at('nodes[0].members[0].type'), `${not('uml.Property')}: not drawn`);
        }
        const lw = e && typeof e.aria === 'string' ? e.aria.slice(0, Math.min(...[' qux', ' from'].map(w => e.aria.indexOf(w)).filter(i => i > 0))) : null;
        if (type !== 'fooBar') seen.line ??= e && e.aria;
        if (type === '') assert.equal(e && e.aria, seen.line, `${d} "" line aria differs from undefined`);
        if (!e) assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: not drawn`, `${d} ${q} undrawn line warning mismatch`);
        else {
          assert.ok(lk === lw || (type === 'fooBar' && lw === 'Line' && lk === 'fooBar'), `${d} ${q} line Kind mismatch: ${e.aria} vs ${lk}`);
          assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: drawn as ${drawnAs(type === 'fooBar' && lw === 'fooBar' ? 'Line' : lw)}`);
        }
      }

      // audit 35 check on fixture: label: "" vs omitted label
      const relabel = (m, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (m.nodes || []).forEach(n => { go(n); (n.members || []).forEach(go); });
        (m.edges || []).forEach(go);
        (m.views || []).forEach(v => (Array.isArray(v.edges) ? v.edges : []).forEach(go));
        return m;
      };
      const said = m => {
        const ctx = mapContext(m), out = { validate: validate(m).map(p => p.message) };
        (m.views || []).filter(v => v.diagram).forEach(v => {
          out[v.id] = { svg: ctx.buildView(v.id).markup.replace(/\bg\d+-/g, 'g-'), describe: describe(m, v.id), pdf: tablesOf(ctx, ctx.V[v.id], layout(m, v.id)) };
        });
        return out;
      };
      const m0 = FIXTURES[d]();
      const none = said(relabel(structuredClone(m0), undefined));
      const blank = said(relabel(structuredClone(m0), ''));
      assert.deepEqual(blank.validate, none.validate, `${d} audit 35 validate mismatch`);
      assert.deepEqual(blank.v.describe, none.v.describe, `${d} audit 35 describe mismatch`);
      assert.deepEqual(blank.v.pdf, none.v.pdf, `${d} audit 35 pdf mismatch`);
      assert.deepEqual(blank.v.svg, none.v.svg, `${d} audit 35 svg mismatch`);
      [...blank.v.svg.matchAll(/aria-label="([^"]*)"/g)].map(x => x[1]).forEach(a => {
        assert.ok(a.trim() && !/ {2}| ,| (of|in|to|from)$/.test(a), `${d} bad aria-label: ${JSON.stringify(a)}`);
      });
    }
  } finally { console.warn = warn; }
});

test('a unit grid legend card cuts a long name short of its colour bar', async () => {
  // the bar stands 2 to 6 px inside the card's left edge and is painted in the page since 2026.12.9; a name fitted to the
  // card's width less 8 began 4 px inside, on the bar. It is fitted to the width less 16
  await import('../src/map/typed.js'); await import('../src/typed/draw.js');
  const { mapContext } = await import('../src/map/context.js'), { textW } = await import('../src/core/text.js');
  const names = ['Renewed early by the whole account team', 'Trial conversions of small businesses', 'Churned within the first quarter of use'];
  const m = { schemaVersion: 2, root: 'v', nodes: names.map((label, i) => ({ id: 's' + i, type: 'chart.Segment', label, props: { value: [82, 12, 6][i], category: 'Health' } })), edges: [],
    views: [{ id: 'v', diagram: 'chart.unit-grid', nodeIds: ['s0', 's1', 's2'] }] };
  const svg = mapContext(structuredClone(m), {}).buildView('v').markup, at = (s, k) => new RegExp('\\b' + k + '="([^"]*)"').exec(s)[1];
  let cards = 0;
  for (const id of ['s0', 's1', 's2']) for (const g of svg.matchAll(new RegExp(`<g class="node chart-rect" data-id="[^"]*${id}[^"]*"[\\s\\S]*?</g>`, 'g'))) {
    const bar = /<rect[^>]*class="n-accent"[^>]*width="4"[^>]*>|<rect[^>]*width="4"[^>]*class="n-accent"[^>]*>/.exec(g[0]), t = /<text\b([^>]*class="c-name"[^>]*)>([^<]*)<\/text>/.exec(g[0]);
    if (!bar || !t) continue;
    cards++;
    const text = t[2].replace(/&amp;/g, '&'), left = +at(t[1], 'x') - textW(text, 10.5) / 2, right = +at(bar[0], 'x') + 4;
    assert.match(text, /\u2026$/, `${id}: the name is cut: ${text}`);
    assert.ok(left >= right + 1.5, `${id}: the name begins ${left.toFixed(1)}, the bar ends ${right}`);
  }
  assert.equal(cards, 3, 'three legend cards with a bar and a name');
  // and a name that fitted before the bar was cleared still does: the card is 8 px wider for it
  const short = structuredClone(m); short.nodes[0].label = 'Subscriptions'; short.nodes[0].props.value = 32; short.nodes[1].props.value = 60; short.nodes[2].props.value = 8;
  assert.ok(mapContext(short, {}).buildView('v').markup.includes('>Subscriptions \u00b7 32% (32/100)</text>'), 'an ordinary name is drawn whole');
});
