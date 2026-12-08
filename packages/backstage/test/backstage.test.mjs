import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  UMLIMATOR_MODEL_ANNOTATION,
  UMLIMATOR_VIEW_ANNOTATION,
  UMLIMATOR_VIEWS_ANNOTATION,
  isUmlimatorAvailable,
  parseEntityUmlimatorSpec,
  UmlimatorCatalogProcessor,
  EntityUmlimatorCard,
  createEntityUmlimatorCard,
} from '../src/index.js';

test('parseEntityUmlimatorSpec reads umlimator.dev/model inline JSON and catalog-info file refs', () => {
  const inlineEntity = {
    kind: 'System',
    metadata: {
      name: 'payments',
      annotations: {
        [UMLIMATOR_MODEL_ANNOTATION]: JSON.stringify({
          root: 'overview',
          nodes: [{ id: 'urn:service:ledger' }],
          views: [{ id: 'overview', title: 'Overview', diagram: 'c4.context', nodeIds: ['urn:service:ledger'] }],
        }),
        [UMLIMATOR_VIEW_ANNOTATION]: 'overview',
      },
    },
  };
  assert.equal(isUmlimatorAvailable(inlineEntity), true);
  const parsed = parseEntityUmlimatorSpec(inlineEntity);
  assert.equal(parsed.available, true);
  assert.equal(parsed.source, 'annotation');
  assert.equal(parsed.view, 'overview');
  assert.equal(parsed.inlineModel.views[0].diagram, 'c4.context');

  const refEntity = {
    kind: 'Component',
    metadata: {
      name: 'api-gw',
      annotations: {
        [UMLIMATOR_MODEL_ANNOTATION]: './arch/model.umlimator.json',
      },
    },
  };
  const parsedRef = parseEntityUmlimatorSpec(refEntity);
  assert.equal(parsedRef.available, true);
  assert.equal(parsedRef.modelRef, './arch/model.umlimator.json');
  assert.equal(parsedRef.inlineModel, null);
});

test('UmlimatorCatalogProcessor pre-processes models and emits dependsOn relations', async () => {
  const loadedModel = {
    root: 'sys',
    nodes: [
      { id: 'gateway', label: 'Gateway' },
      { id: 'urn:service:auth-core', label: 'Auth Core' },
    ],
    views: [{ id: 'sys', title: 'System View', diagram: 'c4.container', nodeIds: ['gateway', 'urn:service:auth-core'] }],
  };

  const processor = new UmlimatorCatalogProcessor({
    loadModel: async (ref) => (ref === './arch.json' ? loadedModel : null),
  });

  const entity = {
    kind: 'Component',
    metadata: {
      name: 'edge-gateway',
      namespace: 'default',
      annotations: {
        [UMLIMATOR_MODEL_ANNOTATION]: './arch.json',
      },
    },
  };

  assert.equal(processor.getProcessorName(), 'UmlimatorCatalogProcessor');
  assert.equal(await processor.validateEntityKind(entity), true);

  await processor.preProcessEntity(entity, { target: './catalog-info.yaml' });
  const views = JSON.parse(entity.metadata.annotations[UMLIMATOR_VIEWS_ANNOTATION]);
  assert.equal(views[0].id, 'sys');
  assert.equal(views[0].diagram, 'c4.container');

  const emitted = [];
  await processor.postProcessEntity(entity, null, (item) => emitted.push(item));
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].type, 'relation');
  assert.equal(emitted[0].relation.type, 'dependsOn');
  assert.deepEqual(emitted[0].relation.target, { kind: 'component', namespace: 'default', name: 'auth-core' });
});

test('EntityUmlimatorCard is SSR-safe and works with or without React', () => {
  const entity = {
    kind: 'System',
    metadata: {
      name: 'billing',
      annotations: {
        [UMLIMATOR_MODEL_ANNOTATION]: JSON.stringify({ nodes: [{ id: 'a' }], views: [{ id: 'v1', nodeIds: ['a'] }] }),
      },
    },
  };

  const descriptor = EntityUmlimatorCard({ entity });
  assert.equal(descriptor.type, 'umlimator-backstage-card');
  assert.equal(descriptor.available, true);
  assert.equal(descriptor.view, 'v1');

  const mockReact = {
    createElement: (type, props, children) => ({ type, props, children }),
    useRef: (v) => ({ current: v }),
    useEffect: () => {},
  };
  const Card = createEntityUmlimatorCard({ react: mockReact });
  const el = Card({ entity, skin: 'editorial-dark' });
  assert.equal(el.type, 'section');
  assert.equal(el.props['data-umlimator-ssr'], 'true');
  assert.equal(el.props['data-skin'], 'editorial-dark');
});
