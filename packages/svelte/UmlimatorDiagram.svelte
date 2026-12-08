<script>
  import { createEventDispatcher } from 'svelte';
  import { umlimatorAction, isSSR } from './index.js';

  export let model;
  export let view = undefined;
  export let select = undefined;
  export let controls = undefined;
  export let wheel = undefined;
  export let images = undefined;
  export let minimap = undefined;
  export let flow = undefined;
  export let speed = undefined;
  export let measure = undefined;
  export let editable = undefined;
  export let stableLayout = undefined;
  export let stableFrom = undefined;
  export let ease = undefined;
  export let nav = undefined;
  export let legend = undefined;
  export let hints = undefined;
  export let details = undefined;
  export let skin = undefined;
  export let grid = undefined;
  export let width = '100%';
  export let height = '100%';
  export let render = undefined;
  export let className = '';
  export let onSelect = undefined;
  export let onOpen = undefined;
  export let onViewChange = undefined;
  export let onEdit = undefined;
  export let onState = undefined;
  export let onReady = undefined;
  export let onError = undefined;

  const dispatch = createEventDispatcher();
  let controller = null;

  export const fit = () => controller?.fit();
  export const zoomTo = (target) => controller?.zoomTo(target) ?? false;
  export const update = (nextModel) => controller?.update(nextModel);
  export const setView = (viewId) => controller?.setView(viewId) ?? Promise.resolve(false);
  export const selectRef = (ref) => controller?.select(ref);
  export const toSVG = (opts) => controller?.toSVG(opts) ?? '';
  export const toPNG = (opts) => controller?.toPNG(opts) ?? Promise.resolve(null);
  export const getHandle = () => controller?.handle ?? null;

  const size = (v) => (typeof v === 'number' ? `${v}px` : v || '100%');
</script>

<div
  class="umlimator-svelte {className}"
  style="display:block;width:{size(width)};height:{size(height)};min-height:0;"
  data-umlimator-ssr={isSSR() ? 'true' : undefined}
  data-view={view}
  data-skin={skin}
  use:umlimatorAction={{
    model,
    view,
    select,
    controls,
    wheel,
    images,
    minimap,
    flow,
    speed,
    measure,
    editable,
    stableLayout,
    stableFrom,
    ease,
    nav,
    legend,
    hints,
    details,
    skin,
    grid,
    render,
    onHandle: (c) => { controller = c; },
    onReady: (h) => { onReady?.(h); dispatch('ready', h); },
    onError: (e) => { onError?.(e); dispatch('error', e); },
    onSelect: (e) => { onSelect?.(e); dispatch('select', e); },
    onOpen: (e) => { onOpen?.(e); dispatch('open', e); },
    onViewChange: (e) => { onViewChange?.(e); dispatch('viewchange', e); },
    onEdit: (e) => { onEdit?.(e); dispatch('edit', e); },
    onState: (e) => { onState?.(e); dispatch('state', e); },
  }}
></div>
