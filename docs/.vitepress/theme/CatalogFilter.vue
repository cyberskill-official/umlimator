<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';

const DOMAINS = [
  { id: 'software-enterprise-architecture', name: 'Software & Enterprise Architecture' },
  { id: 'uml', name: 'UML (Unified Modeling Language)' },
  { id: 'sysml', name: 'Systems Engineering (SysML)' },
  { id: 'cloud-infra-network', name: 'Cloud, Infrastructure & Network' },
  { id: 'security-risk-governance', name: 'Security, Risk & Governance' },
  { id: 'data-modeling-eventing', name: 'Data, Modeling & Eventing' },
  { id: 'process-operations-delivery', name: 'Process, Operations & Delivery' },
  { id: 'quantitative-bi-charts', name: 'Quantitative & BI Charts' },
  { id: 'strategy-product-frameworks', name: 'Strategy, Product & Frameworks' },
  { id: 'organization-thinking-editorial', name: 'Organization, Thinking & Editorial' },
  { id: 'code-protocols-hardware', name: 'Code, Protocols & Hardware' },
  { id: 'science-bio-3d', name: 'Science, Bio & 3D Technical' },
];

const ARCHETYPES = [
  'packet-flow',
  'sequence-cascade',
  'state-transition',
  'timeline-sweep',
  'loop-circulation',
  'data-morph',
  'hierarchy-unfold',
  'topology-pulse',
];

const CONTROLS = [
  'arch-delta',
  'attack-sim',
  'compare',
  'continuity',
  'critical-path',
  'crosshair',
  'explode',
  'fault',
  'playhead',
  'replay',
  'simulate',
  'trace',
  'wardley-evolve',
];

const query = ref('');
const domain = ref('');
const archetype = ref('');
const control = ref('');
const searchInput = ref<HTMLInputElement | null>(null);
const statusLine = ref<HTMLElement | null>(null);
const totalCards = ref(181);
const visibleCards = ref(181);
const statusText = ref('Showing all 181 diagram pages (187 registered diagram types).');

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

const hasFilters = computed(() => Boolean(query.value.trim() || domain.value || archetype.value || control.value));

function syncUrl() {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams();
  if (query.value.trim()) params.set('q', query.value.trim());
  if (domain.value) params.set('domain', domain.value);
  if (archetype.value) params.set('archetype', archetype.value);
  if (control.value) params.set('control', control.value);
  const qs = params.toString();
  const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
}

function applyFilters(announce = true) {
  if (typeof document === 'undefined') return;
  const cards = [...document.querySelectorAll('.ex-card[id^="type-"]')] as HTMLElement[];
  totalCards.value = cards.length || 181;
  const q = query.value.trim().toLowerCase();
  const d = domain.value;
  const a = archetype.value;
  const c = control.value;

  let shown = 0;
  for (const card of cards) {
    const cd = card.dataset.domain || '';
    const ca = card.dataset.archetype || '';
    const cc = (card.dataset.controls || '').split(',').filter(Boolean);
    const idText = card.id.slice(5);
    const bodyText = (card.textContent || '').toLowerCase();

    let match = true;
    if (d && cd !== d) match = false;
    if (match && a && ca !== a) match = false;
    if (match && c === '__any__') match = cc.length > 0;
    else if (match && c && !cc.includes(c)) match = false;
    if (match && q && !idText.includes(q) && !cd.includes(q) && !ca.includes(q) && !bodyText.includes(q)) match = false;

    card.hidden = !match;
    card.style.display = match ? '' : 'none';
    if (match) shown++;
  }

  // Toggle subgroups (.ex-grid and preceding <h3>) and domain sections (<h2> to next <h2>)
  const grids = [...document.querySelectorAll('.vp-doc .ex-grid')] as HTMLElement[];
  for (const grid of grids) {
    const anyCard = [...grid.querySelectorAll('.ex-card')].some(el => (el as HTMLElement).style.display !== 'none');
    grid.style.display = anyCard ? '' : 'none';
    const prev = grid.previousElementSibling as HTMLElement | null;
    if (prev && prev.tagName === 'H3') prev.style.display = anyCard ? '' : 'none';
  }

  const h2s = [...document.querySelectorAll('.vp-doc h2[id]')] as HTMLElement[];
  for (const h2 of h2s) {
    let cur = h2.nextElementSibling as HTMLElement | null;
    const nodes: HTMLElement[] = [];
    let hasVisibleGrid = false;
    while (cur && cur.tagName !== 'H2') {
      nodes.push(cur);
      if (cur.classList.contains('ex-grid') && cur.style.display !== 'none') hasVisibleGrid = true;
      cur = cur.nextElementSibling as HTMLElement | null;
    }
    // a section that holds no cards at all (the page's closing notes) is no domain: the filter leaves it as it is
    if (!nodes.some(el => el.classList.contains('ex-grid'))) continue;
    h2.style.display = hasVisibleGrid ? '' : 'none';
    for (const el of nodes) {
      if (el.tagName === 'P') el.style.display = hasVisibleGrid ? '' : 'none';
    }
  }

  // the index of every type belongs to the whole catalogue: with a filter on it would stand between the panel and
  // the matches (or the line that says there are none), so it steps aside until the filter is cleared
  const filtered = Boolean(q || d || a || c);
  for (const nav of document.querySelectorAll('.vp-doc nav.ex-jump')) (nav as HTMLElement).style.display = filtered ? 'none' : '';

  visibleCards.value = shown;
  if (announce) {
    statusText.value = hasFilters.value
      ? `Showing ${shown} of ${totalCards.value} diagram pages matching current filters.`
      : `Showing all ${totalCards.value} diagram pages (187 registered diagram types).`;
  }
}

function scheduleFilter() {
  applyFilters(false);
  syncUrl();
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    statusText.value = hasFilters.value
      ? `Showing ${visibleCards.value} of ${totalCards.value} diagram pages matching current filters.`
      : `Showing all ${totalCards.value} diagram pages (187 registered diagram types).`;
  }, 180);
}

function resetFilters() {
  query.value = '';
  domain.value = '';
  archetype.value = '';
  control.value = '';
  applyFilters(true);
  syncUrl();
  // Reset disables itself and "Clear all filters" leaves the page once nothing is filtered, and a button that goes
  // takes the focus with it: put it on the search box, where a keyboard user starts the next search. On a touch
  // screen a focused field opens the keyboard over the cards the reset has just brought back, so there focus goes
  // to the status line under the filter instead
  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  nextTick(() => (touch ? statusLine.value : searchInput.value)?.focus());
}

onMounted(() => {
  const params = new URLSearchParams(window.location.search);
  query.value = params.get('q') || '';
  domain.value = params.get('domain') || '';
  archetype.value = params.get('archetype') || '';
  control.value = params.get('control') || '';
  applyFilters(true);
});

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer);
});
</script>

<template>
  <section class="um-catalog-filter" aria-label="Filter diagram types">
    <div class="um-filter-row">
      <div class="um-filter-field um-filter-search">
        <label for="um-cat-q">Search types</label>
        <input
          id="um-cat-q"
          ref="searchInput"
          v-model="query"
          type="search"
          placeholder="Search 187 types (sankey, automata)..."
          @input="scheduleFilter"
        />
      </div>

      <div class="um-filter-field">
        <label for="um-cat-domain">Domain</label>
        <select id="um-cat-domain" v-model="domain" @change="scheduleFilter">
          <option value="">All 12 domains</option>
          <option v-for="d in DOMAINS" :key="d.id" :value="d.id">{{ d.name }}</option>
        </select>
      </div>

      <div class="um-filter-field">
        <label for="um-cat-arch">Motion archetype</label>
        <select id="um-cat-arch" v-model="archetype" @change="scheduleFilter">
          <option value="">All 8 archetypes</option>
          <option v-for="a in ARCHETYPES" :key="a" :value="a">{{ a }}</option>
        </select>
      </div>

      <div class="um-filter-field">
        <label for="um-cat-ctl">Runtime control</label>
        <select id="um-cat-ctl" v-model="control" @change="scheduleFilter">
          <option value="">All types</option>
          <option value="__any__">Any interactive control</option>
          <option v-for="c in CONTROLS" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>

      <div class="um-filter-actions">
        <button type="button" class="um-stage-btn" :disabled="!hasFilters" @click="resetFilters">
          Reset
        </button>
      </div>
    </div>

    <p ref="statusLine" class="um-filter-status" role="status" aria-live="polite" tabindex="-1">{{ statusText }}</p>
    <p v-if="visibleCards === 0" class="um-filter-empty">
      No diagram types matched your query.
      <button type="button" class="um-link-reset" @click="resetFilters">Clear all filters</button>
    </p>
  </section>
</template>
