<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';

const props = withDefaults(defineProps<{ compact?: boolean }>(), {
  compact: false,
});

interface ArchetypeInfo {
  id: string;
  label: string;
  summary: string;
  examples: { name: string; href: string }[];
  kind: string;
}

interface ControlInfo {
  id: string;
  category: 'Domain-specific' | 'Simulation';
  summary: string;
  exampleName: string;
  href: string;
}

const ARCHETYPES: ArchetypeInfo[] = [
  {
    id: 'packet-flow',
    label: 'Packet Flow',
    summary: 'Directional packets and gradient dashes stream along architectural conduits and value streams.',
    examples: [
      { name: 'AI Agent Graph', href: '/types/ai-agent-graph.html' },
      { name: 'Sankey Flow', href: '/types/chart-sankey.html' },
      { name: 'Cloudflare Edge', href: '/types/cloud-cloudflare.html' },
    ],
    kind: 'packet-flow',
  },
  {
    id: 'sequence-cascade',
    label: 'Sequence Cascade',
    summary: 'Staggered temporal reveal across ordered calls, protocol headers, and neural network layers.',
    examples: [
      { name: 'UML Sequence', href: '/types/uml-sequence.html' },
      { name: 'OIDC Auth Flow', href: '/types/sec-auth-flow.html' },
      { name: 'Transformer NN', href: '/types/ai-nn-arch.html' },
    ],
    kind: 'sequence-cascade',
  },
  {
    id: 'state-transition',
    label: 'State Transition',
    summary: 'Discrete token pulses hop between state machines, DFA automata, BPMN tasks, and PLC rungs.',
    examples: [
      { name: 'UML State Machine', href: '/types/uml-state-machine.html' },
      { name: 'DFA Automata', href: '/types/cs-automata.html' },
      { name: 'Petri Net', href: '/types/proc-petri-net.html' },
    ],
    kind: 'state-transition',
  },
  {
    id: 'timeline-sweep',
    label: 'Timeline Sweep',
    summary: 'Synchronized playhead sweeps horizontally across tasks, waveforms, commit lanes, and VSM ladders.',
    examples: [
      { name: 'Gantt Schedule', href: '/types/ops-gantt.html' },
      { name: 'WaveDrom Timing', href: '/types/tech-wavedrom.html' },
      { name: 'Lean VSM', href: '/types/lean-vsm.html' },
    ],
    kind: 'timeline-sweep',
  },
  {
    id: 'loop-circulation',
    label: 'Loop Circulation',
    summary: 'Closed feedback circulation highlighting reinforcing flywheels, balancing stock-flows, and bio cycles.',
    examples: [
      { name: 'Causal Loop', href: '/types/strat-causal-loop.html' },
      { name: 'Stock & Flow', href: '/types/sys-stock-flow.html' },
      { name: 'SBGN Pathway', href: '/types/sci-sbgn.html' },
    ],
    kind: 'loop-circulation',
  },
  {
    id: 'data-morph',
    label: 'Data Morph',
    summary: 'Elastic scaling and evolutionary drift across KPI gauges, Wardley chains, and BI charts.',
    examples: [
      { name: 'Wardley Map', href: '/types/strat-wardley.html' },
      { name: 'Bullet Gauge', href: '/types/chart-bullet.html' },
      { name: 'AI Eval Chart', href: '/types/ai-eval-chart.html' },
    ],
    kind: 'data-morph',
  },
  {
    id: 'hierarchy-unfold',
    label: 'Hierarchy Unfold',
    summary: 'Top-down or radial unfolding across trees, org structures, SysML v2 definitions, and attack trees.',
    examples: [
      { name: 'Org Chart', href: '/types/org-chart.html' },
      { name: 'SysML v1.7 BDD', href: '/types/sysml-block-definition.html' },
      { name: 'Attack Tree', href: '/types/sec-attack-tree.html' },
    ],
    kind: 'hierarchy-unfold',
  },
  {
    id: 'topology-pulse',
    label: 'Topology Pulse',
    summary: 'Concentric epicenter rings, neighborhood highlighting, and isometric subsystem expansion.',
    examples: [
      { name: 'Blast Radius', href: '/types/devops-blast-radius.html' },
      { name: 'Exploded View', href: '/types/sci-exploded.html' },
      { name: 'UML Class', href: '/types/uml-class.html' },
    ],
    kind: 'topology-pulse',
  },
];

const CONTROLS: ControlInfo[] = [
  { id: 'arch-delta', category: 'Domain-specific', summary: 'Scrub Current <-> Target architecture state changes.', exampleName: 'Architecture Delta', href: '/types/ea-arch-delta.html' },
  { id: 'wardley-evolve', category: 'Domain-specific', summary: 'Scrub evolutionary movement with inertia damping.', exampleName: 'Wardley Map', href: '/types/strat-wardley.html' },
  { id: 'explode', category: 'Domain-specific', summary: 'Scrub assembled vs. exploded subsystem offset axis.', exampleName: 'Exploded Subsystem', href: '/types/sci-exploded.html' },
  { id: 'playhead', category: 'Domain-specific', summary: 'Interactive time scrubber synced across spans and signals.', exampleName: 'Gantt Chart', href: '/types/ops-gantt.html' },
  { id: 'critical-path', category: 'Domain-specific', summary: 'Highlight zero-slack critical chain across schedule DAG.', exampleName: 'Schedule Network', href: '/types/ops-schedule-network.html' },
  { id: 'simulate', category: 'Domain-specific', summary: 'Step and fire live state machine transitions.', exampleName: 'State Machine', href: '/types/uml-state-machine.html' },
  { id: 'replay', category: 'Domain-specific', summary: 'Scrub commits and branches chronologically.', exampleName: 'Git Commit Graph', href: '/types/tech-git-graph.html' },
  { id: 'attack-sim', category: 'Domain-specific', summary: 'Highlight adversarial attack vectors across trust boundaries.', exampleName: 'Threat Model', href: '/types/sec-threat-model.html' },
  { id: 'continuity', category: 'Domain-specific', summary: 'Pulse active signal paths through cable harness pins.', exampleName: 'WireViz Harness', href: '/types/tech-wireviz.html' },
  { id: 'crosshair', category: 'Domain-specific', summary: 'Track row + column focus crosshair on dense matrices.', exampleName: 'RBAC Matrix', href: '/types/ea-rbac-matrix.html' },
  { id: 'trace', category: 'Simulation', summary: 'Animate active path traversal across agents, queries, and flows.', exampleName: 'AI Agent Graph', href: '/types/ai-agent-graph.html' },
  { id: 'fault', category: 'Simulation', summary: 'Inject failure propagation along downstream dependencies.', exampleName: 'Blast Radius', href: '/types/devops-blast-radius.html' },
  { id: 'compare', category: 'Simulation', summary: 'Compare baseline vs. target metrics and benchmarks.', exampleName: 'AI Eval Chart', href: '/types/ai-eval-chart.html' },
];

const userPaused = ref(false);
const reducedMotion = ref(false);
const paused = computed(() => userPaused.value || reducedMotion.value);

onMounted(() => {
  reducedMotion.value = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
});

function togglePreviews() {
  userPaused.value = !userPaused.value;
}
</script>

<template>
  <section class="um-motion-showcase" :class="{ 'um-previews-paused': paused }" aria-label="Semantic motion archetypes and controls">
    <div class="um-section-head">
      <div>
        <h2 v-if="compact">8 Semantic Motion Archetypes · 13 Interactive Controls</h2>
        <p v-if="compact" class="um-section-lead">
          Umlimator assigns motion from domain semantics (<code>src/core/registry.js</code>) rather than generic UI effects, and automatically mounts interactive <code>.um-motion-ctl</code> controls per diagram type.
        </p>
        <p v-else class="um-section-lead">
          Interactive SVG archetype previews and control catalogue — pause live previews anytime or jump straight to a working diagram page.
        </p>
      </div>
      <div class="um-section-actions">
        <button
          type="button"
          class="um-stage-btn"
          :aria-label="paused ? 'Play archetype motion previews' : 'Pause archetype motion previews'"
          @click="togglePreviews"
        >
          {{ paused ? 'Play previews' : 'Pause previews' }}
        </button>
        <a v-if="compact" class="um-link-pill" href="/maps/motion-and-animation.html">Full Motion Guide</a>
      </div>
    </div>

    <div class="um-arch-grid">
      <article v-for="arch in ARCHETYPES" :key="arch.id" class="um-arch-card">
        <div class="um-arch-preview" aria-hidden="true">
          <svg viewBox="0 0 180 64" class="um-arch-svg">
            <template v-if="arch.kind === 'packet-flow'">
              <rect x="12" y="22" width="38" height="20" rx="5" class="um-svg-node" />
              <rect x="130" y="22" width="38" height="20" rx="5" class="um-svg-node" />
              <path d="M50 32 H130" class="um-svg-edge" />
              <circle r="3.5" cx="50" cy="32" class="um-anim-pkt" />
            </template>
            <template v-else-if="arch.kind === 'sequence-cascade'">
              <line x1="36" y1="10" x2="36" y2="54" class="um-svg-edge" />
              <line x1="90" y1="10" x2="90" y2="54" class="um-svg-edge" />
              <line x1="144" y1="10" x2="144" y2="54" class="um-svg-edge" />
              <line x1="36" y1="22" x2="90" y2="22" class="um-anim-seq-1" />
              <line x1="90" y1="36" x2="144" y2="36" class="um-anim-seq-2" />
              <line x1="144" y1="48" x2="36" y2="48" class="um-anim-seq-3" />
            </template>
            <template v-else-if="arch.kind === 'state-transition'">
              <circle cx="38" cy="32" r="14" class="um-svg-node um-anim-state-a" />
              <circle cx="142" cy="32" r="14" class="um-svg-node um-anim-state-b" />
              <path d="M52 26 Q90 12 128 26" class="um-svg-edge" />
              <path d="M128 38 Q90 52 52 38" class="um-svg-edge" />
            </template>
            <template v-else-if="arch.kind === 'timeline-sweep'">
              <rect x="20" y="18" width="58" height="10" rx="3" class="um-svg-fill-node" />
              <rect x="74" y="34" width="76" height="10" rx="3" class="um-svg-fill-node" />
              <line x1="20" y1="8" x2="20" y2="56" class="um-anim-playhead" />
            </template>
            <template v-else-if="arch.kind === 'loop-circulation'">
              <circle cx="90" cy="32" r="21" class="um-svg-edge um-anim-loop" />
              <rect x="44" y="24" width="24" height="16" rx="4" class="um-svg-node" />
              <rect x="112" y="24" width="24" height="16" rx="4" class="um-svg-node" />
            </template>
            <template v-else-if="arch.kind === 'data-morph'">
              <rect x="28" y="22" width="22" height="30" rx="3" class="um-svg-fill-node um-anim-bar-1" />
              <rect x="64" y="14" width="22" height="38" rx="3" class="um-svg-fill-node um-anim-bar-2" />
              <rect x="100" y="28" width="22" height="24" rx="3" class="um-svg-fill-node um-anim-bar-1" />
              <rect x="136" y="10" width="22" height="42" rx="3" class="um-svg-fill-node um-anim-bar-2" />
            </template>
            <template v-else-if="arch.kind === 'hierarchy-unfold'">
              <rect x="74" y="8" width="32" height="14" rx="4" class="um-svg-node" />
              <path d="M90 22 V32 M44 32 H136 M44 32 V40 M136 32 V40" class="um-svg-edge" />
              <rect x="28" y="40" width="32" height="14" rx="4" class="um-svg-node um-anim-unfold" />
              <rect x="120" y="40" width="32" height="14" rx="4" class="um-svg-node um-anim-unfold" />
            </template>
            <template v-else>
              <circle cx="90" cy="32" r="12" class="um-svg-fill-node" />
              <circle cx="90" cy="32" r="18" class="um-svg-edge um-anim-ring-1" />
              <circle cx="90" cy="32" r="26" class="um-svg-edge um-anim-ring-2" />
            </template>
          </svg>
        </div>

        <div class="um-arch-body">
          <div class="um-arch-title-row">
            <h3><code>{{ arch.id }}</code></h3>
            <span class="um-arch-label">{{ arch.label }}</span>
          </div>
          <p>{{ arch.summary }}</p>
          <div class="um-arch-links">
            <a v-for="ex in arch.examples" :key="ex.href" :href="ex.href">{{ ex.name }}</a>
          </div>
        </div>
      </article>
    </div>

    <div v-if="!compact" class="um-controls-block">
      <h3>13 Interactive Runtime Controls</h3>
      <div class="um-controls-grid">
        <a v-for="ctl in CONTROLS" :key="ctl.id" :href="ctl.href" class="um-ctl-card">
          <div class="um-ctl-card-head">
            <code>{{ ctl.id }}</code>
            <span class="um-ctl-cat">{{ ctl.category }}</span>
          </div>
          <p>{{ ctl.summary }}</p>
          <span class="um-ctl-ex">Live example: {{ ctl.exampleName }} -></span>
        </a>
      </div>
    </div>

    <div v-else class="um-controls-strip">
      <strong>13 interactive controls:</strong>
      <div class="um-ctl-chips">
        <a v-for="ctl in CONTROLS" :key="ctl.id" :href="ctl.href" class="um-ctl-chip">
          <code>{{ ctl.id }}</code>
        </a>
      </div>
    </div>
  </section>
</template>
