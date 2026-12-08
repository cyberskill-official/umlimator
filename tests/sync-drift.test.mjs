import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { syncModel } from '../src/sync/sync.js';
import { extractTerraform } from '../src/sync/terraform.js';
import { extractK8sHelm } from '../src/sync/k8s-helm.js';
import { extractOpenApi } from '../src/sync/openapi.js';
import { extractAsyncApi } from '../src/sync/asyncapi.js';
import { extractGraphql } from '../src/sync/graphql.js';
import { extractProto } from '../src/sync/proto.js';
import { extractSql, INTROSPECTION_QUERIES } from '../src/sync/sql.js';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';
import { normalizeObserved } from '../src/sync/telemetry.js';
import { diff, drift } from '../src/map/diff.js';
import { layout } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import '../src/uml/class.js';
import '../src/c4/c4.js';
import '../src/packs/ea.js';
import '../src/packs/data.js';

test('syncModel matches by id or meta.sourceKey and preserves 100% of pins, nodeOverrides, stories, lenses, rules, and stableFrom', () => {
  const existing = {
    schemaVersion: 3,
    title: 'Payments Platform',
    skin: 'editorial-light',
    grid: 4,
    rules: [{ id: 'r-no-cycles', noCycles: true }],
    lenses: [{ id: 'l-owner', title: 'Owner', color: 'owner' }],
    stories: [{ id: 's-checkout', title: 'Checkout', steps: [{ view: 'infra', highlight: ['svc-api'] }] }],
    nodes: [
      { id: 'svc-api', label: 'Legacy API', kind: 'backend', badge: 'TIER-1', meta: { sourceKey: 'tf:aws_ecs_service.api' } },
      { id: 'manual-note', label: 'Manual Ops Runbook', kind: 'file' },
      { id: 'stale-cache', label: 'Old Redis', kind: 'database', meta: { sourceKey: 'tf:aws_elasticache.old' } },
    ],
    edges: [
      { id: 'e-manual', from: 'svc-api', to: 'manual-note', label: 'documented in' },
    ],
    views: [{
      id: 'infra',
      diagram: 'aws',
      nodeIds: ['svc-api', 'manual-note', 'stale-cache'],
      layout: { 'svc-api': [2, 1], 'manual-note': [0, 0] },
      nodeOverrides: { 'svc-api': { label: 'Pinned API Label' } },
    }],
  };

  const extracted = {
    schemaVersion: 2,
    nodes: [
      { id: 'aws_ecs_service.api', label: 'Payments API v2', type: 'aws.Service', props: { icon: 'Amazon-ECS' }, meta: { sourceKey: 'tf:aws_ecs_service.api' } },
      { id: 'aws_rds_instance.db', label: 'Payments DB', type: 'aws.Service', props: { icon: 'Amazon-RDS' }, meta: { sourceKey: 'tf:aws_rds_instance.db' } },
    ],
    edges: [
      { id: 'api-db', from: 'aws_ecs_service.api', to: 'aws_rds_instance.db', type: 'aws.Connection', meta: { sourceKey: 'tf:edge:api->db' } },
    ],
    views: [{ id: 'infra', diagram: 'aws', nodeIds: ['aws_ecs_service.api', 'aws_rds_instance.db'] }],
  };

  const res = syncModel(existing, extracted);
  assert.equal(res.stats.updated, 1);
  assert.equal(res.stats.added, 1);
  assert.equal(res.stats.removed, 1);
  assert.equal(res.stats.preservedPins, 2);
  assert.ok(res.stableFrom);

  const m = res.model;
  assert.equal(m.schemaVersion, 3);
  assert.equal(m.skin, 'editorial-light');
  assert.equal(m.grid, 4);
  assert.deepEqual(m.rules, existing.rules);
  assert.deepEqual(m.lenses, existing.lenses);
  assert.deepEqual(m.stories, existing.stories);
  // Existing ID kept via sourceKey match + user badge preserved
  const api = m.nodes.find(n => n.id === 'svc-api');
  assert.equal(api.label, 'Payments API v2');
  assert.equal(api.badge, 'TIER-1');
  // Manual node preserved, stale synced node pruned
  assert.ok(m.nodes.some(n => n.id === 'manual-note'));
  assert.ok(!m.nodes.some(n => n.id === 'stale-cache'));
  // Edge remapped to existing ID 'svc-api'
  assert.ok(m.edges.some(e => e.from === 'svc-api' && e.to === 'aws_rds_instance.db'));
  // 100% pins & nodeOverrides preserved
  assert.deepEqual(m.views[0].layout, { 'svc-api': [2, 1], 'manual-note': [0, 0] });
  assert.deepEqual(m.views[0].nodeOverrides, { 'svc-api': { label: 'Pinned API Label' } });

  // stableFrom works cleanly with core layout()
  const g = layout({ ...m, views: [{ id: 'infra', nodeIds: m.views[0].nodeIds, layout: m.views[0].layout }] }, 'infra', { stableFrom: res.stableFrom });
  assert.deepEqual(g.nodes.find(n => n.id === 'svc-api').col, 2);
  assert.deepEqual(g.nodes.find(n => n.id === 'svc-api').row, 1);
});

test('extractTerraform parses HCL and tfstate JSON into aws/gcp/azure and preserves pins via syncModel', () => {
  const hcl = `
    resource "aws_vpc" "main" { cidr_block = "10.0.0.0/16" }
    resource "aws_subnet" "app" { vpc_id = aws_vpc.main.id }
    resource "aws_lambda_function" "ingest" {
      function_name = "event-ingest"
      vpc_config { subnet_ids = [aws_subnet.app.id] }
    }
    resource "aws_s3_bucket" "lake" { bucket = "raw-events" }
    resource "aws_sqs_queue" "dlq" {
      name = "ingest-dlq"
      redrive_policy = aws_lambda_function.ingest.arn
    }
  `;
  const tfModel = extractTerraform(hcl);
  assert.equal(tfModel.views[0].diagram, 'aws');
  assert.ok(tfModel.nodes.some(n => n.type === 'aws.Group' && n.props.groupType === 'vpc'));
  assert.ok(tfModel.nodes.some(n => n.label === 'event-ingest' && n.parent === 'aws_subnet.app'));

  const stateJson = {
    version: 4,
    resources: [
      { type: 'google_compute_network', name: 'vpc', instances: [{ attributes: { name: 'prod-vpc' } }] },
      { type: 'google_sql_database_instance', name: 'pg', instances: [{ attributes: { name: 'prod-pg' }, dependencies: ['google_compute_network.vpc'] }] },
    ],
  };
  const gcpModel = extractTerraform(stateJson);
  assert.equal(gcpModel.views[0].diagram, 'gcp');
  assert.equal(gcpModel.edges.length, 1);
});

test('extractK8sHelm parses K8s manifests, Helm templates, and Kustomize bundles into infra.k8s', () => {
  const helmBundle = {
    files: {
      'Chart.yaml': 'apiVersion: v2\nname: orders-chart\nversion: 1.0.0\n',
      'values.yaml': 'replicaCount: 3\nserviceName: orders-svc\n',
      'templates/deploy.yaml': `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}-api
  namespace: payments
spec:
  replicas: {{ .Values.replicaCount }}
  template:
    metadata:
      labels:
        app: orders
    spec:
      containers:
        - name: api
          envFrom:
            - configMapRef:
                name: orders-cfg
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: orders-cfg
  namespace: payments
---
apiVersion: v1
kind: Service
metadata:
  name: {{ .Values.serviceName }}
  namespace: payments
spec:
  selector:
    app: orders
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: orders-ing
  namespace: payments
spec:
  rules:
    - http:
        paths:
          - path: /orders
            backend:
              service:
                name: {{ .Values.serviceName }}
`,
    },
  };
  const m = extractK8sHelm(helmBundle);
  assert.equal(m.views[0].diagram, 'infra.k8s');
  assert.ok(m.nodes.some(n => n.type === 'k8s.Namespace' && n.label === 'payments'));
  assert.ok(m.nodes.some(n => n.type === 'k8s.Deployment' && n.props.replicas === 3));
  assert.ok(m.edges.some(e => e.label === 'selects'));
  assert.ok(m.edges.some(e => e.label === '/orders'));
  assert.ok(m.edges.some(e => e.label === 'env'));
});

test('extractOpenApi, extractAsyncApi, extractGraphql, and extractProto emit exact R2 diagram types', () => {
  const oa = extractOpenApi({
    openapi: '3.1.0',
    info: { title: 'Checkout API', version: '1.0' },
    paths: {
      '/orders': {
        post: {
          tags: ['Orders'],
          operationId: 'createOrder',
          security: [{ oauth2: ['orders:write'] }],
          requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Order' } } } },
        },
      },
    },
    components: {
      securitySchemes: { oauth2: { type: 'oauth2' } },
      schemas: {
        Order: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, customer: { $ref: '#/components/schemas/Customer' } } },
        Customer: { type: 'object', properties: { email: { type: 'string' } } },
      },
    },
  }, { diagram: 'all' });
  assert.deepEqual(oa.views.map(v => v.diagram), ['c4.component', 'uml.class', 'ea.rbac-matrix']);
  assert.ok(oa.nodes.some(n => n.type === 'c4.SoftwareSystem'));
  const apiCont = oa.nodes.find(n => n.type === 'c4.Container');
  assert.ok(apiCont && oa.nodes.find(n => n.id === apiCont.parent)?.type === 'c4.SoftwareSystem');
  assert.ok(oa.nodes.some(n => n.type === 'ea.Resource'));
  const rbacGeo = layout(oa, 'api-rbac');
  assert.ok(rbacGeo.rbac && rbacGeo.rbac.cells.length > 0);
  const oaProbs = validate(oa);
  assert.deepEqual(oaProbs, []);

  const aa = extractAsyncApi({
    asyncapi: '3.0.0',
    info: { title: 'Billing Worker' },
    channels: { invoiceIssued: { address: 'billing.invoice.issued' } },
    operations: { emitInvoice: { action: 'send', channel: { $ref: '#/channels/invoiceIssued' } } },
  });
  assert.equal(aa.views[0].diagram, 'data.event-modeling');
  assert.ok(aa.edges.length >= 2);

  const gql = extractGraphql(`
    interface Node { id: ID! }
    type Order implements Node {
      id: ID!
      items: [OrderItem!]!
      place(dryRun: Boolean): OrderResult!
    }
    type OrderItem { sku: String! }
    type OrderResult { ok: Boolean! }
  `);
  assert.equal(gql.views[0].diagram, 'uml.class');
  assert.ok(gql.edges.some(e => e.type === 'uml.InterfaceRealization'));
  assert.ok(gql.edges.some(e => e.type === 'uml.Association' && e.to === 'OrderItem'));

  const pr = extractProto(`
    syntax = "proto3";
    package acme.orders.v1;
    enum Status { UNKNOWN = 0; PAID = 1; }
    message Order { string id = 1; Status status = 2; }
    service OrderService { rpc GetOrder(Order) returns (Order); }
  `);
  assert.equal(pr.views[0].diagram, 'uml.class');
  assert.ok(pr.nodes.some(n => n.type === 'uml.Interface' && n.label === 'OrderService'));
  assert.ok(pr.nodes.some(n => n.type === 'uml.Enumeration' && n.label === 'Status'));
});

test('extractSql + exportSqlDdl support DDL, information_schema dumps, and all 6 SQL dialects', () => {
  const ddl = `
    CREATE TABLE customers (
      id BIGINT PRIMARY KEY,
      email VARCHAR(255) NOT NULL UNIQUE
    );
    CREATE TABLE orders (
      id BIGINT PRIMARY KEY,
      customer_id BIGINT NOT NULL REFERENCES customers(id),
      total NUMERIC(10, 2)
    );
  `;
  const m = extractSql(ddl);
  assert.equal(m.views[0].diagram, 'data.db-schema');
  assert.equal(m.nodes.length, 2);
  assert.equal(m.edges.length, 1);

  const dump = extractSql({
    columns: [
      { TABLE_NAME: 'users', COLUMN_NAME: 'id', DATA_TYPE: 'bigint', IS_NULLABLE: 'NO', COLUMN_KEY: 'PRI' },
      { TABLE_NAME: 'sessions', COLUMN_NAME: 'user_id', DATA_TYPE: 'bigint', IS_NULLABLE: 'NO', referenced_table_name: 'users', referenced_column_name: 'id' },
    ],
  }, { diagram: 'er' });
  assert.equal(dump.views[0].diagram, 'er');
  assert.equal(dump.edges.length, 1);

  for (const dialect of ['postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake', 'bigquery']) {
    assert.ok(INTROSPECTION_QUERIES[dialect].includes('SELECT'));
    const out = exportSqlDdl(m, dialect);
    assert.ok(out.includes('CREATE TABLE'), dialect);
    assert.ok(out.includes('REFERENCES'), dialect);
  }
  assert.match(exportSqlDdl(m, 'mysql'), /`customers`/);
  assert.match(exportSqlDdl(m, 'sqlserver'), /\[customers\]/);
  assert.match(exportSqlDdl(m, 'oracle'), /VARCHAR2\(255\)/);
  assert.match(exportSqlDdl(m, 'bigquery'), /INT64/);
});

test('drift() and normalizeObserved() ingest Datadog, New Relic, Tempo/Prometheus, AWS X-Ray/Config, GCP CAI, and Azure Resource Graph offline', () => {
  const baseModel = {
    schemaVersion: 3,
    nodes: [
      { id: 'api', label: 'api' },
      { id: 'orders', label: 'orders' },
      { id: 'db', label: 'db' },
      { id: 'vm-1', label: 'vm-1' },
      { id: 'vpc-main', label: 'vpc-main' },
    ],
    edges: [{ id: 'e1', from: 'api', to: 'orders' }],
    views: [{ id: 'v1', nodeIds: ['api', 'orders', 'db', 'vm-1', 'vpc-main'] }],
  };

  // Preserves schemaVersion 3 diff()
  const d = diff(baseModel, { ...baseModel, nodes: [...baseModel.nodes, { id: 'cache', label: 'cache' }] });
  assert.ok(d.summary.some(s => s.includes('adds cache')));

  // 1. Datadog APM
  const dd = drift(baseModel, { services: { api: { calls: ['orders', 'db'] } } });
  assert.equal(dd.counts.carried, 1);
  assert.equal(dd.counts.undrawn, 1);

  // 2. New Relic NerdGraph
  const nr = normalizeObserved({
    data: { actor: { account: { nrql: { results: [{ from: 'api', to: 'orders', count: 42 }] } } } },
  });
  assert.deepEqual(nr, [{ from: 'api', to: 'orders', count: 42 }]);

  // 3. Grafana Tempo / Prometheus traces_service_graph_request_total
  const prom = normalizeObserved({
    status: 'success',
    data: {
      resultType: 'vector',
      result: [{ metric: { __name__: 'traces_service_graph_request_total', client: 'api', server: 'db' }, value: [1700000000, '900'] }],
    },
  });
  assert.deepEqual(prom, [{ from: 'api', to: 'db', count: 900 }]);

  // 4. AWS X-Ray & AWS Config
  const xray = normalizeObserved({
    Services: [
      { ReferenceId: 0, Name: 'api', Edges: [{ ReferenceId: 1, SummaryStatistics: { TotalCount: 77 } }] },
      { ReferenceId: 1, Name: 'orders', Edges: [] },
    ],
  });
  assert.deepEqual(xray, [{ from: 'api', to: 'orders', count: 77 }]);

  const awsCfg = normalizeObserved({
    configurationItems: [{ resourceId: 'i-1', resourceName: 'vm-1', resourceType: 'AWS::EC2::Instance', relationships: [{ resourceName: 'vpc-main' }] }],
  });
  assert.deepEqual(awsCfg, [{ from: 'vm-1', to: 'vpc-main' }]);

  // 5. GCP Cloud Asset Inventory
  const cai = normalizeObserved({
    assets: [{ name: '//compute.googleapis.com/projects/p1/zones/us-central1-a/instances/vm-1', assetType: 'compute.googleapis.com/Instance', resource: { data: { networkInterfaces: [{ network: 'projects/p1/global/networks/vpc-main' }] } } }],
  });
  assert.deepEqual(cai, [{ from: 'vm-1', to: 'vpc-main' }]);

  // 6. Azure Resource Graph
  const az = normalizeObserved({
    data: [{ id: '/subscriptions/s1/resourceGroups/rg/providers/Microsoft.Compute/virtualMachines/vm-1', name: 'vm-1', type: 'Microsoft.Compute/virtualMachines', properties: { virtualNetwork: '/subscriptions/s1/resourceGroups/rg/providers/Microsoft.Network/virtualNetworks/vpc-main' } }],
  });
  assert.deepEqual(az, [{ from: 'vm-1', to: 'vpc-main' }]);

  // 7. Single-ended / null-endpoint legacy entries still report valid endpoint in unmatched (audit 22)
  const mOne = { nodes: [{ id: 'api', label: 'API' }], edges: [], views: [{ id: 'v', nodeIds: ['api'] }] };
  for (const o of [{ from: 'ghost', to: null }, { from: 'ghost', to: {} }, { parent: 'ghost', child: true, callCount: 3 }, { from: 'ghost' }]) {
    assert.deepEqual(drift(mOne, [o]).counts, { carried: 0, undrawn: 0, idle: 0, unknown: 0, unmatched: ['ghost'] }, JSON.stringify(o));
  }
});

test('exportSqlDdl does not emit data.Index members as table columns on data.db-schema models', () => {
  const dbModel = JSON.parse(readFileSync(new URL('./fixtures/sync-data-db-schema.json', import.meta.url), 'utf8'));
  const ddl = exportSqlDdl(dbModel, 'postgres');
  assert.ok(ddl.includes('CREATE TABLE "customers"'));
  const customersBlock = ddl.split('CREATE TABLE "customers"')[1].split(');')[0];
  assert.equal(
    customersBlock.includes('idx_customers_email'),
    false,
    `data.Index member "idx_customers_email" must not be emitted as a column inside CREATE TABLE:\n${ddl}`
  );
  assert.ok(/CREATE UNIQUE INDEX "idx_customers_email" ON "customers".*"email"/i.test(ddl), `expected CREATE INDEX for idx_customers_email:\n${ddl}`);

  // Support data.ForeignKey edges when column.props.references is omitted
  const fkEdgeOnly = {
    schemaVersion: 2,
    nodes: [
      { id: 'users', type: 'data.Table', label: 'users', members: [{ id: 'users.id', type: 'data.Column', label: 'id', props: { dataType: 'bigint', primaryKey: true } }] },
      { id: 'invoices', type: 'data.Table', label: 'invoices', members: [{ id: 'invoices.uid', type: 'data.Column', label: 'user_id', props: { dataType: 'bigint' } }] },
    ],
    edges: [{ id: 'fk-inv-user', type: 'data.ForeignKey', from: 'users', to: 'invoices', props: { fromColumn: 'id', toColumn: 'user_id', onDelete: 'CASCADE' } }],
  };
  const fkDdl = exportSqlDdl(fkEdgeOnly, 'postgres');
  assert.ok(fkDdl.includes('FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE'));
  assert.deepEqual(validate(dbModel).filter(p => p.level === 'error'), []);
});
