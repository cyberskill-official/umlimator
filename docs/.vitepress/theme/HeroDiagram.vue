<script setup lang="ts">
// The home page's first screen: one live map, the model of "A first diagram" with its cards in one column, so it fits a
// phone at full size and its labels read (audit 2026-12-15: no diagram on the first screen, labels of 6-7 px). Drawn by
// the canvas entry (the map renderer and the chunks it imports), the smallest entry that draws; nothing else loads here.
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { useData } from 'vitepress';

const MODEL = {
  title: 'Bookshop',
  nodes: [
    { id: 'web', label: 'Web shop', kind: 'frontend' },
    { id: 'api', label: 'Orders API', kind: 'backend' },
    { id: 'db', label: 'Orders', kind: 'database' },
  ],
  edges: [
    { id: 'e1', from: 'web', to: 'api', label: 'places orders' },
    { id: 'e2', from: 'api', to: 'db', label: 'writes', kind: 'state' },
  ],
  views: [{ id: 'overview', parent: null, title: 'Bookshop', nodeIds: ['web', 'api', 'db'], layout: { web: [0, 0], api: [0, 1], db: [0, 2] } }],
};

const host = ref<HTMLElement | null>(null);
const failed = ref(false);
const { isDark } = useData();
let map: any = null;

// the playground's share format: the model's JSON, deflate-raw, base64url, in #m=
async function openInPlayground(e: MouseEvent) {
  if (typeof CompressionStream === 'undefined' || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  const bytes = new Uint8Array(await new Response(new Blob([JSON.stringify(MODEL, null, 2)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  location.href = `/examples/playground.html#m=${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

onMounted(async () => {
  try {
    const { render } = await import('../../../lib/umlimator-canvas.min.js');
    if (!host.value) return;
    map = render(host.value, structuredClone(MODEL), { controls: false, minimap: false, hints: false, legend: false, wheel: 'ctrl', skin: isDark.value ? 'editorial-dark' : 'editorial-light' });
  } catch { failed.value = true; }
});
watch(isDark, dark => { try { if (map) map.skin = dark ? 'editorial-dark' : 'editorial-light'; } catch {} });
onBeforeUnmount(() => { try { map?.destroy(); } catch {} });
</script>

<template>
  <figure class="um-hero-diagram">
    <div ref="host" class="um-hero-diagram-map" />
    <p v-if="failed" class="um-hero-diagram-note">The live diagram did not load.</p>
    <figcaption>
      This model, live: <a href="/start/first-diagram.html">A first diagram</a> writes it;
      <a href="/examples/playground.html" target="_self" @click="openInPlayground">edit it in the playground</a>.
    </figcaption>
  </figure>
</template>
