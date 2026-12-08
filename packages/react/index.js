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

let defaultReact = globalThis.React || null;
let defaultRender = null;

try {
  const mod = await import('react');
  defaultReact = mod.default || mod;
} catch {}

try {
  const u = await import('@cyberskill/umlimator');
  defaultRender = u.render || null;
} catch {}

export const isSSR = () => typeof document === 'undefined';

export function configureUmlimatorReact({ react, render } = {}) {
  if (react !== undefined) defaultReact = react;
  if (render !== undefined) defaultRender = render;
}

function buildRenderOptions(opts, cbRef) {
  const out = {};
  for (const k of RENDER_KEYS) {
    if (opts[k] !== undefined) out[k] = opts[k];
  }
  const on = { ...(opts.on || {}) };
  for (const [prop, ev] of EVENT_MAP) {
    const userOn = on[ev];
    on[ev] = (payload) => {
      if (ev === 'state' && payload && payload.state && cbRef.setState) {
        cbRef.setState(payload.state);
      }
      if (typeof cbRef.current[prop] === 'function') cbRef.current[prop](payload);
      if (typeof userOn === 'function') userOn(payload);
    };
  }
  out.on = on;
  return out;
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

export function createReactBindings({ react, render } = {}) {
  function useUmlimator(options = {}) {
    const R = options.react || react || defaultReact;
    if (!R || typeof R.useRef !== 'function' || typeof R.useEffect !== 'function') {
      throw new Error('@cyberskill/umlimator-react: React 18/19 runtime not found. Pass `react` or install peerDependency `react`.');
    }

    const containerRef = R.useRef(null);
    const handleRef = R.useRef(null);
    const mountedKeyRef = R.useRef(null);
    const cbRef = R.useRef({});
    cbRef.current = options;

    const [ready, setReady] = R.useState(false);
    const [state, setState] = R.useState(null);
    const [error, setError] = R.useState(null);
    cbRef.setState = setState;

    const structuralKey = JSON.stringify({
      controls: options.controls,
      wheel: options.wheel,
      images: options.images,
      minimap: options.minimap,
      editable: options.editable,
      stableLayout: options.stableLayout,
      nav: options.nav,
      legend: options.legend,
      hints: options.hints,
      details: options.details,
      skin: options.skin,
      grid: options.grid,
    });

    R.useEffect(() => {
      if (isSSR()) return undefined;
      const el = containerRef.current;
      const renderFn = options.render || render || defaultRender;
      if (!el || !options.model || typeof renderFn !== 'function') return undefined;

      if (handleRef.current && !handleRef.current.destroyed && mountedKeyRef.current === structuralKey) {
        try {
          handleRef.current.update(options.model);
          if (options.view !== undefined && options.view !== handleRef.current.view) {
            handleRef.current.setView?.(options.view);
          }
          if (options.flow !== undefined) handleRef.current.flow = !!options.flow;
          if (options.speed !== undefined) handleRef.current.speed = options.speed;
          setState(handleRef.current.state ?? null);
          setError(null);
        } catch (err) {
          setError(err);
          cbRef.current.onError?.(err);
        }
        return undefined;
      }

      if (handleRef.current) {
        handleRef.current.destroy?.();
        handleRef.current = null;
      }

      try {
        const h = renderFn(el, options.model, buildRenderOptions(options, cbRef));
        handleRef.current = h;
        mountedKeyRef.current = structuralKey;
        setReady(true);
        setState(h.state ?? null);
        setError(null);
        cbRef.current.onReady?.(h);
      } catch (err) {
        setReady(false);
        setError(err);
        cbRef.current.onError?.(err);
      }

      return undefined;
    }, [options.model, options.view, options.flow, options.speed, options.render, structuralKey]);

    R.useEffect(() => () => {
      if (handleRef.current) {
        handleRef.current.destroy?.();
        handleRef.current = null;
      }
      setReady(false);
    }, []);

    return {
      containerRef,
      get handle() { return handleRef.current; },
      state,
      ready,
      error,
      update: (model) => handleRef.current?.update(model),
      destroy: () => {
        if (handleRef.current) {
          handleRef.current.destroy();
          handleRef.current = null;
          setReady(false);
        }
      },
      setView: (viewId) => handleRef.current?.setView(viewId) ?? Promise.resolve(false),
      select: (ref) => handleRef.current?.select(ref),
      zoomTo: (target) => invokeZoomTo(handleRef.current, target),
      fit: () => handleRef.current?.fit(),
      toSVG: (opts) => handleRef.current?.toSVG(opts) ?? '',
      toPNG: (opts) => handleRef.current?.toPNG(opts) ?? Promise.resolve(null),
      highlight: (refs, opts) => handleRef.current?.highlight(refs, opts),
      overlay: (name, layer) => handleRef.current?.overlay(name, layer),
      lens: (id) => handleRef.current?.lens(id) ?? false,
      play: (id, opts) => handleRef.current?.play(id, opts) ?? null,
      tour: (path, opts) => handleRef.current?.tour(path, opts) ?? Promise.resolve(false),
    };
  }

  function UmlimatorDiagram(props = {}) {
    const R = props.react || react || defaultReact;
    if (!R || typeof R.createElement !== 'function') {
      throw new Error('@cyberskill/umlimator-react: React 18/19 runtime not found.');
    }
    const { containerRef } = useUmlimator(props);
    const {
      className, style, id, testId, 'data-testid': dataTestId,
      width = '100%', height = '100%', skin, view,
    } = props;

    const divProps = {
      ref: containerRef,
      id,
      className: className ? `umlimator-react ${className}` : 'umlimator-react',
      style: { display: 'block', width, height, minHeight: 0, ...(style || {}) },
      'data-umlimator-ssr': isSSR() ? 'true' : undefined,
      'data-view': view ?? undefined,
      'data-skin': skin ?? undefined,
      'data-testid': dataTestId ?? testId ?? undefined,
    };

    return R.createElement('div', divProps, null);
  }

  return { UmlimatorDiagram, useUmlimator };
}

const defaultBindings = createReactBindings();
export const UmlimatorDiagram = defaultBindings.UmlimatorDiagram;
export const useUmlimator = defaultBindings.useUmlimator;
