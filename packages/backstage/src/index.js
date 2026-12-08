export const UMLIMATOR_MODEL_ANNOTATION = 'umlimator.dev/model';
export const UMLIMATOR_VIEW_ANNOTATION = 'umlimator.dev/view';
export const UMLIMATOR_SKIN_ANNOTATION = 'umlimator.dev/skin';
export const UMLIMATOR_VIEWS_ANNOTATION = 'umlimator.dev/views';

let defaultReact = globalThis.React || null;
let defaultRender = null;

try {
  const m = await import('react');
  defaultReact = m.default || m;
} catch {}

try {
  const u = await import('@cyberskill/umlimator');
  defaultRender = u.render || null;
} catch {}

export const isSSR = () => typeof document === 'undefined';

export function isUmlimatorAvailable(entity) {
  if (!entity || typeof entity !== 'object') return false;
  const ann = entity.metadata?.annotations || {};
  return Boolean(ann[UMLIMATOR_MODEL_ANNOTATION] || entity.spec?.umlimator);
}

export function parseEntityUmlimatorSpec(entity) {
  if (!entity || typeof entity !== 'object') {
    return { available: false, modelRef: null, inlineModel: null, view: null, skin: null, source: null };
  }
  const ann = entity.metadata?.annotations || {};
  const rawModel = ann[UMLIMATOR_MODEL_ANNOTATION];
  const specModel = entity.spec?.umlimator;
  const view = ann[UMLIMATOR_VIEW_ANNOTATION] || specModel?.view || null;
  const skin = ann[UMLIMATOR_SKIN_ANNOTATION] || specModel?.skin || null;

  let inlineModel = null;
  let modelRef = null;

  if (typeof rawModel === 'string' && rawModel.trim()) {
    const trimmed = rawModel.trim();
    if (trimmed.startsWith('{')) {
      try {
        inlineModel = JSON.parse(trimmed);
      } catch {
        inlineModel = null;
      }
    } else {
      modelRef = trimmed;
    }
  } else if (specModel && typeof specModel === 'object') {
    if (Array.isArray(specModel.nodes) || Array.isArray(specModel.views)) {
      inlineModel = specModel;
    } else if (specModel.model && typeof specModel.model === 'object') {
      inlineModel = specModel.model;
    } else if (typeof specModel.model === 'string') {
      modelRef = specModel.model;
    }
  }

  return {
    available: Boolean(inlineModel || modelRef),
    modelRef,
    inlineModel,
    view: view || inlineModel?.root || inlineModel?.views?.[0]?.id || null,
    skin,
    source: rawModel ? 'annotation' : specModel ? 'spec' : null,
  };
}

function normalizeTargetRef(rawId) {
  if (typeof rawId !== 'string' || !rawId) return null;
  if (rawId.startsWith('urn:service:')) {
    const name = rawId.slice('urn:service:'.length).replace(/[^a-zA-Z0-9._-]/g, '-');
    return { kind: 'component', namespace: 'default', name };
  }
  const m = /^(component|system|api|resource|domain):([^/]+)\/(.+)$/i.exec(rawId);
  if (m) return { kind: m[1].toLowerCase(), namespace: m[2], name: m[3] };
  return null;
}

export class UmlimatorCatalogProcessor {
  constructor({ loadModel } = {}) {
    this.loadModel = typeof loadModel === 'function' ? loadModel : null;
  }

  getProcessorName() {
    return 'UmlimatorCatalogProcessor';
  }

  async validateEntityKind(entity) {
    const kinds = new Set(['Component', 'System', 'Domain', 'API', 'Resource']);
    return Boolean(entity && kinds.has(entity.kind) && isUmlimatorAvailable(entity));
  }

  async preProcessEntity(entity, location) {
    if (!isUmlimatorAvailable(entity)) return entity;
    const parsed = parseEntityUmlimatorSpec(entity);
    let model = parsed.inlineModel;

    if (!model && parsed.modelRef && this.loadModel) {
      model = await this.loadModel(parsed.modelRef, location, entity);
    }

    if (model && typeof model === 'object') {
      const viewSummaries = (Array.isArray(model.views) ? model.views : []).map((v) => ({
        id: v.id,
        title: v.title || v.id,
        diagram: v.diagram || 'map',
      }));
      entity.metadata = entity.metadata || {};
      entity.metadata.annotations = entity.metadata.annotations || {};
      entity.metadata.annotations[UMLIMATOR_VIEWS_ANNOTATION] = JSON.stringify(viewSummaries);
      if (!entity.metadata.annotations[UMLIMATOR_VIEW_ANNOTATION] && parsed.view) {
        entity.metadata.annotations[UMLIMATOR_VIEW_ANNOTATION] = parsed.view;
      }
      entity._umlimatorResolvedModel = model;
    }

    return entity;
  }

  async postProcessEntity(entity, location, emit) {
    if (!isUmlimatorAvailable(entity)) return entity;
    const parsed = parseEntityUmlimatorSpec(entity);
    const model = entity._umlimatorResolvedModel || parsed.inlineModel;

    if (model && typeof emit === 'function') {
      const sourceName = entity.metadata?.name || 'unknown';
      const sourceNs = entity.metadata?.namespace || 'default';
      const sourceKind = String(entity.kind || 'Component').toLowerCase();
      const sourceRef = { kind: sourceKind, namespace: sourceNs, name: sourceName };

      for (const n of Array.isArray(model.nodes) ? model.nodes : []) {
        const refCandidate = n?.urn || n?.meta?.urn || n?.id;
        const targetRef = normalizeTargetRef(refCandidate);
        if (targetRef && !(targetRef.name === sourceName && targetRef.kind === sourceKind)) {
          emit({
            type: 'relation',
            relation: {
              source: sourceRef,
              type: 'dependsOn',
              target: targetRef,
            },
          });
        }
      }
    }

    if (entity._umlimatorResolvedModel) {
      delete entity._umlimatorResolvedModel;
    }
    return entity;
  }
}

export function createEntityUmlimatorCard({ react, render, useEntity } = {}) {
  return function EntityUmlimatorCard(props = {}) {
    const R = props.react || react || defaultReact;
    const entity = props.entity || (typeof useEntity === 'function' ? useEntity()?.entity : null);
    const spec = parseEntityUmlimatorSpec(entity);
    const model = props.model || spec.inlineModel;
    const view = props.view || spec.view;
    const skin = props.skin || spec.skin || 'editorial-light';
    const title = props.title || entity?.metadata?.title || entity?.metadata?.name || 'Architecture Diagram';

    if (!R || typeof R.createElement !== 'function') {
      return {
        type: 'umlimator-backstage-card',
        title,
        available: spec.available || Boolean(model),
        view,
        skin,
        modelRef: spec.modelRef,
        hasInlineModel: Boolean(model),
      };
    }

    const containerRef = typeof R.useRef === 'function' ? R.useRef(null) : { current: null };
    const handleRef = typeof R.useRef === 'function' ? R.useRef(null) : { current: null };

    if (typeof R.useEffect === 'function') {
      R.useEffect(() => {
        if (isSSR()) return undefined;
        const renderFn = props.render || render || defaultRender;
        const el = containerRef.current;
        if (!el || !model || typeof renderFn !== 'function') return undefined;

        if (handleRef.current && !handleRef.current.destroyed) {
          handleRef.current.update(model);
          return undefined;
        }
        handleRef.current = renderFn(el, model, {
          view: view || undefined,
          skin,
          minimap: props.minimap ?? true,
          controls: props.controls ?? true,
          on: {
            select: props.onSelect,
            open: props.onOpen,
            viewchange: props.onViewChange,
          },
        });
        return () => {
          handleRef.current?.destroy?.();
          handleRef.current = null;
        };
      }, [model, view, skin]);
    }

    return R.createElement(
      'section',
      {
        className: 'umlimator-backstage-card',
        'data-umlimator-ssr': isSSR() ? 'true' : undefined,
        'data-view': view ?? undefined,
        'data-skin': skin,
      },
      [
        R.createElement('header', { key: 'hdr', className: 'umlimator-backstage-header' }, title),
        R.createElement('div', {
          key: 'canvas',
          ref: containerRef,
          className: 'umlimator-backstage-canvas',
          style: { width: '100%', height: props.height || 480 },
        }, null),
      ],
    );
  };
}

export const EntityUmlimatorCard = createEntityUmlimatorCard();

export function createUmlimatorPlugin(options = {}) {
  return {
    id: 'umlimator',
    EntityUmlimatorCard: createEntityUmlimatorCard(options),
    UmlimatorCatalogProcessor,
    isUmlimatorAvailable,
    parseEntityUmlimatorSpec,
  };
}

export const umlimatorPlugin = createUmlimatorPlugin();
