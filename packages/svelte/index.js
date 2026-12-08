const EVENT_MAP = [
  ['onSelect', 'select'],
  ['onOpen', 'open'],
  ['onViewChange', 'viewchange'],
  ['onEdit', 'edit'],
  ['onState', 'state'],
  ['onClick', 'click'],
  ['onChange', 'change'],
  ['onExpand', 'expand'],
  ['onStory', 'story'],
  ['onLens', 'lens'],
];

const RENDER_KEYS = [
  'view', 'select', 'controls', 'wheel', 'images', 'minimap', 'flow', 'speed',
  'measure', 'editable', 'stableLayout', 'stableFrom', 'ease', 'nav',
  'legend', 'hints', 'details', 'skin', 'grid',
];

const STRUCTURAL_KEYS = [
  'controls', 'wheel', 'images', 'minimap', 'editable', 'stableLayout',
  'nav', 'legend', 'hints', 'details', 'skin', 'grid',
];

let defaultRender = null;

try {
  const u = await import('@cyberskill/umlimator');
  defaultRender = u.render || null;
} catch {}

export const isSSR = () => typeof document === 'undefined';

export function configureUmlimatorSvelte({ render } = {}) {
  if (render !== undefined) defaultRender = render;
}

function invokeZoomTo(handle, target) {
  if (!handle || handle.destroyed) return false;
  if (typeof handle.zoomTo === 'function') return handle.zoomTo(target);
  if (typeof target === 'string') {
    const res = handle.select ? handle.select({ type: 'node', id: target, view: handle.view }) : false;
    if (res !== false) return true;
    return handle.setView ? handle.setView(target) : false;
  }
  if (target && typeof target === 'object') {
    if (target.view && !target.type && !target.id) {
      return handle.setView ? handle.setView(target.view) : false;
    }
    const res = handle.select ? handle.select(target) : false;
    return res !== false;
  }
  return false;
}

function structuralSig(p = {}) {
  const o = {};
  for (const k of STRUCTURAL_KEYS) o[k] = p[k];
  return JSON.stringify(o);
}

function buildRenderOptions(params, cbRef) {
  const out = {};
  for (const k of RENDER_KEYS) {
    if (params[k] !== undefined) out[k] = params[k];
  }
  const on = { ...(params.on || {}) };
  for (const [prop, ev] of EVENT_MAP) {
    const userOn = on[ev];
    on[ev] = (payload) => {
      if (typeof cbRef.current[prop] === 'function') cbRef.current[prop](payload);
      if (typeof userOn === 'function') userOn(payload);
    };
  }
  out.on = on;
  return out;
}

export function umlimatorAction(node, initialParams = {}) {
  let currentParams = initialParams || {};
  const cbRef = { current: currentParams };
  let handle = null;
  let lastSig = structuralSig(currentParams);
  let lastRenderFn = currentParams.render || defaultRender;

  const controller = {
    get handle() { return handle; },
    get state() { return handle?.state ?? null; },
    update: (model) => handle?.update(model),
    destroy: () => {
      if (handle) {
        handle.destroy?.();
        handle = null;
      }
    },
    setView: (viewId) => handle?.setView(viewId) ?? Promise.resolve(false),
    select: (ref) => handle?.select(ref),
    zoomTo: (target) => invokeZoomTo(handle, target),
    fit: () => handle?.fit(),
    toSVG: (opts) => handle?.toSVG(opts) ?? '',
    toPNG: (opts) => handle?.toPNG(opts) ?? Promise.resolve(null),
    highlight: (refs, opts) => handle?.highlight(refs, opts),
    overlay: (name, layer) => handle?.overlay(name, layer),
    lens: (id) => handle?.lens(id) ?? false,
    play: (id, opts) => handle?.play(id, opts) ?? null,
    tour: (path, opts) => handle?.tour(path, opts) ?? Promise.resolve(false),
  };

  function mount(params) {
    if (isSSR() || !node || !params?.model) return;
    const renderFn = params.render || defaultRender;
    if (typeof renderFn !== 'function') return;
    try {
      handle = renderFn(node, params.model, buildRenderOptions(params, cbRef));
      lastSig = structuralSig(params);
      lastRenderFn = renderFn;
      if (node && typeof node === 'object') node.__umlimator = controller;
      params.onHandle?.(controller);
      params.onReady?.(handle);
    } catch (err) {
      params.onError?.(err);
    }
  }

  mount(currentParams);

  return {
    update(nextParams = {}) {
      currentParams = nextParams || {};
      cbRef.current = currentParams;
      if (isSSR()) return;

      const nextSig = structuralSig(currentParams);
      const nextRenderFn = currentParams.render || defaultRender;

      if (!handle || handle.destroyed || nextSig !== lastSig || nextRenderFn !== lastRenderFn) {
        controller.destroy();
        mount(currentParams);
        return;
      }

      try {
        if (currentParams.model) handle.update(currentParams.model);
        if (currentParams.view !== undefined && currentParams.view !== handle.view) {
          handle.setView?.(currentParams.view);
        }
        if (currentParams.flow !== undefined) handle.flow = !!currentParams.flow;
        if (currentParams.speed !== undefined) handle.speed = currentParams.speed;
      } catch (err) {
        currentParams.onError?.(err);
      }
    },
    destroy() {
      controller.destroy();
      if (node && typeof node === 'object' && node.__umlimator === controller) {
        delete node.__umlimator;
      }
    },
  };
}

export function renderSSRPlaceholder(params = {}) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attrs = ['class="umlimator-svelte"', 'data-umlimator-ssr="true"'];
  if (params.view) attrs.push(`data-view="${esc(params.view)}"`);
  if (params.skin) attrs.push(`data-skin="${esc(params.skin)}"`);
  return `<div ${attrs.join(' ')}></div>`;
}
