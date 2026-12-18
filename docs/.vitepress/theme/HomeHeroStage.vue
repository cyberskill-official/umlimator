<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { useData } from 'vitepress';
import aiAgentGraph from '../../../examples/types/ai-agent-graph.json';
import devopsBlastRadius from '../../../examples/types/devops-blast-radius.json';
import sciExploded from '../../../examples/types/sci-exploded.json';
import chartSankey from '../../../examples/types/chart-sankey.json';
import csAutomata from '../../../examples/types/cs-automata.json';

interface ShowcaseTab {
  id: string;
  pack: 'ai' | 'devops' | 'sci' | 'charts' | 'cs';
  label: string;
  domain: string;
  archetype: string;
  controls: string[];
  model: Record<string, unknown>;
}

const TABS: ShowcaseTab[] = [
  {
    id: 'ai-agent-graph',
    pack: 'ai',
    label: 'AI Agent Graph',
    domain: 'Software & EA',
    archetype: 'packet-flow',
    controls: ['trace'],
    model: aiAgentGraph as Record<string, unknown>,
  },
  {
    id: 'devops-blast-radius',
    pack: 'devops',
    label: 'Blast Radius',
    domain: 'Cloud & DevOps',
    archetype: 'topology-pulse',
    controls: ['trace', 'fault'],
    model: devopsBlastRadius as Record<string, unknown>,
  },
  {
    id: 'sci-exploded',
    pack: 'sci',
    label: 'Exploded 3D',
    domain: 'Science & 3D',
    archetype: 'topology-pulse',
    controls: ['explode'],
    model: sciExploded as Record<string, unknown>,
  },
  {
    id: 'chart-sankey',
    pack: 'charts',
    label: 'Sankey Flow',
    domain: 'Quantitative BI',
    archetype: 'packet-flow',
    controls: [],
    model: chartSankey as Record<string, unknown>,
  },
  {
    id: 'cs-automata',
    pack: 'cs',
    label: 'DFA Automata',
    domain: 'Code & CS',
    archetype: 'state-transition',
    controls: ['trace'],
    model: csAutomata as Record<string, unknown>,
  },
];

const SKINS = [
  { id: 'editorial-light', label: 'Editorial Light' },
  { id: 'editorial-dark', label: 'Editorial Dark' },
  { id: 'executive-slide', label: 'Executive Slide' },
  { id: 'sketchy-handdrawn', label: 'Sketchy Handdrawn' },
  { id: 'terminal-cli', label: 'Terminal CLI' },
  { id: 'blueprint-cad', label: 'Blueprint CAD' },
];

const SPEEDS = [0.5, 1, 1.5, 2];

const PACK_LOADERS: Record<ShowcaseTab['pack'], () => Promise<unknown>> = {
  ai: () => import('../../../lib/packs/ai.js'),
  devops: () => import('../../../lib/packs/devops.js'),
  sci: () => import('../../../lib/packs/sci.js'),
  charts: () => import('../../../lib/packs/charts.js'),
  cs: () => import('../../../lib/packs/cs.js'),
};

const { isDark } = useData();

const stageHostRef = ref<HTMLElement | null>(null);
const wrapperRef = ref<HTMLElement | null>(null);
const tabButtonRefs = ref<(HTMLButtonElement | null)[]>([]);

const activeIndex = ref(0);
const userPickedSkin = ref(false);
const selectedSkin = ref('editorial-light');
const speed = ref(1);
const userPaused = ref(false);
const autoPaused = ref(false);
const reducedMotion = ref(false);
const loading = ref(true);
const renderError = ref('');

let renderFn: ((el: HTMLElement, model: Record<string, unknown>, opts?: Record<string, unknown>) => any) | null = null;
let mapHandle: any = null;
let observer: IntersectionObserver | null = null;
let near: IntersectionObserver | null = null;
let mounted = false;
let renderSeq = 0;

const activeTab = computed(() => TABS[activeIndex.value] || TABS[0]);
const effectivePaused = computed(() => userPaused.value || autoPaused.value || reducedMotion.value);
const typePageHref = computed(() => `/types/${activeTab.value.id}.html`);
// the playground opens the tab's own model: its example, which the site build copies to /examples/types/
const playgroundHref = computed(() => `/examples/playground.html#ex=/examples/types/${activeTab.value.id}.json`);

function syncPausedOnHandle() {
  if (!mapHandle || !stageHostRef.value) return;
  const paused = effectivePaused.value;
  try {
    mapHandle.flow = !paused;
  } catch {}
  const um = stageHostRef.value.querySelector('.umlimator') as HTMLElement | null;
  const sr = um?.shadowRoot;
  if (sr) {
    const st = sr.querySelector('.stage');
    if (st) st.classList.toggle('paused', paused);
    const svg = sr.querySelector('svg.map-svg') as SVGSVGElement | null;
    if (svg) {
      try {
        if (paused && typeof svg.pauseAnimations === 'function') svg.pauseAnimations();
        else if (!paused && typeof svg.unpauseAnimations === 'function') svg.unpauseAnimations();
      } catch {}
    }
  }
}

function destroyHandle() {
  if (mapHandle) {
    try {
      mapHandle.destroy();
    } catch {}
    mapHandle = null;
  }
  if (stageHostRef.value) stageHostRef.value.innerHTML = '';
}

async function mountCurrentTab() {
  if (!mounted || !stageHostRef.value) return;
  const seq = ++renderSeq;
  const tab = activeTab.value;
  loading.value = true;
  renderError.value = '';
  try {
    if (!renderFn) {
      const mod = await import('../../../lib/umlimator-canvas.min.js');
      renderFn = mod.render;
    }
    await PACK_LOADERS[tab.pack]();
    if (!mounted || seq !== renderSeq || !stageHostRef.value) return;
    destroyHandle();
    const clonedModel = JSON.parse(JSON.stringify(tab.model));
    mapHandle = renderFn!(stageHostRef.value, clonedModel, {
      skin: selectedSkin.value,
      minimap: false,
      controls: true,
      hints: false,
      legend: false,
      wheel: 'ctrl',
    });
    if (mapHandle) {
      mapHandle.speed = speed.value;
      syncPausedOnHandle();
    }
  } catch (err) {
    if (seq === renderSeq) {
      renderError.value = err instanceof Error ? err.message : 'Unable to initialize live diagram renderer.';
    }
  } finally {
    if (seq === renderSeq) loading.value = false;
  }
}

function selectTab(index: number, focus = false) {
  if (index < 0 || index >= TABS.length) return;
  activeIndex.value = index;
  if (focus) {
    nextTick(() => {
      tabButtonRefs.value[index]?.focus();
    });
  }
}

function onTabKeydown(e: KeyboardEvent, idx: number) {
  let next = -1;
  if (e.key === 'ArrowRight') next = (idx + 1) % TABS.length;
  else if (e.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = TABS.length - 1;
  if (next >= 0) {
    e.preventDefault();
    selectTab(next, true);
  }
}

function onSkinChange(e: Event) {
  const val = (e.target as HTMLSelectElement).value;
  userPickedSkin.value = true;
  selectedSkin.value = val;
  if (mapHandle) {
    try {
      mapHandle.skin = val;
    } catch {
      mountCurrentTab();
    }
  }
}

function onSpeedChange(e: Event) {
  const val = Number((e.target as HTMLSelectElement).value);
  speed.value = val;
  if (mapHandle) {
    try {
      mapHandle.speed = val;
    } catch {}
  }
}

function toggleMotionPause() {
  userPaused.value = !userPaused.value;
  syncPausedOnHandle();
}

watch(activeIndex, () => {
  if (renderFn || renderSeq) mountCurrentTab();
});

watch(isDark, dark => {
  if (!userPickedSkin.value) {
    const nextSkin = dark ? 'editorial-dark' : 'editorial-light';
    selectedSkin.value = nextSkin;
    if (mapHandle) {
      try {
        mapHandle.skin = nextSkin;
      } catch {}
    }
  }
});

onMounted(() => {
  mounted = true;
  reducedMotion.value = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  selectedSkin.value = isDark.value ? 'editorial-dark' : 'editorial-light';
  if (reducedMotion.value) userPaused.value = true;
  // drawn (and its module and pack fetched) only once it nears the screen: the home page's first screen has its own
  // diagram, and this one waits below it (audit 2026-12-15)
  let started = false;
  const start = () => { if (!started) { started = true; mountCurrentTab(); } };
  if (typeof IntersectionObserver !== 'undefined' && wrapperRef.value) {
    observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          autoPaused.value = !entry.isIntersecting;
          syncPausedOnHandle();
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(wrapperRef.value);
    near = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { near?.disconnect(); near = null; start(); } }, { rootMargin: '50% 0px' });
    near.observe(wrapperRef.value);
  } else start();
});

onBeforeUnmount(() => {
  mounted = false;
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  near?.disconnect();
  near = null;
  destroyHandle();
});
</script>

<template>
  <section ref="wrapperRef" class="um-hero-stage" aria-label="Live interactive diagram showcase">
    <div class="um-stage-header">
      <div class="um-tablist" role="tablist" aria-label="Choose a live diagram type">
        <button
          v-for="(tab, idx) in TABS"
          :key="tab.id"
          :id="`um-tab-${tab.id}`"
          :ref="(el) => { tabButtonRefs[idx] = el as HTMLButtonElement | null; }"
          type="button"
          role="tab"
          class="um-tab"
          :class="{ 'is-active': activeIndex === idx }"
          :aria-selected="activeIndex === idx ? 'true' : 'false'"
          :aria-controls="`um-panel-${tab.id}`"
          :tabindex="activeIndex === idx ? 0 : -1"
          @click="selectTab(idx)"
          @keydown="onTabKeydown($event, idx)"
        >
          <span class="um-tab-title">{{ tab.label }}</span>
          <span class="um-tab-domain">{{ tab.domain }}</span>
        </button>
      </div>

      <div class="um-stage-toolbar">
        <div class="um-ctl-field">
          <label for="um-hero-skin">Skin</label>
          <select id="um-hero-skin" :value="selectedSkin" @change="onSkinChange">
            <option v-for="s in SKINS" :key="s.id" :value="s.id">{{ s.label }}</option>
          </select>
        </div>

        <div class="um-ctl-field">
          <label for="um-hero-speed">Speed</label>
          <select id="um-hero-speed" :value="speed" @change="onSpeedChange">
            <option v-for="sp in SPEEDS" :key="sp" :value="sp">{{ sp }}x</option>
          </select>
        </div>

        <button
          type="button"
          class="um-stage-btn"
          @click="toggleMotionPause"
        >
          {{ effectivePaused ? 'Play motion' : 'Pause motion' }}
        </button>
      </div>
    </div>

    <div
      :id="`um-panel-${activeTab.id}`"
      role="tabpanel"
      :aria-labelledby="`um-tab-${activeTab.id}`"
      class="um-stage-body"
      :class="{ 'um-stage-paused': effectivePaused }"
    >
      <a class="um-skip" href="#um-after-stage">Skip the live diagram</a>
      <div ref="stageHostRef" class="um-stage-canvas" />
      <div v-if="loading && !renderError" class="um-stage-overlay" aria-live="polite">
        Loading live diagram...
      </div>
      <div v-else-if="renderError" class="um-stage-overlay is-error" role="alert">
        {{ renderError }}
      </div>
    </div>

    <div id="um-after-stage" class="um-stage-footer" tabindex="-1">
      <div class="um-stage-meta">
        <span class="um-pill um-pill-arch">Archetype: <code>{{ activeTab.archetype }}</code></span>
        <span v-if="activeTab.controls.length" class="um-pill um-pill-ctl">
          Controls: <code>{{ activeTab.controls.join(', ') }}</code>
        </span>
        <span v-else class="um-pill">Deterministic layout + flow particles</span>
      </div>
      <div class="um-stage-links">
        <a :href="typePageHref">Open type spec</a>
        <a :href="playgroundHref" target="_self">Open in Playground</a>
      </div>
    </div>
  </section>
</template>
