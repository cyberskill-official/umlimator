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

let defaultVue = globalThis.Vue || null;
let defaultRender = null;

try {
  defaultVue = await import('vue');
} catch {}

try {
  const u = await import('@cyberskill/umlimator');
  defaultRender = u.render || null;
} catch {}

export const isSSR = () => typeof document === 'undefined';

export function configureUmlimatorVue({ vue, render } = {}) {
  if (vue !== undefined) defaultVue = vue;
  if (render !== undefined) defaultRender = render;
}

const unref = (V, v) => (typeof v === 'function' ? v() : V.unref ? V.unref(v) : v && typeof v === 'object' && 'value' in v ? v.value : v);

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

function buildRenderOptions(opts, emit, stateRef) {
  const out = {};
  for (const k of RENDER_KEYS) {
    if (opts[k] !== undefined) out[k] = opts[k];
  }
  const on = { ...(opts.on || {}) };
  for (const [prop, ev] of EVENT_MAP) {
    const userOn = on[ev];
    on[ev] = (payload) => {
      if (ev === 'state' && payload && payload.state && stateRef) {
        stateRef.value = payload.state;
      }
      if (typeof opts[prop] === 'function') opts[prop](payload);
      if (typeof emit === 'function') emit(ev, payload);
      if (typeof userOn === 'function') userOn(payload);
    };
  }
  out.on = on;
  return out;
}

export function createVueBindings({ vue, render } = {}) {
  function useUmlimator(options = {}, emit) {
    const V = options.vue || vue || defaultVue;
    if (!V || typeof V.ref !== 'function') {
      throw new Error('@cyberskill/umlimator-vue: Vue 3 runtime not found. Pass `vue` or install peerDependency `vue`.');
    }

    const containerRef = V.ref(null);
    const handle = V.ref(null);
    const state = V.ref(null);
    const ready = V.ref(false);
    const error = V.ref(null);

    const mountOrUpdate = () => {
      if (isSSR()) return;
      const el = containerRef.value;
      const model = unref(V, options.model);
      const renderFn = options.render || render || defaultRender;
      if (!el || !model || typeof renderFn !== 'function') return;

      if (handle.value && !handle.value.destroyed) {
        try {
          handle.value.update(model);
          const v = unref(V, options.view);
          if (v !== undefined && v !== handle.value.view) handle.value.setView?.(v);
          const fl = unref(V, options.flow);
          if (fl !== undefined) handle.value.flow = !!fl;
          const sp = unref(V, options.speed);
          if (sp !== undefined) handle.value.speed = sp;
          state.value = handle.value.state ?? null;
          error.value = null;
        } catch (err) {
          error.value = err;
          options.onError?.(err);
          emit?.('error', err);
        }
        return;
      }

      try {
        const resolved = {};
        for (const k of RENDER_KEYS) {
          if (options[k] !== undefined) resolved[k] = unref(V, options[k]);
        }
        resolved.on = options.on;
        for (const [prop] of EVENT_MAP) {
          if (options[prop] !== undefined) resolved[prop] = options[prop];
        }
        const h = renderFn(el, model, buildRenderOptions(resolved, emit, state));
        handle.value = h;
        ready.value = true;
        state.value = h.state ?? null;
        error.value = null;
        options.onReady?.(h);
        emit?.('ready', h);
      } catch (err) {
        ready.value = false;
        error.value = err;
        options.onError?.(err);
        emit?.('error', err);
      }
    };

    const destroy = () => {
      if (handle.value) {
        handle.value.destroy?.();
        handle.value = null;
        ready.value = false;
      }
    };

    if (typeof V.onMounted === 'function') {
      V.onMounted(mountOrUpdate);
    }
    if (typeof V.watch === 'function') {
      V.watch(
        () => [unref(V, options.model), unref(V, options.view), unref(V, options.flow), unref(V, options.speed)],
        () => mountOrUpdate(),
        { flush: 'post' },
      );
    }
    if (typeof V.onBeforeUnmount === 'function') {
      V.onBeforeUnmount(destroy);
    }

    return {
      containerRef,
      handle,
      state,
      ready,
      error,
      update: (m) => handle.value?.update(m),
      destroy,
      setView: (viewId) => handle.value?.setView(viewId) ?? Promise.resolve(false),
      select: (ref) => handle.value?.select(ref),
      zoomTo: (target) => invokeZoomTo(handle.value, target),
      fit: () => handle.value?.fit(),
      toSVG: (opts) => handle.value?.toSVG(opts) ?? '',
      toPNG: (opts) => handle.value?.toPNG(opts) ?? Promise.resolve(null),
      highlight: (refs, opts) => handle.value?.highlight(refs, opts),
      overlay: (name, layer) => handle.value?.overlay(name, layer),
      lens: (id) => handle.value?.lens(id) ?? false,
      play: (id, opts) => handle.value?.play(id, opts) ?? null,
      tour: (path, opts) => handle.value?.tour(path, opts) ?? Promise.resolve(false),
    };
  }

  const componentDef = {
    name: 'UmlimatorDiagram',
    props: {
      model: { type: Object, required: true },
      view: { type: String, default: undefined },
      select: { type: Object, default: undefined },
      controls: { type: Boolean, default: undefined },
      wheel: { type: String, default: undefined },
      images: { type: String, default: undefined },
      minimap: { type: Boolean, default: undefined },
      flow: { type: Boolean, default: undefined },
      speed: { type: Number, default: undefined },
      measure: { type: [Boolean, Function], default: undefined },
      editable: { type: [Boolean, Object], default: undefined },
      stableLayout: { type: Boolean, default: undefined },
      stableFrom: { type: Object, default: undefined },
      ease: { type: Boolean, default: undefined },
      nav: { type: Boolean, default: undefined },
      legend: { type: Boolean, default: undefined },
      hints: { type: Boolean, default: undefined },
      details: { type: Boolean, default: undefined },
      skin: { type: String, default: undefined },
      grid: { type: Number, default: undefined },
      width: { type: [String, Number], default: '100%' },
      height: { type: [String, Number], default: '100%' },
      render: { type: Function, default: undefined },
      vue: { type: Object, default: undefined },
      onSelect: { type: Function, default: undefined },
      onOpen: { type: Function, default: undefined },
      onViewChange: { type: Function, default: undefined },
      onEdit: { type: Function, default: undefined },
      onState: { type: Function, default: undefined },
      onReady: { type: Function, default: undefined },
      onError: { type: Function, default: undefined },
    },
    emits: ['select', 'open', 'viewchange', 'edit', 'state', 'click', 'change', 'expand', 'story', 'lens', 'ready', 'error'],
    setup(props, ctx = {}) {
      const V = props.vue || vue || defaultVue;
      if (!V || typeof V.h !== 'function') {
        throw new Error('@cyberskill/umlimator-vue: Vue 3 `h` runtime not found.');
      }
      const api = useUmlimator({
        ...props,
        model: () => props.model,
        view: () => props.view,
        flow: () => props.flow,
        speed: () => props.speed,
      }, ctx.emit);

      ctx.expose?.({
        update: api.update,
        destroy: api.destroy,
        setView: api.setView,
        select: api.select,
        zoomTo: api.zoomTo,
        fit: api.fit,
        toSVG: api.toSVG,
        toPNG: api.toPNG,
        highlight: api.highlight,
        overlay: api.overlay,
        lens: api.lens,
        play: api.play,
        tour: api.tour,
        getHandle: () => api.handle.value,
      });

      const normSize = (v) => (typeof v === 'number' ? `${v}px` : v || '100%');
      return () => V.h('div', {
        ref: api.containerRef,
        class: 'umlimator-vue',
        style: { display: 'block', width: normSize(props.width), height: normSize(props.height), minHeight: 0 },
        'data-umlimator-ssr': isSSR() ? 'true' : undefined,
        'data-view': props.view ?? undefined,
        'data-skin': props.skin ?? undefined,
      });
    },
  };

  const UmlimatorDiagram = defaultVue && typeof defaultVue.defineComponent === 'function'
    ? defaultVue.defineComponent(componentDef)
    : componentDef;

  return { UmlimatorDiagram, useUmlimator };
}

const defaultBindings = createVueBindings();
export const UmlimatorDiagram = defaultBindings.UmlimatorDiagram;
export const useUmlimator = defaultBindings.useUmlimator;
