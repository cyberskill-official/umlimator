<script setup lang="ts">
interface DomainCard {
  id: string;
  name: string;
  count: number;
  archetypes: string;
  highlights: string;
}

const DOMAINS: DomainCard[] = [
  {
    id: 'software-enterprise-architecture',
    name: 'Software & Enterprise Architecture',
    count: 12,
    archetypes: 'packet-flow / timeline-sweep',
    highlights: 'Layered C4 maps, ArchiMate 3.2, Capability Map, IT State, Arch Delta, AI Agent Graph, RAG Pipeline, NN Arch, FinTech Flows',
  },
  {
    id: 'uml',
    name: 'UML 2.5.1 (Full Suite)',
    count: 15,
    archetypes: 'topology-pulse / sequence-cascade',
    highlights: 'All 7 Structure & 8 Behaviour diagrams: Class, Sequence, State Machine, Activity, Component, Deployment, Information Flow',
  },
  {
    id: 'sysml',
    name: 'Systems Engineering (SysML)',
    count: 14,
    archetypes: 'hierarchy-unfold / loop-circulation',
    highlights: 'SysML v1.7 (req, bdd, ibd, par), 8 SysML v2 KerML views, System Dynamics Stock & Flow, M/M/c Queuing',
  },
  {
    id: 'cloud-infra-network',
    name: 'Cloud, Infra & DevOps SRE',
    count: 18,
    archetypes: 'packet-flow / topology-pulse',
    highlights: 'AWS, GCP, Azure, Oracle OCI, Cloudflare, Alibaba, CNCF, Hybrid, K8s, VPC, Rack, Floorplan, CI/CD, Blast Radius, Raft',
  },
  {
    id: 'security-risk-governance',
    name: 'Security, Risk & Governance',
    count: 11,
    archetypes: 'packet-flow / hierarchy-unfold',
    highlights: 'STRIDE Threat Model, Control Stack, RBAC Matrix, Attack Tree, MITRE ATT&CK, Fault Tree, Event Tree, Bow-Tie, OIDC, GDPR',
  },
  {
    id: 'data-modeling-eventing',
    name: 'Data, Modeling & Eventing',
    count: 13,
    archetypes: 'packet-flow / hierarchy-unfold',
    highlights: "Crow's Foot & Chen ER, SQL DDL Schema, DFD, Medallion, Column Lineage, Query Plan, Data Vault 2.0, OWL, Event Storming",
  },
  {
    id: 'process-operations-delivery',
    name: 'Process, Operations & Delivery',
    count: 15,
    archetypes: 'state-transition / timeline-sweep',
    highlights: 'BPMN 2.0.2, Lean VSM, DMN, Petri Net, CMMN, SIPOC, EPC, IDEF0, Flowchart, Swimlane, Service Blueprint, Gantt, Kanban',
  },
  {
    id: 'quantitative-bi-charts',
    name: 'Quantitative & BI Charts',
    count: 29,
    archetypes: 'data-morph / packet-flow',
    highlights: 'Sankey, Alluvial, Chord, Bullet, Ridgeline, UpSet, Candlestick, Donut, Pareto, Boxplot, Treemap, Heatmap, AI Eval',
  },
  {
    id: 'strategy-product-frameworks',
    name: 'Strategy, Product & UX',
    count: 19,
    archetypes: 'data-morph / hierarchy-unfold',
    highlights: 'Wardley Maps, Quadrant, Journey, Story Map, Causal Loop, Venn, Pyramid, Funnel, BMC, Five Forces, Wireframe, Sitemap',
  },
  {
    id: 'organization-thinking-editorial',
    name: 'Organization & Editorial',
    count: 9,
    archetypes: 'hierarchy-unfold / timeline-sweep',
    highlights: 'Org Chart, N-ary Tree, Nested Scopes, Mindmap, Concept Map, Toulmin Argument Map, Timeline, Fishbone, Whiteboard',
  },
  {
    id: 'code-protocols-hardware',
    name: 'Code, Protocols & Hardware',
    count: 17,
    archetypes: 'state-transition / sequence-cascade',
    highlights: 'Git Graph, DFA Automata, Railroad, Memory, AST, K-Map, Packet, WaveDrom, WireViz, Logic Gates, Schematics, P&ID, PLC',
  },
  {
    id: 'science-bio-3d',
    name: 'Science, Bio & 3D Technical',
    count: 9,
    archetypes: 'topology-pulse / loop-circulation',
    highlights: 'SBGN Pathways, Axonometric Isometric Stack, Exploded Subsystem, Network Graph, Cladogram, Markov Chain, Chem, Genogram',
  },
];
</script>

<template>
  <section class="um-domain-bento" aria-label="12 Unified Diagram Domains">
    <div class="um-section-head">
      <div>
        <h2>187 Registered Diagram Types Across 12 Unified Domains</h2>
        <p class="um-section-lead">
          From C4 maps, UML 2.5.1, and SysML v2 to AI agents, cloud topologies, security trees, 29 BI charts, and exploded 3D views - every type has live examples and formal conformance specs.
        </p>
      </div>
      <a class="um-link-pill" href="/types/">Browse & filter catalog</a>
    </div>

    <div class="um-bento-grid">
      <a v-for="d in DOMAINS" :key="d.id" :href="`/types/#${d.id}`" class="um-bento-card">
        <div class="um-bento-top">
          <h3>{{ d.name }}</h3>
          <span class="um-bento-count">{{ d.count }} pages</span>
        </div>
        <p class="um-bento-highlights">{{ d.highlights }}</p>
        <div class="um-bento-foot">
          <code>{{ d.archetypes }}</code>
          <span aria-hidden="true">-></span>
        </div>
      </a>
    </div>
  </section>
</template>
