---
title: "Diagram types"
description: "All 88 diagram types across 82 type pages umlimator draws besides its maps, each with a live example."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Diagram types

umlimator draws 88 diagram types (across 82 type pages, plus the backward-compatible [`strat.loop-venn-pyramid` alias](./strat-loop-venn-pyramid.md), C4's six view levels, and the layered map) organized into 12 unified domains across UML, SysML v1.7 & v2, C4, BPMN, ER, flowchart, DFD, mindmap, cloud architecture, and 10 modular packs (`ea`, `sec`, `data`, `charts`, `ops`, `strategy`, `org`, `tech`, `sci`, `sysml2`). Each is a model of schema version 2 or 3 with `"diagram"` set on its views, drawn by `@cyberskill/umlimator/all` or its modular subpath pack ([Typed diagrams](../api/typed-diagrams.md) has what they share). Each type has a page: one example, live, that shows what the type draws, with a checklist of what to find in it and the settings that need a view of their own (a layout direction, a notation); then how to write the type in the model, and what of its notation is drawn and left out, and why. The map is not one of them: every [atlas](../atlas/index.md) opens on one, and the [Bookshop atlas's overview](../atlas/bookshop.md#view-overview) shows everything a map draws.

<nav class="ex-jump" aria-label="Diagram types"><ul>
<li><b>Software &amp; Enterprise Architecture</b> <a href="./c4.html">C4</a> <a href="./ea-archimate.html">ArchiMate 3.2</a> <a href="./ea-capability-map.html">Capability map</a> <a href="./ea-it-state.html">IT current-state</a> <a href="./ea-arch-delta.html">Architecture delta</a></li>
<li><b>UML (Unified Modeling Language)</b> <a href="./uml-class.html">Class</a> <a href="./uml-object.html">Object</a> <a href="./uml-package.html">Package</a> <a href="./uml-composite-structure.html">Composite structure</a> <a href="./uml-component.html">Component</a> <a href="./uml-deployment.html">Deployment</a> <a href="./uml-profile.html">Profile</a> <a href="./uml-use-case.html">Use case</a> <a href="./uml-activity.html">Activity</a> <a href="./uml-state-machine.html">State machine</a> <a href="./uml-sequence.html">Sequence</a> <a href="./uml-communication.html">Communication</a> <a href="./uml-interaction-overview.html">Interaction overview</a> <a href="./uml-timing.html">Timing</a> <a href="./uml-information-flow.html">Information flow</a></li>
<li><b>Systems Engineering (SysML)</b> <a href="./sysml-requirement.html">Requirement</a> <a href="./sysml-block-definition.html">Block definition</a> <a href="./sysml-internal-block.html">Internal block</a> <a href="./sysml-parametric.html">Parametric</a> <a href="./sysml-v2.html">SysML v2</a></li>
<li><b>Cloud, Infrastructure &amp; Network</b> <a href="./aws.html">AWS</a> <a href="./gcp.html">Google Cloud</a> <a href="./azure.html">Azure</a> <a href="./infra-k8s.html">Kubernetes</a> <a href="./infra-network.html">Network &amp; VPC</a> <a href="./infra-rack.html">Rack elevation</a></li>
<li><b>Security, Risk &amp; Governance</b> <a href="./sec-threat-model.html">Threat model</a> <a href="./ea-control-stack.html">Control stack</a> <a href="./ea-rbac-matrix.html">RBAC matrix</a></li>
<li><b>Data, Modeling &amp; Eventing</b> <a href="./er.html">Conceptual &amp; logical ER</a> <a href="./data-db-schema.html">Physical SQL schema</a> <a href="./dfd.html">Data flow</a> <a href="./data-medallion.html">Lakehouse medallion</a> <a href="./data-dp-integration.html">Data product hub</a> <a href="./data-event-modeling.html">Event modeling</a> <a href="./data-event-storming.html">Event storming</a></li>
<li><b>Process, Operations &amp; Delivery</b> <a href="./bpmn.html">BPMN</a> <a href="./flowchart.html">Flowchart</a> <a href="./ops-swimlane.html">Swimlanes</a> <a href="./ops-service-blueprint.html">Service blueprint</a> <a href="./ops-procedure.html">Procedure / SOP</a> <a href="./ops-gantt.html">Gantt</a> <a href="./ops-schedule-network.html">PERT / CPM</a> <a href="./ops-kanban.html">Kanban</a></li>
<li><b>Quantitative &amp; BI Charts</b> <a href="./chart-sankey.html">Sankey</a> <a href="./chart-bar.html">Bar chart</a> <a href="./chart-line.html">Line chart</a> <a href="./chart-scatter.html">Scatter &amp; bubble</a> <a href="./chart-heatmap.html">Heatmap</a> <a href="./chart-treemap.html">Treemap</a> <a href="./chart-waterfall.html">Waterfall</a> <a href="./chart-unit-grid.html">Unit grid</a> <a href="./strat-radar.html">Radar chart</a> <a href="./strat-polar.html">Polar lollipop</a></li>
<li><b>Strategy, Product &amp; Frameworks</b> <a href="./strat-wardley.html">Wardley map</a> <a href="./strat-quadrant.html">Quadrant matrix</a> <a href="./strat-journey.html">User journey</a> <a href="./strat-story-map.html">Story map</a> <a href="./strat-causal-loop.html">Causal loop</a> <a href="./strat-venn.html">Venn diagram</a> <a href="./strat-pyramid.html">Pyramid diagram</a> <a href="./strat-funnel.html">Conversion funnel</a></li>
<li><b>Organization, Thinking &amp; Editorial</b> <a href="./org-chart.html">Org chart</a> <a href="./org-tree.html">Balanced tree</a> <a href="./org-nested.html">Nested scopes</a> <a href="./mindmap.html">Mindmap</a> <a href="./ed-timeline.html">Timeline</a> <a href="./ed-fishbone.html">Fishbone</a> <a href="./ed-freeform.html">Freeform whiteboard</a></li>
<li><b>Code, Protocols &amp; Hardware</b> <a href="./tech-git-graph.html">Git graph</a> <a href="./tech-dependency.html">Dependency graph</a> <a href="./tech-packet.html">Packet bitfield</a> <a href="./tech-wavedrom.html">Digital waveform</a> <a href="./tech-wireviz.html">WireViz harness</a></li>
<li><b>Science, Bio &amp; 3D Technical</b> <a href="./sci-sbgn.html">SBGN pathway</a> <a href="./sci-axonometric.html">Axonometric stack</a> <a href="./sci-exploded.html">Exploded view</a></li>
</ul></nav>

## Software & Enterprise Architecture {#software-enterprise-architecture}

Layered [maps](../atlas/bookshop.md#view-overview) (atlas/docs), C4 architecture views, ArchiMate 3.2, capability heatmaps, IT landscapes and modernization deltas.

<div class="ex-grid">
<article class="ex-card" id="type-c4">
<a class="ex-still" href="./c4.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/c4/containers.png'" alt="A C4 container diagram of a bookshop: the shopper and staff as people on the left, the Bookshop boundary holding Mobile app, Storefront, Stock import, Order worker, Cover images, Shop API, Database and Order queue in their card shapes, a dashed implied line from Shop API to the Email service, and the payment provider, email service and courier in grey on the right" loading="lazy" width="640" height="320"></a>
<h3><a href="./c4.html">C4</a></h3>
<p>C4's landscape, context, container, component, dynamic and deployment views.</p>
<ul class="ex-shows-short"><li>People in C4's person shape, with their description (Shopper, Shop staff)</li><li>The subject's boundary, a dashed box titled <code>Bookshop [Software System]</code>, holding its containers</li><li>Containers with C4's three lines: the name, <code>[Container: technology]</code> and the description</li><li><a href="./c4.html#shows">9 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/c4.html#view=containers" target="_self">Bookshop: containers</a>; also <a href="/umlimator/examples/types/c4.html#view=context" target="_self">Bookshop: system context</a>, <a href="/umlimator/examples/types/c4.html#view=landscape" target="_self">The bookshop's systems: landscape</a>, <a href="/umlimator/examples/types/c4.html#view=components" target="_self">Shop API: components</a>, <a href="/umlimator/examples/types/c4.html#view=placing-an-order" target="_self">Placing an order</a>, <a href="/umlimator/examples/types/c4.html#view=deployment" target="_self">Bookshop: production deployment</a></p>
<div class="ex-links"><a href="./c4.html">Open<span class="visually-hidden"> (C4)</span></a><a href="/umlimator/examples/types/c4.pdf" target="_self">PDF<span class="visually-hidden"> (C4)</span></a><a href="/umlimator/examples/types/c4.json" target="_self">Model<span class="visually-hidden"> (C4)</span></a></div>
</article>
<article class="ex-card" id="type-ea-archimate">
<a class="ex-still" href="./ea-archimate.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ea-archimate/archimate.png'" alt="An ArchiMate 3.2 diagram showing motivation driver and goal, a Commerce Platform grouping holding Shopper, Place Order, Checkout API and Order Record, and a Kubernetes Cluster node realizing the API" loading="lazy" width="640" height="320"></a>
<h3><a href="./ea-archimate.html">ArchiMate 3.2</a></h3>
<p>Strategy, business, application and technology layers in ArchiMate 3.2.</p>
<ul class="ex-shows-short"><li>Motivation driver and goal linked by influence</li><li>A Grouping box holding business, application and data elements</li><li>Serving, access and assignment relationships across layers</li><li><a href="./ea-archimate.html#shows">1 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ea-archimate.html#view=archimate" target="_self">ArchiMate 3.2 view</a></p>
<div class="ex-links"><a href="./ea-archimate.html">Open<span class="visually-hidden"> (ArchiMate 3.2)</span></a><a href="/umlimator/examples/types/ea-archimate.pdf" target="_self">PDF<span class="visually-hidden"> (ArchiMate 3.2)</span></a><a href="/umlimator/examples/types/ea-archimate.json" target="_self">Model<span class="visually-hidden"> (ArchiMate 3.2)</span></a></div>
</article>
<article class="ex-card" id="type-ea-capability-map">
<a class="ex-still" href="./ea-capability-map.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ea-capability-map/capabilities.png'" alt="A capability heatmap with Commerce and Fulfilment groups holding Catalog Search, Checkout and Warehouse Picking with maturity and heat indicators" loading="lazy" width="640" height="320"></a>
<h3><a href="./ea-capability-map.html">Capability map</a></h3>
<p>Business capability heatmaps with maturity, heat and disposition.</p>
<ul class="ex-shows-short"><li>Capability groups owning child capabilities by parent</li><li>Maturity ratings (1..5), heat tiers (medium, high, critical) and status tags</li><li>A cross-domain capability dependency</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ea-capability-map.html#view=capabilities" target="_self">Capability heatmap</a></p>
<div class="ex-links"><a href="./ea-capability-map.html">Open<span class="visually-hidden"> (Capability map)</span></a><a href="/umlimator/examples/types/ea-capability-map.pdf" target="_self">PDF<span class="visually-hidden"> (Capability map)</span></a><a href="/umlimator/examples/types/ea-capability-map.json" target="_self">Model<span class="visually-hidden"> (Capability map)</span></a></div>
</article>
<article class="ex-card" id="type-ea-it-state">
<a class="ex-still" href="./ea-it-state.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ea-it-state/it-state.png'" alt="An IT current-state landscape showing Digital Sales holding Shop API and Orders DB, connected to Card Gateway and an eliminate-tier ERP Batch legacy system" loading="lazy" width="640" height="320"></a>
<h3><a href="./ea-it-state.html">IT current-state</a></h3>
<p>Current-state IT landscape with TIME lifecycle tiers and flows.</p>
<ul class="ex-shows-short"><li>Domain box grouping core sales applications and databases</li><li>TIME lifecycle badges: invest, tolerate and eliminate</li><li>Integration flows and data feeds with protocol labels</li><li><a href="./ea-it-state.html#shows">1 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ea-it-state.html#view=it-state" target="_self">IT current-state landscape</a></p>
<div class="ex-links"><a href="./ea-it-state.html">Open<span class="visually-hidden"> (IT current-state)</span></a><a href="/umlimator/examples/types/ea-it-state.pdf" target="_self">PDF<span class="visually-hidden"> (IT current-state)</span></a><a href="/umlimator/examples/types/ea-it-state.json" target="_self">Model<span class="visually-hidden"> (IT current-state)</span></a></div>
</article>
<article class="ex-card" id="type-ea-arch-delta">
<a class="ex-still" href="./ea-arch-delta.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ea-arch-delta/arch-delta.png'" alt="An architecture delta diagram showing Monolith v1 decommissioned through an Edge Gateway into an introduced Order Service and retained Order Ledger" loading="lazy" width="640" height="320"></a>
<h3><a href="./ea-arch-delta.html">Architecture delta</a></h3>
<p>As-is vs to-be modernization delta with retain, modernize, introduce and decommission states.</p>
<ul class="ex-shows-short"><li>System, service and data nodes tagged by delta state (decommission, modernize, introduce, retain)</li><li>Transition phases (before, transition, after)</li><li>Delta flows showing retired, new and retained edges</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ea-arch-delta.html#view=arch-delta" target="_self">Modernization delta</a></p>
<div class="ex-links"><a href="./ea-arch-delta.html">Open<span class="visually-hidden"> (Architecture delta)</span></a><a href="/umlimator/examples/types/ea-arch-delta.pdf" target="_self">PDF<span class="visually-hidden"> (Architecture delta)</span></a><a href="/umlimator/examples/types/ea-arch-delta.json" target="_self">Model<span class="visually-hidden"> (Architecture delta)</span></a></div>
</article>
</div>

## UML (Unified Modeling Language) {#uml}

All 15 UML 2.5.1 diagrams across Structure (class, object, package, composite structure, component, deployment, profile) and Behaviour (use case, activity, state machine, sequence, communication, interaction overview, timing, information flow).

### Structure

<div class="ex-grid">
<article class="ex-card" id="type-uml-class">
<a class="ex-still" href="./uml-class.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-class/sales.png'" alt="A UML class diagram of a bookshop's sales domain: the sales, payments, card and shared packages as boxes, Customer, Order, OrderLine and OrderStatus, catalog::Book, the abstract Payment with CardPayment and GiftCardPayment, the Payable and CardGateway interfaces, the Money data type, the Isbn primitive and a note, joined by every kind of class line" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-class.html">Class</a></h3>
<p>Classes, their attributes and operations, and how they relate.</p>
<ul class="ex-shows-short"><li>A note (a comment with a folded corner) linked to Order by a dashed line</li><li>Packages drawn as boxes holding their classes, their names in tabs: sales, payments with card nested inside it, shared</li><li>A package-qualified name: catalog::Book, whose package the view does not show</li><li><a href="./uml-class.html#shows">19 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-class.html#view=sales" target="_self">A bookshop's sales domain</a>; also <a href="/umlimator/examples/types/uml-class.html#view=sales-right" target="_self">The same domain, laid out right</a></p>
<div class="ex-links"><a href="./uml-class.html">Open<span class="visually-hidden"> (Class)</span></a><a href="/umlimator/examples/types/uml-class.pdf" target="_self">PDF<span class="visually-hidden"> (Class)</span></a><a href="/umlimator/examples/types/uml-class.json" target="_self">Model<span class="visually-hidden"> (Class)</span></a></div>
</article>
<article class="ex-card" id="type-uml-object">
<a class="ex-still" href="./uml-object.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-object/snapshot.png'" alt="A UML object diagram of one bookshop order just placed: inside the sales package box, ada : Customer with a referral loop and two links to order1042 : Order, the web till's audit link, two anonymous order lines, the card payment and a note; beside them the two catalog books by qualified name and the Customer class" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-object.html">Object</a></h3>
<p>Instances and the links between them at one moment.</p>
<ul class="ex-shows-short"><li>A package drawn as a box holding the instances it owns (sales)</li><li>Instances with a name and a classifier, the head underlined (ada : Customer, order1042 : Order)</li><li>An instance with a stereotype: &lt;&lt;entity&gt;&gt; over order1042</li><li><a href="./uml-object.html#shows">12 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-object.html#view=snapshot" target="_self">Order 1042, just placed</a>; also <a href="/umlimator/examples/types/uml-object.html#view=snapshot-down" target="_self">The same order, laid out down</a></p>
<div class="ex-links"><a href="./uml-object.html">Open<span class="visually-hidden"> (Object)</span></a><a href="/umlimator/examples/types/uml-object.pdf" target="_self">PDF<span class="visually-hidden"> (Object)</span></a><a href="/umlimator/examples/types/uml-object.json" target="_self">Model<span class="visually-hidden"> (Object)</span></a></div>
</article>
<article class="ex-card" id="type-uml-package">
<a class="ex-still" href="./uml-package.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-package/packages.png'" alt="A UML package diagram of a bookshop, laid out down: fulfilment, the closed folder reporting and wholesale with a note above the subsystem sales, which holds Customer, Order, OrderLine and OrderStatus; below it payments with card nested inside, catalog, the profile BookshopConventions and shared with Money and Isbn, joined by dependencies, a merge, imports, an access and a profile application" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-package.html">Package</a></h3>
<p>Packages and the dependencies between them.</p>
<ul class="ex-shows-short"><li>Open packages drawn as boxes holding their elements, each name in a tab at the top left (fulfilment, sales, payments, catalog, shared)</li><li>A qualified name for an element whose own package the view does not show (couriers::Courier inside fulfilment)</li><li>A closed package, a folder with an empty tab and its name in the body (reporting, whose contents are not shown)</li><li><a href="./uml-package.html#shows">10 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-package.html#view=packages" target="_self">Bookshop packages</a>; also <a href="/umlimator/examples/types/uml-package.html#view=packages-right" target="_self">Bookshop packages, laid out right</a></p>
<div class="ex-links"><a href="./uml-package.html">Open<span class="visually-hidden"> (Package)</span></a><a href="/umlimator/examples/types/uml-package.pdf" target="_self">PDF<span class="visually-hidden"> (Package)</span></a><a href="/umlimator/examples/types/uml-package.json" target="_self">Model<span class="visually-hidden"> (Package)</span></a></div>
</article>
<article class="ex-card" id="type-uml-composite-structure">
<a class="ex-still" href="./uml-composite-structure.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-composite-structure/inside.png'" alt="A UML composite structure diagram of a bookshop's OrderService: its api and payments ports on opposite sides of its box, five parts with their multiplicities, the shared listeners part dashed, ports on checkout and pricing, connectors through them, the collaboration use orderEvents with its publisher and subscriber bindings, the open PublishSubscribe collaboration as a dashed ellipse, and a note on the payments port" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-composite-structure.html">Composite structure</a></h3>
<p>The parts inside a class, their ports and connectors.</p>
<ul class="ex-shows-short"><li>The subject, OrderService, as a box with its name in the top left</li><li>Ports on the subject's border, each pinned to a side with <code>present</code> <code>side</code>: api on the left, payments on the right</li><li>Parts as rectangles <code>name : Type [multiplicity]</code>: checkout : CheckoutFlow [1], pricing : PriceCalculator [1], orders : OrderRepository [1]</li><li><a href="./uml-composite-structure.html#shows">11 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-composite-structure.html#view=inside" target="_self">Inside the bookshop's OrderService</a>; also <a href="/umlimator/examples/types/uml-composite-structure.html#view=inside-down" target="_self">The same structure, laid out down</a>, <a href="/umlimator/examples/types/uml-composite-structure.html#view=events" target="_self">PublishSubscribe as the subject</a></p>
<div class="ex-links"><a href="./uml-composite-structure.html">Open<span class="visually-hidden"> (Composite structure)</span></a><a href="/umlimator/examples/types/uml-composite-structure.pdf" target="_self">PDF<span class="visually-hidden"> (Composite structure)</span></a><a href="/umlimator/examples/types/uml-composite-structure.json" target="_self">Model<span class="visually-hidden"> (Composite structure)</span></a></div>
</article>
<article class="ex-card" id="type-uml-component">
<a class="ex-still" href="./uml-component.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-component/components.png'" alt="A UML component diagram of a bookshop: the accounts package box with SessionStore realizing Accounts and sign-in, which provides the SignIn interface box that Shop API uses, Order worker's call and shop-api.jar's manifestation into Shop API, a box holding Basket and Checkout joined by delegations through ports on its border, an assembly to the Payment provider's typed port, and Orders as a ball and socket that Storefront requires" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-component.html">Component</a></h3>
<p>Components and the interfaces they provide and require.</p>
<ul class="ex-shows-short"><li>A package drawn as a box holding a component and a class (accounts)</li><li>Components as rectangles with UML's component icon at the top right</li><li>A class realizing a component: dashed, a hollow triangle at the component (SessionStore to Accounts and sign-in)</li><li><a href="./uml-component.html#shows">17 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-component.html#view=components" target="_self">The bookshop's components</a>; also <a href="/umlimator/examples/types/uml-component.html#view=components-down" target="_self">The same components, laid out down</a></p>
<div class="ex-links"><a href="./uml-component.html">Open<span class="visually-hidden"> (Component)</span></a><a href="/umlimator/examples/types/uml-component.pdf" target="_self">PDF<span class="visually-hidden"> (Component)</span></a><a href="/umlimator/examples/types/uml-component.json" target="_self">Model<span class="visually-hidden"> (Component)</span></a></div>
</article>
<article class="ex-card" id="type-uml-deployment">
<a class="ex-still" href="./uml-deployment.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-deployment/production.png'" alt="A UML deployment diagram of a bookshop in production, laid out down: the shopper's device holding a web browser and storefront.js, routes.conf deployed on a linux server edge proxy, the shop data centre holding the application server, its Java 21 runtime with two jars and a deployment spec, and a database host, the order queue, the Shop API and Order worker components the jars manifest, a note and labelled communication paths" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-deployment.html">Deployment</a></h3>
<p>Nodes, execution environments and the artifacts deployed on them.</p>
<ul class="ex-shows-short"><li>A device drawn as a cube with &lt;&lt;device&gt;&gt; over its name (Shopper's device, Application server)</li><li>An execution environment nested in a device, &lt;&lt;executionEnvironment&gt;&gt; over its name (Web browser, Java 21 runtime)</li><li>Artifacts deployed by nesting, &lt;&lt;artifact&gt;&gt; over the name with the document icon (storefront.js, order-worker.jar, shop-api.jar)</li><li><a href="./uml-deployment.html#shows">10 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-deployment.html#view=production" target="_self">The bookshop in production</a>; also <a href="/umlimator/examples/types/uml-deployment.html#view=production-right" target="_self">The same deployment, laid out right</a></p>
<div class="ex-links"><a href="./uml-deployment.html">Open<span class="visually-hidden"> (Deployment)</span></a><a href="/umlimator/examples/types/uml-deployment.pdf" target="_self">PDF<span class="visually-hidden"> (Deployment)</span></a><a href="/umlimator/examples/types/uml-deployment.json" target="_self">Model<span class="visually-hidden"> (Deployment)</span></a></div>
</article>
<article class="ex-card" id="type-uml-profile">
<a class="ex-still" href="./uml-profile.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-profile/conventions-view.png'" alt="A UML profile diagram of a bookshop's modelling conventions: the profiles BookshopConventions and Audit as boxes holding the Class, Property and Package metaclasses and their stereotypes, the abstract record and the entity and aggregateRoot below it, owned extending Class as required, the ColumnKind enumeration and a note; the sales package applies both, its Order and OrderLine showing their stereotypes and tag compartments" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-profile.html">Profile</a></h3>
<p>Stereotypes that extend UML for a domain.</p>
<ul class="ex-shows-short"><li>A package drawn as a box holding classes (sales), a closed package inside it with a stereotype over its name (&lt;&lt;module&gt;&gt; payments)</li><li>A class with two stereotypes over its name, one from another profile qualified by it (&lt;&lt;aggregateRoot&gt;&gt;, &lt;&lt;Audit::record&gt;&gt; on Order)</li><li>A tag compartment per stereotype, headed &lt;&lt;name&gt;&gt;, each row <code>tag = value</code>, inherited tags included (retainDays, table, boundedContext)</li><li><a href="./uml-profile.html#shows">13 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-profile.html#view=conventions-view" target="_self">The bookshop's modelling conventions</a>; also <a href="/umlimator/examples/types/uml-profile.html#view=conventions-right" target="_self">The same conventions, laid out right</a></p>
<div class="ex-links"><a href="./uml-profile.html">Open<span class="visually-hidden"> (Profile)</span></a><a href="/umlimator/examples/types/uml-profile.pdf" target="_self">PDF<span class="visually-hidden"> (Profile)</span></a><a href="/umlimator/examples/types/uml-profile.json" target="_self">Model<span class="visually-hidden"> (Profile)</span></a></div>
</article>
</div>

### Behaviour

<div class="ex-grid">
<article class="ex-card" id="type-uml-use-case">
<a class="ex-still" href="./uml-use-case.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-use-case/shopping.png'" alt="A UML use case diagram of an online bookshop, laid out down: Shopper, Member and the system Payment provider as stick figures above the Online bookshop subject, which holds eight use cases as ellipses, Check out with its extension points, joined by associations, includes, extends with their conditions and generalizations, and a note on the closed Warehouse subject" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-use-case.html">Use case</a></h3>
<p>Actors and the use cases they take part in.</p>
<ul class="ex-shows-short"><li>Actors as stick figures with their names under them (Shopper, Member)</li><li>An actor with a stereotype under its figure (&lt;&lt;system&gt;&gt; Payment provider)</li><li>Generalization between two actors, a hollow triangle at the general one (Member is a Shopper)</li><li><a href="./uml-use-case.html#shows">9 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-use-case.html#view=shopping" target="_self">What shoppers do at the bookshop</a>; also <a href="/umlimator/examples/types/uml-use-case.html#view=shopping-right" target="_self">The same use cases, laid out right</a></p>
<div class="ex-links"><a href="./uml-use-case.html">Open<span class="visually-hidden"> (Use case)</span></a><a href="/umlimator/examples/types/uml-use-case.pdf" target="_self">PDF<span class="visually-hidden"> (Use case)</span></a><a href="/umlimator/examples/types/uml-use-case.json" target="_self">Model<span class="visually-hidden"> (Use case)</span></a></div>
</article>
<article class="ex-card" id="type-uml-activity">
<a class="ex-still" href="./uml-activity.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-activity/fulfil.png'" alt="A UML activity diagram of a bookshop fulfilling an order, laid out down in nested lanes, Order desk and Warehouse inside Bookshop, beside Email service: an initial node, actions, an Order object node, a Stock levels data store, a decision with a note, a send signal and an accept event action, a merge, a fork into three lanes, the Take payment call with its rake, a join, a flow final and an activity final" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-activity.html">Activity</a></h3>
<p>Actions, decisions and flows, in partitions.</p>
<ul class="ex-shows-short"><li>Lanes nested in a lane: Bookshop holding Order desk and Warehouse, beside Email service</li><li>An initial node, a filled circle</li><li>Actions as rounded boxes, long names wrapped (Take the next order from the queue)</li><li><a href="./uml-activity.html#shows">11 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-activity.html#view=fulfil" target="_self">Fulfilling a bookshop order</a>; also <a href="/umlimator/examples/types/uml-activity.html#view=fulfil-right" target="_self">The same activity, laid out right</a>, <a href="/umlimator/examples/types/uml-activity.html#view=take-payment" target="_self">Take payment, the activity the call opens</a></p>
<div class="ex-links"><a href="./uml-activity.html">Open<span class="visually-hidden"> (Activity)</span></a><a href="/umlimator/examples/types/uml-activity.pdf" target="_self">PDF<span class="visually-hidden"> (Activity)</span></a><a href="/umlimator/examples/types/uml-activity.json" target="_self">Model<span class="visually-hidden"> (Activity)</span></a></div>
</article>
<article class="ex-card" id="type-uml-state-machine">
<a class="ex-still" href="./uml-state-machine.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-state-machine/order-life.png'" alt="A UML state machine diagram of a bookshop order's life, laid out right: Placed with entry, do, exit and an internal transition, a choice with three guarded exits, a fork into Fulfilling's Parcel and Payment regions with a deep history and a self-transition, On hold with a note, a join, In delivery with a shallow history, Under enquiry closed, a junction, a final state, Cancelled cut to two rows and a terminate" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-state-machine.html">State machine</a></h3>
<p>States and the transitions between them.</p>
<ul class="ex-shows-short"><li>An initial pseudostate, a filled circle</li><li>A state with entry, do and exit rows and an internal transition (Placed)</li><li>A transition labelled with its trigger only (payment result)</li><li><a href="./uml-state-machine.html#shows">18 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-state-machine.html#view=order-life" target="_self">An order's life</a></p>
<div class="ex-links"><a href="./uml-state-machine.html">Open<span class="visually-hidden"> (State machine)</span></a><a href="/umlimator/examples/types/uml-state-machine.pdf" target="_self">PDF<span class="visually-hidden"> (State machine)</span></a><a href="/umlimator/examples/types/uml-state-machine.json" target="_self">Model<span class="visually-hidden"> (State machine)</span></a></div>
</article>
<article class="ex-card" id="type-uml-sequence">
<a class="ex-still" href="./uml-sequence.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-sequence/checkout.png'" alt="A UML sequence diagram of a bookshop's checkout: a shopper actor, the storefront, the api, a stock hold created and later deleted with a cross, the stock, the card gateway and the warehouse, their calls, replies, asynchronous and stereotyped messages in time order with activation bars, break, loop, alt, par and opt frames and an interaction use" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-sequence.html">Sequence</a></h3>
<p>Messages between lifelines, in time order.</p>
<ul class="ex-shows-short"><li>Lifelines left to right, each head <code>name : Type</code> over a dashed stem (api : ShopApi)</li><li>An actor lifeline, &lt;&lt;actor&gt;&gt; over its head (shopper : Customer)</li><li>A synchronous call, solid with a filled arrowhead (checkout(), place(order))</li><li><a href="./uml-sequence.html#shows">13 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-sequence.html#view=checkout" target="_self">A bookshop's checkout</a></p>
<div class="ex-links"><a href="./uml-sequence.html">Open<span class="visually-hidden"> (Sequence)</span></a><a href="/umlimator/examples/types/uml-sequence.pdf" target="_self">PDF<span class="visually-hidden"> (Sequence)</span></a><a href="/umlimator/examples/types/uml-sequence.json" target="_self">Model<span class="visually-hidden"> (Sequence)</span></a></div>
</article>
<article class="ex-card" id="type-uml-communication">
<a class="ex-still" href="./uml-communication.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-communication/checkout.png'" alt="A UML communication diagram of a bookshop checkout, laid out down: the shopper as an actor, the storefront, the API with a self loop, the payment provider and the card network, the basket deleted, the receipt created and a stock ledger linked with no message, each link carrying its numbered messages from 1 to 1.1.2.1.1" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-communication.html">Communication</a></h3>
<p>Numbered messages along the links between objects.</p>
<ul class="ex-shows-short"><li>A lifeline with &lt;&lt;actor&gt;&gt; over its head (shopper : Shopper)</li><li>Lifeline heads <code>name : Type</code> (storefront : Storefront, api : ShopApi)</li><li>Connectors as plain lines with no arrows, each carrying its messages as a stack the line runs through</li><li><a href="./uml-communication.html#shows">10 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-communication.html#view=checkout" target="_self">Checkout, the card accepted</a>; also <a href="/umlimator/examples/types/uml-communication.html#view=checkout-right" target="_self">The same checkout, laid out right</a></p>
<div class="ex-links"><a href="./uml-communication.html">Open<span class="visually-hidden"> (Communication)</span></a><a href="/umlimator/examples/types/uml-communication.pdf" target="_self">PDF<span class="visually-hidden"> (Communication)</span></a><a href="/umlimator/examples/types/uml-communication.json" target="_self">Model<span class="visually-hidden"> (Communication)</span></a></div>
</article>
<article class="ex-card" id="type-uml-interaction-overview">
<a class="ex-still" href="./uml-interaction-overview.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-interaction-overview/buy-book.png'" alt="A UML interaction overview diagram of buying a book, laid out down: a start, ref boxes for finding a book and checking out, a merge and the decision Payment accepted? looping back with try again [else] and a note, a fork into Email the receipt ending at a flow final, the inline sd frame Queue the order with its three lifelines, and Reserve the stock, then a join and the activity final" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-interaction-overview.html">Interaction overview</a></h3>
<p>An activity whose steps are interactions.</p>
<ul class="ex-shows-short"><li>An initial node, a filled circle</li><li>Interaction uses, boxes with <code>ref</code> in their tag, each opening its sequence diagram (Find a book, Check out, Email the receipt, Reserve the stock)</li><li>A control flow with a name as its label (book chosen)</li><li><a href="./uml-interaction-overview.html#shows">10 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-interaction-overview.html#view=buy-book" target="_self">Buying a book</a>; also <a href="/umlimator/examples/types/uml-interaction-overview.html#view=buy-book-right" target="_self">Buying a book, laid out right</a>, <a href="/umlimator/examples/types/uml-interaction-overview.html#view=find-book" target="_self">Find a book</a>, <a href="/umlimator/examples/types/uml-interaction-overview.html#view=buy-checkout" target="_self">Check out</a>, <a href="/umlimator/examples/types/uml-interaction-overview.html#view=reserve-stock" target="_self">Reserve the stock</a>, <a href="/umlimator/examples/types/uml-interaction-overview.html#view=email-receipt" target="_self">Email the receipt</a>, <a href="/umlimator/examples/types/uml-interaction-overview.html#view=queue-order" target="_self">Queue the order</a></p>
<div class="ex-links"><a href="./uml-interaction-overview.html">Open<span class="visually-hidden"> (Interaction overview)</span></a><a href="/umlimator/examples/types/uml-interaction-overview.pdf" target="_self">PDF<span class="visually-hidden"> (Interaction overview)</span></a><a href="/umlimator/examples/types/uml-interaction-overview.json" target="_self">Model<span class="visually-hidden"> (Interaction overview)</span></a></div>
</article>
<article class="ex-card" id="type-uml-timing">
<a class="ex-still" href="./uml-timing.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-timing/checkout.png'" alt="A UML timing diagram of paying for one bookshop order: the worker, card gateway and mailer as step lines through their states, the order's status as a value band, a call and its reply, an async signal, two duration constraints and a time constraint over a ruler in milliseconds" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-timing.html">Timing</a></h3>
<p>How lifelines change state along a time axis.</p>
<ul class="ex-shows-short"><li>Lifelines as lanes, <code>name : Type</code> on the left and their states in a column (worker : OrderWorker, payments : CardGateway, mailer : Mailer)</li><li>State lifelines as step lines, level in a state's row, upright at each change</li><li>A call message with a filled arrowhead from the sender's level to the receiver's (charge(total))</li><li><a href="./uml-timing.html#shows">7 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-timing.html#view=checkout" target="_self">Paying for one bookshop order</a></p>
<div class="ex-links"><a href="./uml-timing.html">Open<span class="visually-hidden"> (Timing)</span></a><a href="/umlimator/examples/types/uml-timing.pdf" target="_self">PDF<span class="visually-hidden"> (Timing)</span></a><a href="/umlimator/examples/types/uml-timing.json" target="_self">Model<span class="visually-hidden"> (Timing)</span></a></div>
</article>
<article class="ex-card" id="type-uml-information-flow">
<a class="ex-still" href="./uml-information-flow.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/uml-information-flow/order-flows.png'" alt="A UML information flow diagram of what travels with a bookshop order, laid out right: dashed &lt;&lt;flow&gt;&gt; lines between Shop API, StockLedger, the Notifications interface, the shopper, Storefront and the payment provider, each naming what it conveys, a retry loop on Shop API with a note, and the Order, Card details, Receipt and Stock level items and the Book class below" loading="lazy" width="640" height="320"></a>
<h3><a href="./uml-information-flow.html">Information flow</a></h3>
<p>Information items conveyed between elements.</p>
<ul class="ex-shows-short"><li>A note linked by a dashed line to a flow's end (Shop API)</li><li>Components as flow ends (Shop API, Storefront, Payment provider)</li><li>A flow from an element to itself, drawn as a loop (&lt;&lt;flow&gt;&gt; retry: Order)</li><li><a href="./uml-information-flow.html#shows">10 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/uml-information-flow.html#view=order-flows" target="_self">What travels with an order</a>; also <a href="/umlimator/examples/types/uml-information-flow.html#view=order-flows-down" target="_self">What travels with an order, laid out down</a></p>
<div class="ex-links"><a href="./uml-information-flow.html">Open<span class="visually-hidden"> (Information flow)</span></a><a href="/umlimator/examples/types/uml-information-flow.pdf" target="_self">PDF<span class="visually-hidden"> (Information flow)</span></a><a href="/umlimator/examples/types/uml-information-flow.json" target="_self">Model<span class="visually-hidden"> (Information flow)</span></a></div>
</article>
</div>

## Systems Engineering (SysML) {#sysml}

SysML v1.7 requirements, block definition, internal block and parametric diagrams alongside SysML v2 KerML models.

<div class="ex-grid">
<article class="ex-card" id="type-sysml-requirement">
<a class="ex-still" href="./sysml-requirement.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/sysml-requirement/requirements.png'" alt="A SysML requirement diagram of an online bookshop in a req frame: Online ordering containing Search, Checkout and Refunds by crosshair lines, requirements of all five kinds with ids, texts, risk and verify method, a Payments package box, a requirement copied from a regulation, blocks that satisfy and refine requirements, test cases that verify them, derive and trace lines, and a problem and a rationale note" loading="lazy" width="640" height="320"></a>
<h3><a href="./sysml-requirement.html">Requirement</a></h3>
<p>Requirements and how they are derived, satisfied and verified.</p>
<ul class="ex-shows-short"><li>The req frame with its pentagon header, the view's subject a package: req [Package] Online bookshop [What the shop must do]</li><li>Requirements as classifiers, &lt;&lt;requirement&gt;&gt; over the name and an id and text compartment (SHOP-1 Online ordering)</li><li>Containment, a line with a crosshair at the owner's end, two levels deep (Online ordering holds Search, Checkout and Refunds; Search holds Search speed)</li><li><a href="./sysml-requirement.html#shows">12 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/sysml-requirement.html#view=requirements" target="_self">What the shop must do</a></p>
<div class="ex-links"><a href="./sysml-requirement.html">Open<span class="visually-hidden"> (Requirement)</span></a><a href="/umlimator/examples/types/sysml-requirement.pdf" target="_self">PDF<span class="visually-hidden"> (Requirement)</span></a><a href="/umlimator/examples/types/sysml-requirement.json" target="_self">Model<span class="visually-hidden"> (Requirement)</span></a></div>
</article>
<article class="ex-card" id="type-sysml-block-definition">
<a class="ex-still" href="./sysml-block-definition.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/sysml-block-definition/ebike-blocks.png'" alt="A SysML block definition diagram of the bookshop's delivery cargo e-bike in its bdd frame: CargoBike, a kind of DeliveryVehicle, composed of Battery, Motor, Controller, two Lights and a CargoBox with its parcel lock, with parts, references, values, constraints, ports and flow properties compartments, a Dock at the dispatch bay with a conjugated port using the ChargeInterface interface block, two constraint blocks and four value types with units" loading="lazy" width="640" height="320"></a>
<h3><a href="./sysml-block-definition.html">Block definition</a></h3>
<p>Blocks, their properties and how they are composed.</p>
<ul class="ex-shows-short"><li>The frame and its header, <code>bdd [Package] DeliveryFleet [The delivery bike's blocks]</code></li><li>Blocks with &lt;&lt;block&gt;&gt; and SysML's titled compartments, an empty one not drawn</li><li>A block's values and operations (DeliveryVehicle, CargoBox)</li><li><a href="./sysml-block-definition.html#shows">14 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/sysml-block-definition.html#view=ebike-blocks" target="_self">The delivery bike's blocks</a>; also <a href="/umlimator/examples/types/sysml-block-definition.html#view=ebike-blocks-right" target="_self">The same blocks, laid out right</a></p>
<div class="ex-links"><a href="./sysml-block-definition.html">Open<span class="visually-hidden"> (Block definition)</span></a><a href="/umlimator/examples/types/sysml-block-definition.pdf" target="_self">PDF<span class="visually-hidden"> (Block definition)</span></a><a href="/umlimator/examples/types/sysml-block-definition.json" target="_self">Model<span class="visually-hidden"> (Block definition)</span></a></div>
</article>
<article class="ex-card" id="type-sysml-internal-block">
<a class="ex-still" href="./sysml-internal-block.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/sysml-internal-block/inside-ebike.png'" alt="A SysML internal block diagram of the bookshop's delivery cargo e-bike, laid out down: the frame ibd [Block] CargoBike with the proxy port chargeSocket on its top border, the battery, the dashed reference part dock with a conjugated port, the controller, the motor with a full port, two lights, the cargo box and two value properties, joined by connectors carrying DCPower, PhaseCurrent, WheelSpeed and UnlockCode" loading="lazy" width="640" height="320"></a>
<h3><a href="./sysml-internal-block.html">Internal block</a></h3>
<p>The parts of a block and what flows between their ports.</p>
<ul class="ex-shows-short"><li>The frame: the subject block's box with its header <code>ibd [Block] CargoBike [Inside the cargo bike]</code></li><li>A port on the frame's own border (&lt;&lt;proxy&gt;&gt; chargeSocket : ChargeInterface) and a connector delegating it to a part's port</li><li>Proxy ports typed by an interface block, with a two-way flow arrow inside from its in and out flow properties (charge : ChargeInterface)</li><li><a href="./sysml-internal-block.html#shows">10 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/sysml-internal-block.html#view=inside-ebike" target="_self">Inside the cargo bike</a>; also <a href="/umlimator/examples/types/sysml-internal-block.html#view=inside-ebike-right" target="_self">Inside the cargo bike, laid out right</a></p>
<div class="ex-links"><a href="./sysml-internal-block.html">Open<span class="visually-hidden"> (Internal block)</span></a><a href="/umlimator/examples/types/sysml-internal-block.pdf" target="_self">PDF<span class="visually-hidden"> (Internal block)</span></a><a href="/umlimator/examples/types/sysml-internal-block.json" target="_self">Model<span class="visually-hidden"> (Internal block)</span></a></div>
</article>
<article class="ex-card" id="type-sysml-parametric">
<a class="ex-still" href="./sysml-parametric.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/sysml-parametric/range.png'" alt="A SysML parametric diagram of the bookshop's delivery cargo e-bike's range: the par frame for CargoBike, six value properties bound to the parameters of four constraint properties with rounded corners and their equations, usable feeding the energy of empty and laden, and load turning the payload and the empty consumption into the laden one" loading="lazy" width="640" height="320"></a>
<h3><a href="./sysml-parametric.html">Parametric</a></h3>
<p>Constraint blocks that bind a system's values.</p>
<ul class="ex-shows-short"><li>The frame's header naming its block: <code>par [Block] CargoBike [...]</code></li><li>Value properties as plain boxes <code>name : Type</code> (payload : Mass, batteryCapacity : Energy)</li><li>Constraint properties as boxes with rounded corners, <code>name : ConstraintBlock</code>, the block's expression in braces under the name, cut to the box</li><li><a href="./sysml-parametric.html#shows">4 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/sysml-parametric.html#view=range" target="_self">The cargo bike's delivery range, empty and laden</a>; also <a href="/umlimator/examples/types/sysml-parametric.html#view=range-down" target="_self">The same analysis, laid out down</a>, <a href="/umlimator/examples/types/sysml-parametric.html#view=delivery-frame" target="_self">DeliveryRange, a constraint block as the frame</a></p>
<div class="ex-links"><a href="./sysml-parametric.html">Open<span class="visually-hidden"> (Parametric)</span></a><a href="/umlimator/examples/types/sysml-parametric.pdf" target="_self">PDF<span class="visually-hidden"> (Parametric)</span></a><a href="/umlimator/examples/types/sysml-parametric.json" target="_self">Model<span class="visually-hidden"> (Parametric)</span></a></div>
</article>
<article class="ex-card" id="type-sysml-v2">
<a class="ex-still" href="./sysml-v2.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/sysml-v2/sysmlv2.png'" alt="A SysML v2 diagram inside BrakingSys linking BrakeController, frontBrake, StoppingDistance and WetTrackTest" loading="lazy" width="640" height="320"></a>
<h3><a href="./sysml-v2.html">SysML v2</a></h3>
<p>SysML v2 KerML part definitions, requirements, specialization (:&gt;) and verification.</p>
<ul class="ex-shows-short"><li>SysML v2 Package holding PartDef, PartUsage, RequirementDef and VerificationCase</li><li>KerML textual snippets validated for SysML v2 keywords</li><li>Specialize (:&gt;), Satisfy and Verify traceability relationships</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/sysml-v2.html#view=sysmlv2" target="_self">SysML v2 traceability</a></p>
<div class="ex-links"><a href="./sysml-v2.html">Open<span class="visually-hidden"> (SysML v2)</span></a><a href="/umlimator/examples/types/sysml-v2.pdf" target="_self">PDF<span class="visually-hidden"> (SysML v2)</span></a><a href="/umlimator/examples/types/sysml-v2.json" target="_self">Model<span class="visually-hidden"> (SysML v2)</span></a></div>
</article>
</div>

## Cloud, Infrastructure & Network {#cloud-infra-network}

AWS, Google Cloud and Azure architectures (with vendor service icons when fetched via [Icons and icon packs](../use/icon-packs.md)), Kubernetes topologies, VPC networks and datacenter rack elevations.

<div class="ex-grid">
<article class="ex-card" id="type-aws">
<a class="ex-still" href="./aws.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/aws/on-aws.png'" alt="An AWS architecture diagram of the bookshop, laid out down: shoppers outside the AWS Cloud, DNS and a CDN inside it, a production account and an Ireland region holding the storefront files, a VPC with a load balancer and two availability zones with private and public subnets, a database security group, the order queue, a generic group of two order worker functions, emails, stock, logs, and a log archive account drawn as a card, every service with its glyph and full service name" loading="lazy" width="640" height="320"></a>
<h3><a href="./aws.html">AWS</a></h3>
<p>Accounts, regions, VPCs, subnets and the services in them.</p>
<ul class="ex-shows-short"><li>A resource outside the cloud with its icon and full name (Shoppers, Users)</li><li>Connections, solid with an open arrow and a label (looks up, HTTPS, storefront, /api)</li><li>The cloud group, AWS Cloud [Cloud], holding global services (DNS, Amazon Route 53; CDN, Amazon CloudFront)</li><li><a href="./aws.html#shows">11 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/aws.html#view=on-aws" target="_self">The bookshop on AWS</a></p>
<div class="ex-links"><a href="./aws.html">Open<span class="visually-hidden"> (AWS)</span></a><a href="/umlimator/examples/types/aws.pdf" target="_self">PDF<span class="visually-hidden"> (AWS)</span></a><a href="/umlimator/examples/types/aws.json" target="_self">Model<span class="visually-hidden"> (AWS)</span></a></div>
</article>
<article class="ex-card" id="type-gcp">
<a class="ex-still" href="./gcp.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/gcp/bookshop-gcp.png'" alt="A Google Cloud diagram of a bookshop, laid out down: shoppers and shop staff, the bookshop-prod project holding DNS, a load balancer, a CDN, storefront files, an order queue, a reporting group and the europe-west1 region with the API and an order worker, a VPC, a subnetwork and two zones with the primary and standby database, and a path to the closed bookshop-accounts project" loading="lazy" width="640" height="320"></a>
<h3><a href="./gcp.html">Google Cloud</a></h3>
<p>Projects, regions, zones and the services in them.</p>
<ul class="ex-shows-short"><li>Users in the person shape (Shoppers, Shop staff)</li><li>A project as a solid box titled <code>bookshop-prod [Project]</code></li><li>Product cards with the icon (a glyph without the pack), the label and under it the full service name (Load balancer, Cloud Load Balancing)</li><li><a href="./gcp.html#shows">10 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/gcp.html#view=bookshop-gcp" target="_self">The bookshop on Google Cloud</a>; also <a href="/umlimator/examples/types/gcp.html#view=bookshop-gcp-right" target="_self">The same deployment, laid out right</a></p>
<div class="ex-links"><a href="./gcp.html">Open<span class="visually-hidden"> (Google Cloud)</span></a><a href="/umlimator/examples/types/gcp.pdf" target="_self">PDF<span class="visually-hidden"> (Google Cloud)</span></a><a href="/umlimator/examples/types/gcp.json" target="_self">Model<span class="visually-hidden"> (Google Cloud)</span></a></div>
</article>
<article class="ex-card" id="type-azure">
<a class="ex-still" href="./azure.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/azure/on-azure.png'" alt="An Azure architecture diagram of a bookshop: the subscription Bookshop production and resource group rg-bookshop-prod holding CDN and routing, the West Europe region with storefront files, the order queue, the basket cache and secrets, the virtual network with the snet-apps subnet (Shop API, Order worker) and the snet-data subnet (Database), the Operations group with Application Insights and Logs and alerts, and the closed North Europe region the database replicates to" loading="lazy" width="640" height="320"></a>
<h3><a href="./azure.html">Azure</a></h3>
<p>Subscriptions, resource groups, virtual networks and the services in them.</p>
<ul class="ex-shows-short"><li>Groups as boxes nested by ownership, each titled with its kind: a subscription, a resource group, a region (dashed), a virtual network and subnets</li><li>Service cards: the vendor icon on its tile (a plain square where no icon pack was fetched), the label, and the full service name under it in a smaller muted line (CDN and routing, Front Door and CDN Profiles)</li><li>Connectors, solid with an open arrow and a label (storefront, /api, paid order)</li><li><a href="./azure.html#shows">6 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/azure.html#view=on-azure" target="_self">Bookshop on Azure</a></p>
<div class="ex-links"><a href="./azure.html">Open<span class="visually-hidden"> (Azure)</span></a><a href="/umlimator/examples/types/azure.pdf" target="_self">PDF<span class="visually-hidden"> (Azure)</span></a><a href="/umlimator/examples/types/azure.json" target="_self">Model<span class="visually-hidden"> (Azure)</span></a></div>
</article>
<article class="ex-card" id="type-infra-k8s">
<a class="ex-still" href="./infra-k8s.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/infra-k8s/k8s.png'" alt="A Kubernetes diagram for bookshop-prod showing shop-ingress, shop-api-svc, shop-api deployment, shop-hpa and catalog-pvc" loading="lazy" width="640" height="320"></a>
<h3><a href="./infra-k8s.html">Kubernetes</a></h3>
<p>Kubernetes cluster, namespaces, ingress, services, deployments, HPAs and PVCs.</p>
<ul class="ex-shows-short"><li>Namespace box enclosing all workload resources</li><li>Ingress routing to Service on port 443</li><li>Service selecting Deployment with replica and image metadata</li><li><a href="./infra-k8s.html#shows">1 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/infra-k8s.html#view=k8s" target="_self">Kubernetes production</a></p>
<div class="ex-links"><a href="./infra-k8s.html">Open<span class="visually-hidden"> (Kubernetes)</span></a><a href="/umlimator/examples/types/infra-k8s.pdf" target="_self">PDF<span class="visually-hidden"> (Kubernetes)</span></a><a href="/umlimator/examples/types/infra-k8s.json" target="_self">Model<span class="visually-hidden"> (Kubernetes)</span></a></div>
</article>
<article class="ex-card" id="type-infra-network">
<a class="ex-still" href="./infra-network.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/infra-network/network.png'" alt="A VPC network topology with prod-vpc (10.0.0.0/16), public-a and private-a subnets, IGW, Edge WAF and Shop API" loading="lazy" width="640" height="320"></a>
<h3><a href="./infra-network.html">Network &amp; VPC</a></h3>
<p>Regions, VPCs, public/private subnets, gateways, firewalls and routes.</p>
<ul class="ex-shows-short"><li>VPC box with IPv4 CIDR block</li><li>Public and private subnets tagged with CIDR, tier and AZ</li><li>Gateway, Firewall and Endpoint nodes with Route and Allows lines</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/infra-network.html#view=network" target="_self">VPC topology</a></p>
<div class="ex-links"><a href="./infra-network.html">Open<span class="visually-hidden"> (Network &amp; VPC)</span></a><a href="/umlimator/examples/types/infra-network.pdf" target="_self">PDF<span class="visually-hidden"> (Network &amp; VPC)</span></a><a href="/umlimator/examples/types/infra-network.json" target="_self">Model<span class="visually-hidden"> (Network &amp; VPC)</span></a></div>
</article>
<article class="ex-card" id="type-infra-rack">
<a class="ex-still" href="./infra-rack.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/infra-rack/rack.png'" alt="A 12U datacenter rack elevation for Rack A1 containing ToR Switch, Compute-01 and UPS-01 joined by a 25GbE fiber link" loading="lazy" width="640" height="320"></a>
<h3><a href="./infra-rack.html">Rack elevation</a></h3>
<p>Datacenter rack cabinets with U-slot hardware placement and cabling.</p>
<ul class="ex-shows-short"><li>12U rack cabinet frame with location metadata</li><li>Devices positioned strictly by uStart and uHeight with power draw</li><li>Physical fiber link connecting Compute-01 to ToR Switch</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/infra-rack.html#view=rack" target="_self">Rack A1 elevation</a></p>
<div class="ex-links"><a href="./infra-rack.html">Open<span class="visually-hidden"> (Rack elevation)</span></a><a href="/umlimator/examples/types/infra-rack.pdf" target="_self">PDF<span class="visually-hidden"> (Rack elevation)</span></a><a href="/umlimator/examples/types/infra-rack.json" target="_self">Model<span class="visually-hidden"> (Rack elevation)</span></a></div>
</article>
</div>

## Security, Risk & Governance {#security-risk-governance}

STRIDE threat models, layered compliance control stacks and role-based access matrices.

<div class="ex-grid">
<article class="ex-card" id="type-sec-threat-model">
<a class="ex-still" href="./sec-threat-model.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/sec-threat-model/threat-model.png'" alt="A STRIDE threat model with DMZ Boundary, Shopper, Shop API, Orders DB, a Token Replay spoofing threat and Short JWT TTL mitigation" loading="lazy" width="640" height="320"></a>
<h3><a href="./sec-threat-model.html">Threat model</a></h3>
<p>STRIDE threat model with trust boundaries, threats and mitigations.</p>
<ul class="ex-shows-short"><li>Trust boundary container separating internet actors from internal processes</li><li>Encrypted and authenticated data flows across boundaries</li><li>Threat card tagged with STRIDE category (S) and severity (high)</li><li><a href="./sec-threat-model.html#shows">1 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/sec-threat-model.html#view=threat-model" target="_self">STRIDE threat model</a></p>
<div class="ex-links"><a href="./sec-threat-model.html">Open<span class="visually-hidden"> (Threat model)</span></a><a href="/umlimator/examples/types/sec-threat-model.pdf" target="_self">PDF<span class="visually-hidden"> (Threat model)</span></a><a href="/umlimator/examples/types/sec-threat-model.json" target="_self">Model<span class="visually-hidden"> (Threat model)</span></a></div>
</article>
<article class="ex-card" id="type-ea-control-stack">
<a class="ex-still" href="./ea-control-stack.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ea-control-stack/control-stack.png'" alt="A governance control stack with Identity &amp; Access and Data &amp; Audit layers containing OIDC + MFA, BYOK Envelope and Zero-Trust Policy" loading="lazy" width="640" height="320"></a>
<h3><a href="./ea-control-stack.html">Control stack</a></h3>
<p>Layered security and compliance controls mapped to frameworks.</p>
<ul class="ex-shows-short"><li>Ordered control layers stacked vertically</li><li>Controls with controlId, framework, coverage and automation indicators</li><li>Policies linked to controls via Enforces and Mitigates edges</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ea-control-stack.html#view=control-stack" target="_self">Governance control stack</a></p>
<div class="ex-links"><a href="./ea-control-stack.html">Open<span class="visually-hidden"> (Control stack)</span></a><a href="/umlimator/examples/types/ea-control-stack.pdf" target="_self">PDF<span class="visually-hidden"> (Control stack)</span></a><a href="/umlimator/examples/types/ea-control-stack.json" target="_self">Model<span class="visually-hidden"> (Control stack)</span></a></div>
</article>
<article class="ex-card" id="type-ea-rbac-matrix">
<a class="ex-still" href="./ea-rbac-matrix.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ea-rbac-matrix/rbac-matrix.png'" alt="An RBAC access matrix mapping Platform Admin, Service Engineer and External Auditor against App Config and KMS Keys with allow and deny cells" loading="lazy" width="640" height="320"></a>
<h3><a href="./ea-rbac-matrix.html">RBAC matrix</a></h3>
<p>Role-to-resource permission matrix with allow and deny actions.</p>
<ul class="ex-shows-short"><li>Subjects (roles) and classified resources arranged as matrix axes</li><li>Permission cells showing allow/deny effects and action badges</li><li>Resource classification badges (Internal, Restricted)</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ea-rbac-matrix.html#view=rbac-matrix" target="_self">RBAC access matrix</a></p>
<div class="ex-links"><a href="./ea-rbac-matrix.html">Open<span class="visually-hidden"> (RBAC matrix)</span></a><a href="/umlimator/examples/types/ea-rbac-matrix.pdf" target="_self">PDF<span class="visually-hidden"> (RBAC matrix)</span></a><a href="/umlimator/examples/types/ea-rbac-matrix.json" target="_self">Model<span class="visually-hidden"> (RBAC matrix)</span></a></div>
</article>
</div>

## Data, Modeling & Eventing {#data-modeling-eventing}

Conceptual & logical Crow's Foot ER models (`er`), physical SQL DDL schemas (`data.db-schema`), data flow diagrams, lakehouse medallion pipelines, data product hubs, event modeling and event storming.

<div class="ex-grid">
<article class="ex-card" id="type-er">
<a class="ex-still" href="./er.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/er/schema.png'" alt="An entity-relationship diagram of a bookshop's database in crow's foot notation: customer, order, order_line, payment, book, author and book_author with PK, FK, UK and nullable marks, a self-referencing customer, identifying lines solid and the rest dashed, all four crow's foot ends, and a note on order_line" loading="lazy" width="640" height="320"></a>
<h3><a href="./er.html">Conceptual &amp; logical ER</a></h3>
<p>Conceptual and logical Crow's Foot / IDEF1X entity-relationship modeling (see Physical SQL schema for DDL tables).</p>
<ul class="ex-shows-short"><li>Tables as boxes, the name in a header, the key columns above a divider and the rest below it</li><li>Column marks: PK, FK, UK and ? for a nullable column (customer's referred_by is FK ?)</li><li>A composite primary key whose part is also a foreign key (order_line: order_id PK FK, line_no PK)</li><li><a href="./er.html#shows">12 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/er.html#view=schema" target="_self">A bookshop's database</a>; also <a href="/umlimator/examples/types/er.html#view=schema-idef1x" target="_self">The same database in IDEF1X</a></p>
<div class="ex-links"><a href="./er.html">Open<span class="visually-hidden"> (Conceptual &amp; logical ER)</span></a><a href="/umlimator/examples/types/er.pdf" target="_self">PDF<span class="visually-hidden"> (Conceptual &amp; logical ER)</span></a><a href="/umlimator/examples/types/er.json" target="_self">Model<span class="visually-hidden"> (Conceptual &amp; logical ER)</span></a></div>
</article>
<article class="ex-card" id="type-data-db-schema">
<a class="ex-still" href="./data-db-schema.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/data-db-schema/db-schema.png'" alt="A physical database schema showing customers (id, email, btree index) and orders (id, customer_id, total) linked by a RESTRICT foreign key" loading="lazy" width="640" height="320"></a>
<h3><a href="./data-db-schema.html">Physical SQL schema</a></h3>
<p>Physical SQL DDL tables, column datatypes, indexes, constraints and row-level foreign keys (see Conceptual &amp; logical ER for Crow's Foot modeling).</p>
<ul class="ex-shows-short"><li>Physical SQL tables holding typed Column and Index members</li><li>Primary key, unique and foreign key column flags</li><li>ForeignKey edge naming source/target columns and ON DELETE behavior</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/data-db-schema.html#view=db-schema" target="_self">Physical SQL schema</a></p>
<div class="ex-links"><a href="./data-db-schema.html">Open<span class="visually-hidden"> (Physical SQL schema)</span></a><a href="/umlimator/examples/types/data-db-schema.pdf" target="_self">PDF<span class="visually-hidden"> (Physical SQL schema)</span></a><a href="/umlimator/examples/types/data-db-schema.json" target="_self">Model<span class="visually-hidden"> (Physical SQL schema)</span></a></div>
</article>
<article class="ex-card" id="type-dfd">
<a class="ex-still" href="./dfd.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/dfd/level-1.png'" alt="A data flow diagram of a bookshop, level 1, laid out down in Yourdon notation: the Orders and Books stores, the processes Take payment, Ship order and Take order, the Payment provider, Courier and Customer, labelled flows between them and a note on the Orders store" loading="lazy" width="640" height="320"></a>
<h3><a href="./dfd.html">Data flow</a></h3>
<p>Processes, data stores and external entities, and the data between them.</p>
<ul class="ex-shows-short"><li>A note linked by a dashed line to a data store</li><li>Data stores in Yourdon's style, two lines with the number before the name (D2 Orders, D1 Books)</li><li>Processes as ellipses, the number above the name (1 Take order, 2 Take payment, 3 Ship order)</li><li><a href="./dfd.html#shows">5 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/dfd.html#view=level-1" target="_self">The bookshop, level 1</a>; also <a href="/umlimator/examples/types/dfd.html#view=level-1-gane-sarson" target="_self">The bookshop, level 1, in Gane and Sarson</a>, <a href="/umlimator/examples/types/dfd.html#view=take-order" target="_self">1 Take order, level 2</a></p>
<div class="ex-links"><a href="./dfd.html">Open<span class="visually-hidden"> (Data flow)</span></a><a href="/umlimator/examples/types/dfd.pdf" target="_self">PDF<span class="visually-hidden"> (Data flow)</span></a><a href="/umlimator/examples/types/dfd.json" target="_self">Model<span class="visually-hidden"> (Data flow)</span></a></div>
</article>
<article class="ex-card" id="type-data-medallion">
<a class="ex-still" href="./data-medallion.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/data-medallion/medallion.png'" alt="A lakehouse medallion pipeline from Kafka Clickstream through raw_events (Bronze), clean_sessions (Silver) and daily_revenue (Gold) with a QualityPolicy" loading="lazy" width="640" height="320"></a>
<h3><a href="./data-medallion.html">Lakehouse medallion</a></h3>
<p>Bronze, silver and gold lakehouse stages with data quality policies.</p>
<ul class="ex-shows-short"><li>Source, Bronze, Silver and Gold tables progressing left to right</li><li>Table formats (Delta, Iceberg), owners and SLAs</li><li>Data QualityPolicy enforcing checks with quarantine behavior</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/data-medallion.html#view=medallion" target="_self">Lakehouse medallion</a></p>
<div class="ex-links"><a href="./data-medallion.html">Open<span class="visually-hidden"> (Lakehouse medallion)</span></a><a href="/umlimator/examples/types/data-medallion.pdf" target="_self">PDF<span class="visually-hidden"> (Lakehouse medallion)</span></a><a href="/umlimator/examples/types/data-medallion.json" target="_self">Model<span class="visually-hidden"> (Lakehouse medallion)</span></a></div>
</article>
<article class="ex-card" id="type-data-dp-integration">
<a class="ex-still" href="./data-dp-integration.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/data-dp-integration/dp-hub.png'" alt="A data product integration hub connecting Orders ERP, Debezium CDC, Orders Product, Unity Catalog and Executive BI" loading="lazy" width="640" height="320"></a>
<h3><a href="./data-dp-integration.html">Data product hub</a></h3>
<p>Enterprise data products, ingestion pipelines, catalogs and consumers.</p>
<ul class="ex-shows-short"><li>SourceSystem feeding an IngestionPipeline into a DataProduct</li><li>DataProduct declaring domain, SLA and owner</li><li>Catalog schema contract and Consumer SQL API link</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/data-dp-integration.html#view=dp-hub" target="_self">Data product hub</a></p>
<div class="ex-links"><a href="./data-dp-integration.html">Open<span class="visually-hidden"> (Data product hub)</span></a><a href="/umlimator/examples/types/data-dp-integration.pdf" target="_self">PDF<span class="visually-hidden"> (Data product hub)</span></a><a href="/umlimator/examples/types/data-dp-integration.json" target="_self">Model<span class="visually-hidden"> (Data product hub)</span></a></div>
</article>
<article class="ex-card" id="type-data-event-modeling">
<a class="ex-still" href="./data-event-modeling.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/data-event-modeling/event-modeling.png'" alt="An event modeling timeline for Checkout showing Checkout Page triggering PlaceOrder, producing OrderPlaced and projecting into OrderSummary" loading="lazy" width="640" height="320"></a>
<h3><a href="./data-event-modeling.html">Event modeling</a></h3>
<p>Time-sliced CQRS event modeling with UI views, commands, events and read models.</p>
<ul class="ex-shows-short"><li>Time-ordered steps across UIView, Command, Event and ReadModel lanes</li><li>Triggers, Produces and Projects causal arrows</li><li>Actor and slice metadata per timeline element</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/data-event-modeling.html#view=event-modeling" target="_self">Checkout event model</a></p>
<div class="ex-links"><a href="./data-event-modeling.html">Open<span class="visually-hidden"> (Event modeling)</span></a><a href="/umlimator/examples/types/data-event-modeling.pdf" target="_self">PDF<span class="visually-hidden"> (Event modeling)</span></a><a href="/umlimator/examples/types/data-event-modeling.json" target="_self">Model<span class="visually-hidden"> (Event modeling)</span></a></div>
</article>
<article class="ex-card" id="type-data-event-storming">
<a class="ex-still" href="./data-event-storming.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/data-event-storming/event-storming.png'" alt="An event storming workshop inside the Billing bounded context tracing RenewPlan through Subscription, PlanRenewed, a reactive Policy and IssueInvoice" loading="lazy" width="640" height="320"></a>
<h3><a href="./data-event-storming.html">Event storming</a></h3>
<p>Domain-driven event storming sticky notes, policies, aggregates and hotspots.</p>
<ul class="ex-shows-short"><li>BoundedContext box containing classic Event Storming sticky roles</li><li>Causal flow from Actor -&gt; Command -&gt; Aggregate -&gt; DomainEvent -&gt; Policy -&gt; Command</li><li>Color-coded semantic stickies using var(--um-*) skin tokens</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/data-event-storming.html#view=event-storming" target="_self">Billing event storming</a></p>
<div class="ex-links"><a href="./data-event-storming.html">Open<span class="visually-hidden"> (Event storming)</span></a><a href="/umlimator/examples/types/data-event-storming.pdf" target="_self">PDF<span class="visually-hidden"> (Event storming)</span></a><a href="/umlimator/examples/types/data-event-storming.json" target="_self">Model<span class="visually-hidden"> (Event storming)</span></a></div>
</article>
</div>

## Process, Operations & Delivery {#process-operations-delivery}

BPMN 2.0.2 processes, flowcharts, cross-functional swimlanes, service blueprints, SOPs, Gantt schedules, PERT/CPM networks and Kanban WIP boards.

<div class="ex-grid">
<article class="ex-card" id="type-bpmn">
<a class="ex-still" href="./bpmn.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/bpmn/order-to-shipment.png'" alt="A BPMN diagram of a bookshop order from basket to shipment: the Shopper, black-box Payment provider and Bookshop pools, the bookshop's Sales lane and Warehouse lane with Dispatch and Picking nested, message, timer, terminate and none events, user and service tasks, exclusive and parallel gateways, a collapsed sub-process, a call activity with a non-interrupting boundary event, data, an annotation, a group and dashed message flows between the pools" loading="lazy" width="640" height="320"></a>
<h3><a href="./bpmn.html">BPMN</a></h3>
<p>Business processes: events, tasks, gateways, pools and lanes.</p>
<ul class="ex-shows-short"><li>Pools as bands, each name turned in a header strip: Shopper, Payment provider, Bookshop</li><li>A black-box pool with no flow nodes (Payment provider)</li><li>A none start event (Basket is ready) and a user task with the figure at its top left (Place order)</li><li><a href="./bpmn.html#shows">22 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/bpmn.html#view=order-to-shipment" target="_self">A bookshop order, from basket to shipment</a>; also <a href="/umlimator/examples/types/bpmn.html#view=pick-and-pack" target="_self">Pick and pack, the collapsed sub-process opened</a>, <a href="/umlimator/examples/types/bpmn.html#view=order-to-shipment-expanded" target="_self">The same process, Pick and pack expanded</a></p>
<div class="ex-links"><a href="./bpmn.html">Open<span class="visually-hidden"> (BPMN)</span></a><a href="/umlimator/examples/types/bpmn.pdf" target="_self">PDF<span class="visually-hidden"> (BPMN)</span></a><a href="/umlimator/examples/types/bpmn.json" target="_self">Model<span class="visually-hidden"> (BPMN)</span></a></div>
</article>
<article class="ex-card" id="type-flowchart">
<a class="ex-still" href="./flowchart.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/flowchart/returns.png'" alt="A flowchart of a bookshop handling a returned book, laid out down: a start, an input, a decision looping back through a manual input, a decision with three labelled exits, a predefined process, a delay, an on-page connector pair B with a note, a database, a document, a junction connector A and an end" loading="lazy" width="640" height="320"></a>
<h3><a href="./flowchart.html">Flowchart</a></h3>
<p>The steps and decisions of a process.</p>
<ul class="ex-shows-short"><li>A start, a terminator drawn as a stadium with no flow in (Returned parcel arrives)</li><li>An input/output, a parallelogram leaning right (Read the returns slip)</li><li>A decision, a diamond with its text on two lines, its exits labelled yes and no (Order found?)</li><li><a href="./flowchart.html#shows">13 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/flowchart.html#view=returns" target="_self">Handling a returned book</a>; also <a href="/umlimator/examples/types/flowchart.html#view=returns-right" target="_self">The same flowchart, laid out right</a></p>
<div class="ex-links"><a href="./flowchart.html">Open<span class="visually-hidden"> (Flowchart)</span></a><a href="/umlimator/examples/types/flowchart.pdf" target="_self">PDF<span class="visually-hidden"> (Flowchart)</span></a><a href="/umlimator/examples/types/flowchart.json" target="_self">Model<span class="visually-hidden"> (Flowchart)</span></a></div>
</article>
<article class="ex-card" id="type-ops-swimlane">
<a class="ex-still" href="./ops-swimlane.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ops-swimlane/swimlanes.png'" alt="A cross-functional swimlane diagram across Sales and Legal lanes for Quote Requested, Draft Contract, Redline Review and Signed" loading="lazy" width="640" height="320"></a>
<h3><a href="./ops-swimlane.html">Swimlanes</a></h3>
<p>Cross-functional operational swimlanes with SLAs and handoffs.</p>
<ul class="ex-shows-short"><li>Ordered horizontal or vertical swimlanes for Sales and Legal</li><li>Start, Step and End nodes assigned inside lanes</li><li>Cross-lane handoff edges naming artifacts and SLAs</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ops-swimlane.html#view=swimlanes" target="_self">Deal desk swimlanes</a></p>
<div class="ex-links"><a href="./ops-swimlane.html">Open<span class="visually-hidden"> (Swimlanes)</span></a><a href="/umlimator/examples/types/ops-swimlane.pdf" target="_self">PDF<span class="visually-hidden"> (Swimlanes)</span></a><a href="/umlimator/examples/types/ops-swimlane.json" target="_self">Model<span class="visually-hidden"> (Swimlanes)</span></a></div>
</article>
<article class="ex-card" id="type-ops-service-blueprint">
<a class="ex-still" href="./ops-service-blueprint.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ops-service-blueprint/blueprint.png'" alt="A five-tier service blueprint linking Order Receipt, Submit Order, Show Confirmation, Charge Card and Fraud Screening" loading="lazy" width="640" height="320"></a>
<h3><a href="./ops-service-blueprint.html">Service blueprint</a></h3>
<p>Five-tier customer service blueprints with fail points.</p>
<ul class="ex-shows-short"><li>Five stacked service blueprint bands from Evidence down to Support Process</li><li>Frontstage touchpoint and Backstage failPoint marker</li><li>FailPoint recovery path edge</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ops-service-blueprint.html#view=blueprint" target="_self">Checkout service blueprint</a></p>
<div class="ex-links"><a href="./ops-service-blueprint.html">Open<span class="visually-hidden"> (Service blueprint)</span></a><a href="/umlimator/examples/types/ops-service-blueprint.pdf" target="_self">PDF<span class="visually-hidden"> (Service blueprint)</span></a><a href="/umlimator/examples/types/ops-service-blueprint.json" target="_self">Model<span class="visually-hidden"> (Service blueprint)</span></a></div>
</article>
<article class="ex-card" id="type-ops-procedure">
<a class="ex-still" href="./ops-procedure.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ops-procedure/procedure.png'" alt="A procedure SOP with Pre-flight stage, automated Run Smoke Suite, Change Freeze Check gate, Canary Rollout and an abort rollback link" loading="lazy" width="640" height="320"></a>
<h3><a href="./ops-procedure.html">Procedure / SOP</a></h3>
<p>Ordered procedural stages, automated steps, gates and rollback paths.</p>
<ul class="ex-shows-short"><li>Stage frame holding ordered steps and an approval gate</li><li>Step numbers, automation flags and gate approvers</li><li>Forward Next flows and dashed Rollback abort path</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ops-procedure.html#view=procedure" target="_self">Production release SOP</a></p>
<div class="ex-links"><a href="./ops-procedure.html">Open<span class="visually-hidden"> (Procedure / SOP)</span></a><a href="/umlimator/examples/types/ops-procedure.pdf" target="_self">PDF<span class="visually-hidden"> (Procedure / SOP)</span></a><a href="/umlimator/examples/types/ops-procedure.json" target="_self">Model<span class="visually-hidden"> (Procedure / SOP)</span></a></div>
</article>
<article class="ex-card" id="type-ops-gantt">
<a class="ex-still" href="./ops-gantt.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ops-gantt/gantt.png'" alt="A Gantt chart scheduling Design RFC, Core Engine, Docs Draft and GA Release milestone" loading="lazy" width="640" height="320"></a>
<h3><a href="./ops-gantt.html">Gantt</a></h3>
<p>Project schedules, progress bars and finish-to-start dependencies.</p>
<ul class="ex-shows-short"><li>Timeline bars positioned by start and duration with progress fill</li><li>Diamond milestone marker at day 8</li><li>Acyclic FS dependency links driving critical path</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ops-gantt.html#view=gantt" target="_self">Release Gantt</a></p>
<div class="ex-links"><a href="./ops-gantt.html">Open<span class="visually-hidden"> (Gantt)</span></a><a href="/umlimator/examples/types/ops-gantt.pdf" target="_self">PDF<span class="visually-hidden"> (Gantt)</span></a><a href="/umlimator/examples/types/ops-gantt.json" target="_self">Model<span class="visually-hidden"> (Gantt)</span></a></div>
</article>
<article class="ex-card" id="type-ops-schedule-network">
<a class="ex-still" href="./ops-schedule-network.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ops-schedule-network/pert.png'" alt="A PERT/CPM schedule network branching from Kickoff through Schema Migration and UI Polish to Launch" loading="lazy" width="640" height="320"></a>
<h3><a href="./ops-schedule-network.html">PERT / CPM</a></h3>
<p>PERT/CPM activity networks with three-point estimates and slack.</p>
<ul class="ex-shows-short"><li>Start and End milestones bounding parallel activity paths</li><li>PERT three-point estimates (O/M/P) and critical path identification</li><li>Precedence edges forming an acyclic schedule DAG</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ops-schedule-network.html#view=pert" target="_self">Launch PERT network</a></p>
<div class="ex-links"><a href="./ops-schedule-network.html">Open<span class="visually-hidden"> (PERT / CPM)</span></a><a href="/umlimator/examples/types/ops-schedule-network.pdf" target="_self">PDF<span class="visually-hidden"> (PERT / CPM)</span></a><a href="/umlimator/examples/types/ops-schedule-network.json" target="_self">Model<span class="visually-hidden"> (PERT / CPM)</span></a></div>
</article>
<article class="ex-card" id="type-ops-kanban">
<a class="ex-still" href="./ops-kanban.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ops-kanban/kanban.png'" alt="A Kanban board with In Progress (WIP 3) and Done columns holding Build Packs, blocked Pen-Test Review and RFC Signoff" loading="lazy" width="640" height="320"></a>
<h3><a href="./ops-kanban.html">Kanban</a></h3>
<p>Kanban boards with columns, WIP limits, priorities and blocked cards.</p>
<ul class="ex-shows-short"><li>Ordered columns with WIP limit enforcement (2/3)</li><li>Cards showing priority, assignee, story points and blocked reason</li><li>Related link connecting sprint tasks</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ops-kanban.html#view=kanban" target="_self">Sprint board</a></p>
<div class="ex-links"><a href="./ops-kanban.html">Open<span class="visually-hidden"> (Kanban)</span></a><a href="/umlimator/examples/types/ops-kanban.pdf" target="_self">PDF<span class="visually-hidden"> (Kanban)</span></a><a href="/umlimator/examples/types/ops-kanban.json" target="_self">Model<span class="visually-hidden"> (Kanban)</span></a></div>
</article>
</div>

## Quantitative & BI Charts {#quantitative-bi-charts}

Sankey flows, bar, line, scatter/bubble, heatmap, treemap, waterfall, unit-grid, radar/spider and polar lollipop charts.

<div class="ex-grid">
<article class="ex-card" id="type-chart-sankey">
<a class="ex-still" href="./chart-sankey.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/chart-sankey/sankey.png'" alt="A Sankey chart showing Web (65) and Mobile (35) flowing into Cart and Paid (82)" loading="lazy" width="640" height="320"></a>
<h3><a href="./chart-sankey.html">Sankey</a></h3>
<p>Proportional multi-stage flow diagrams.</p>
<ul class="ex-shows-short"><li>Stage columns ordered from source to sink</li><li>Proportional flow ribbons scaled by numeric value</li><li>Automatic drop-off accounting between Cart (100) and Paid (82)</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/chart-sankey.html#view=sankey" target="_self">Checkout funnel Sankey</a></p>
<div class="ex-links"><a href="./chart-sankey.html">Open<span class="visually-hidden"> (Sankey)</span></a><a href="/umlimator/examples/types/chart-sankey.pdf" target="_self">PDF<span class="visually-hidden"> (Sankey)</span></a><a href="/umlimator/examples/types/chart-sankey.json" target="_self">Model<span class="visually-hidden"> (Sankey)</span></a></div>
</article>
<article class="ex-card" id="type-chart-bar">
<a class="ex-still" href="./chart-bar.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/chart-bar/bar.png'" alt="A categorical bar chart showing Quarterly ARR growing from 42 in Q1 to 94 in Q4" loading="lazy" width="640" height="320"></a>
<h3><a href="./chart-bar.html">Bar chart</a></h3>
<p>Categorical and grouped bar charts.</p>
<ul class="ex-shows-short"><li>Scaled bar columns for each category</li><li>Axis labels and numeric values per bar</li><li>Series grouping metadata across Q1..Q4</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/chart-bar.html#view=bar" target="_self">Quarterly ARR</a></p>
<div class="ex-links"><a href="./chart-bar.html">Open<span class="visually-hidden"> (Bar chart)</span></a><a href="/umlimator/examples/types/chart-bar.pdf" target="_self">PDF<span class="visually-hidden"> (Bar chart)</span></a><a href="/umlimator/examples/types/chart-bar.json" target="_self">Model<span class="visually-hidden"> (Bar chart)</span></a></div>
</article>
<article class="ex-card" id="type-chart-line">
<a class="ex-still" href="./chart-line.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/chart-line/line.png'" alt="A line chart tracking P95 latency falling from 120 ms in Jan to 48 ms in Apr" loading="lazy" width="640" height="320"></a>
<h3><a href="./chart-line.html">Line chart</a></h3>
<p>Line and slopegraph series trends.</p>
<ul class="ex-shows-short"><li>Connected data points ordered by x-coordinate</li><li>Series polyline and point markers</li><li>Automatic y-axis range scaling from 48 to 120</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/chart-line.html#view=line" target="_self">P95 latency trend</a></p>
<div class="ex-links"><a href="./chart-line.html">Open<span class="visually-hidden"> (Line chart)</span></a><a href="/umlimator/examples/types/chart-line.pdf" target="_self">PDF<span class="visually-hidden"> (Line chart)</span></a><a href="/umlimator/examples/types/chart-line.json" target="_self">Model<span class="visually-hidden"> (Line chart)</span></a></div>
</article>
<article class="ex-card" id="type-chart-scatter">
<a class="ex-still" href="./chart-scatter.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/chart-scatter/scatter.png'" alt="A scatter bubble plot positioning Auth, Search and Billing by risk, value and size" loading="lazy" width="640" height="320"></a>
<h3><a href="./chart-scatter.html">Scatter &amp; bubble</a></h3>
<p>Two-dimensional scatter and sized bubble plots.</p>
<ul class="ex-shows-short"><li>2D coordinate placement by x and y props</li><li>Bubble radius scaled by non-negative size prop</li><li>Category coloring across Core and Edge tiers</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/chart-scatter.html#view=scatter" target="_self">Risk vs value</a></p>
<div class="ex-links"><a href="./chart-scatter.html">Open<span class="visually-hidden"> (Scatter &amp; bubble)</span></a><a href="/umlimator/examples/types/chart-scatter.pdf" target="_self">PDF<span class="visually-hidden"> (Scatter &amp; bubble)</span></a><a href="/umlimator/examples/types/chart-scatter.json" target="_self">Model<span class="visually-hidden"> (Scatter &amp; bubble)</span></a></div>
</article>
<article class="ex-card" id="type-chart-heatmap">
<a class="ex-still" href="./chart-heatmap.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/chart-heatmap/heatmap.png'" alt="A 2D intensity heatmap comparing US and EU latency across API and DB cells" loading="lazy" width="640" height="320"></a>
<h3><a href="./chart-heatmap.html">Heatmap</a></h3>
<p>2D matrix intensity heatmaps.</p>
<ul class="ex-shows-short"><li>Row and column grid axes derived from cell coordinates</li><li>Color intensity scaled across min..max cell values</li><li>Direct latency readouts inside each cell</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/chart-heatmap.html#view=heatmap" target="_self">Latency heatmap</a></p>
<div class="ex-links"><a href="./chart-heatmap.html">Open<span class="visually-hidden"> (Heatmap)</span></a><a href="/umlimator/examples/types/chart-heatmap.pdf" target="_self">PDF<span class="visually-hidden"> (Heatmap)</span></a><a href="/umlimator/examples/types/chart-heatmap.json" target="_self">Model<span class="visually-hidden"> (Heatmap)</span></a></div>
</article>
<article class="ex-card" id="type-chart-treemap">
<a class="ex-still" href="./chart-treemap.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/chart-treemap/treemap.png'" alt="A treemap partitioning Cloud Spend into Compute (55), Storage (25) and Egress (20)" loading="lazy" width="640" height="320"></a>
<h3><a href="./chart-treemap.html">Treemap</a></h3>
<p>Hierarchical area-proportional treemaps.</p>
<ul class="ex-shows-short"><li>Group container partitioning leaf tiles proportionally by positive value</li><li>Nested tile labels and area allocation</li><li>Automatic squarified layout across Compute, Storage and Egress</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/chart-treemap.html#view=treemap" target="_self">Cloud spend treemap</a></p>
<div class="ex-links"><a href="./chart-treemap.html">Open<span class="visually-hidden"> (Treemap)</span></a><a href="/umlimator/examples/types/chart-treemap.pdf" target="_self">PDF<span class="visually-hidden"> (Treemap)</span></a><a href="/umlimator/examples/types/chart-treemap.json" target="_self">Model<span class="visually-hidden"> (Treemap)</span></a></div>
</article>
<article class="ex-card" id="type-chart-waterfall">
<a class="ex-still" href="./chart-waterfall.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/chart-waterfall/waterfall.png'" alt="A cumulative waterfall chart bridging Base ARR (100), Expansion (+35), Churn (-15) and Ending ARR (120)" loading="lazy" width="640" height="320"></a>
<h3><a href="./chart-waterfall.html">Waterfall</a></h3>
<p>Cumulative bridge and waterfall charts.</p>
<ul class="ex-shows-short"><li>Running cumulative baseline across start, increase, decrease and total steps</li><li>Positive and negative step bars anchored to previous cumulative total</li><li>Connector ticks linking sequential step levels</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/chart-waterfall.html#view=waterfall" target="_self">ARR bridge</a></p>
<div class="ex-links"><a href="./chart-waterfall.html">Open<span class="visually-hidden"> (Waterfall)</span></a><a href="/umlimator/examples/types/chart-waterfall.pdf" target="_self">PDF<span class="visually-hidden"> (Waterfall)</span></a><a href="/umlimator/examples/types/chart-waterfall.json" target="_self">Model<span class="visually-hidden"> (Waterfall)</span></a></div>
</article>
<article class="ex-card" id="type-chart-unit-grid">
<a class="ex-still" href="./chart-unit-grid.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/chart-unit-grid/unit-grid.png'" alt="A proportional unit grid displaying Passing (82), Warning (12) and Failing (6) segments" loading="lazy" width="640" height="320"></a>
<h3><a href="./chart-unit-grid.html">Unit grid</a></h3>
<p>Proportional waffle and unit-grid charts.</p>
<ul class="ex-shows-short"><li>10x10 unit cells colored proportionally by segment values</li><li>Segment legend labels with counts</li><li>Deterministic cell fill order from Passing to Failing</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/chart-unit-grid.html#view=unit-grid" target="_self">SLO waffle grid</a></p>
<div class="ex-links"><a href="./chart-unit-grid.html">Open<span class="visually-hidden"> (Unit grid)</span></a><a href="/umlimator/examples/types/chart-unit-grid.pdf" target="_self">PDF<span class="visually-hidden"> (Unit grid)</span></a><a href="/umlimator/examples/types/chart-unit-grid.json" target="_self">Model<span class="visually-hidden"> (Unit grid)</span></a></div>
</article>
<article class="ex-card" id="type-strat-radar">
<a class="ex-still" href="./strat-radar.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-radar/radar.png'" alt="A radar chart comparing Current and Target series across Latency, Security, Reliability and Clarity axes" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-radar.html">Radar chart</a></h3>
<p>Multi-axis spider / radar comparison charts.</p>
<ul class="ex-shows-short"><li>Concentric polygon grid across four named axes</li><li>Overlaid Current and Target series polygons</li><li>Compare edge linking baseline and target series</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-radar.html#view=radar" target="_self">Platform quality radar</a></p>
<div class="ex-links"><a href="./strat-radar.html">Open<span class="visually-hidden"> (Radar chart)</span></a><a href="/umlimator/examples/types/strat-radar.pdf" target="_self">PDF<span class="visually-hidden"> (Radar chart)</span></a><a href="/umlimator/examples/types/strat-radar.json" target="_self">Model<span class="visually-hidden"> (Radar chart)</span></a></div>
</article>
<article class="ex-card" id="type-strat-polar">
<a class="ex-still" href="./strat-polar.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-polar/polar.png'" alt="A polar radial lollipop chart plotting Speed (85), Scale (64), Security (92) and Cost (52)" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-polar.html">Polar lollipop</a></h3>
<p>Radial polar and lollipop charts.</p>
<ul class="ex-shows-short"><li>Radial spokes positioned around 360 degrees</li><li>Lollipop markers scaled by spoke value</li><li>Cross-spoke Relation chord</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-polar.html#view=polar" target="_self">Readiness polar chart</a></p>
<div class="ex-links"><a href="./strat-polar.html">Open<span class="visually-hidden"> (Polar lollipop)</span></a><a href="/umlimator/examples/types/strat-polar.pdf" target="_self">PDF<span class="visually-hidden"> (Polar lollipop)</span></a><a href="/umlimator/examples/types/strat-polar.json" target="_self">Model<span class="visually-hidden"> (Polar lollipop)</span></a></div>
</article>
</div>

## Strategy, Product & Frameworks {#strategy-product-frameworks}

Wardley maps, 2x2 quadrants, user journeys, user story maps, causal loops, Venn diagrams, pyramids and conversion funnels (plus the backward-compatible [Loop / Venn / Pyramid alias](./strat-loop-venn-pyramid.md)).

<div class="ex-grid">
<article class="ex-card" id="type-strat-wardley">
<a class="ex-still" href="./strat-wardley.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-wardley/wardley.png'" alt="A Wardley map tracing Shopper need through Storefront, Shop API (with inertia) and Cloud Compute" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-wardley.html">Wardley map</a></h3>
<p>Value-chain visibility vs evolution maps with inertia and evolution arrows.</p>
<ul class="ex-shows-short"><li>Genesis -&gt; Custom -&gt; Product -&gt; Commodity horizontal evolution axis</li><li>Vertical visibility axis from UserNeed down to utility Compute</li><li>Inertia bar on Shop API and value-chain dependency lines</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-wardley.html#view=wardley" target="_self">Bookshop Wardley map</a></p>
<div class="ex-links"><a href="./strat-wardley.html">Open<span class="visually-hidden"> (Wardley map)</span></a><a href="/umlimator/examples/types/strat-wardley.pdf" target="_self">PDF<span class="visually-hidden"> (Wardley map)</span></a><a href="/umlimator/examples/types/strat-wardley.json" target="_self">Model<span class="visually-hidden"> (Wardley map)</span></a></div>
</article>
<article class="ex-card" id="type-strat-quadrant">
<a class="ex-still" href="./strat-quadrant.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-quadrant/quadrant.png'" alt="A 2x2 quadrant matrix plotting Platform Core, Legacy Batch and AI Search on Impact vs Urgency axes" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-quadrant.html">Quadrant matrix</a></h3>
<p>2x2 strategic quadrant matrices with item sizing and movement arrows.</p>
<ul class="ex-shows-short"><li>Four labeled quadrants with normalized [0..1] x/y coordinates</li><li>Sized items and strategic Move arrow</li><li>Custom Impact and Urgency axis labels</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-quadrant.html#view=quadrant" target="_self">Prioritization matrix</a></p>
<div class="ex-links"><a href="./strat-quadrant.html">Open<span class="visually-hidden"> (Quadrant matrix)</span></a><a href="/umlimator/examples/types/strat-quadrant.pdf" target="_self">PDF<span class="visually-hidden"> (Quadrant matrix)</span></a><a href="/umlimator/examples/types/strat-quadrant.json" target="_self">Model<span class="visually-hidden"> (Quadrant matrix)</span></a></div>
</article>
<article class="ex-card" id="type-strat-journey">
<a class="ex-still" href="./strat-journey.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-journey/journey.png'" alt="A user journey map across Discovery, Checkout and Delivery showing a negative pain point at 3DS Challenge" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-journey.html">User journey</a></h3>
<p>Staged customer journeys with emotion curve and pain points.</p>
<ul class="ex-shows-short"><li>Stage columns grouping journey steps</li><li>Emotion curve plotted from -5..5 scores with painPoint highlight</li><li>Shopper actor tags and sequential Flow links</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-journey.html#view=journey" target="_self">Shopper journey map</a></p>
<div class="ex-links"><a href="./strat-journey.html">Open<span class="visually-hidden"> (User journey)</span></a><a href="/umlimator/examples/types/strat-journey.pdf" target="_self">PDF<span class="visually-hidden"> (User journey)</span></a><a href="/umlimator/examples/types/strat-journey.json" target="_self">Model<span class="visually-hidden"> (User journey)</span></a></div>
</article>
<article class="ex-card" id="type-strat-story-map">
<a class="ex-still" href="./strat-story-map.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-story-map/story-map.png'" alt="A user story map organizing Author Filter, Stripe Checkout and Saved Cards under Browse Catalog and Checkout across MVP and v1.1 releases" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-story-map.html">Story map</a></h3>
<p>Agile user story maps organized by activities, tasks and release slices.</p>
<ul class="ex-shows-short"><li>Backbone of Activities and Tasks across the top</li><li>Stories grouped into horizontal Release swimlanes (MVP, v1.1)</li><li>Story point badges and cross-story Dependency edge</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-story-map.html#view=story-map" target="_self">Backlog story map</a></p>
<div class="ex-links"><a href="./strat-story-map.html">Open<span class="visually-hidden"> (Story map)</span></a><a href="/umlimator/examples/types/strat-story-map.pdf" target="_self">PDF<span class="visually-hidden"> (Story map)</span></a><a href="/umlimator/examples/types/strat-story-map.json" target="_self">Model<span class="visually-hidden"> (Story map)</span></a></div>
</article>
<article class="ex-card" id="type-strat-causal-loop">
<a class="ex-still" href="./strat-causal-loop.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-causal-loop/causal-loop.png'" alt="A growth and capacity causal loop connecting Traffic, Signups, Support Load, Retention and Referrals with reinforcing and balancing feedback arcs" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-causal-loop.html">Causal loop</a></h3>
<p>System-dynamics causal loops and growth flywheels with polarity and delays.</p>
<ul class="ex-shows-short"><li>Orbital causal loop layout with unboxed variable labels</li><li>Reinforcing (+) and balancing (-) curved feedback arcs with polarity badges</li><li>Delay (||) marker on delayed signup-to-retention feedback and center loop badge</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-causal-loop.html#view=causal-loop" target="_self">Growth &amp; capacity causal loop</a></p>
<div class="ex-links"><a href="./strat-causal-loop.html">Open<span class="visually-hidden"> (Causal loop)</span></a><a href="/umlimator/examples/types/strat-causal-loop.pdf" target="_self">PDF<span class="visually-hidden"> (Causal loop)</span></a><a href="/umlimator/examples/types/strat-causal-loop.json" target="_self">Model<span class="visually-hidden"> (Causal loop)</span></a></div>
</article>
<article class="ex-card" id="type-strat-venn">
<a class="ex-still" href="./strat-venn.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-venn/venn.png'" alt="A three-set Venn diagram intersecting Developer Experience, Reliability &amp; Security and Cost Governance" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-venn.html">Venn diagram</a></h3>
<p>Overlapping translucent set circles for domain intersections.</p>
<ul class="ex-shows-short"><li>Overlapping translucent set circles colored with var(--um-*) tokens</li><li>Unboxed centered set labels without outer boxes</li><li>Three-way overlap geometry across Developer Experience, Reliability and Cost</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-venn.html#view=venn" target="_self">Platform engineering Venn sets</a></p>
<div class="ex-links"><a href="./strat-venn.html">Open<span class="visually-hidden"> (Venn diagram)</span></a><a href="/umlimator/examples/types/strat-venn.pdf" target="_self">PDF<span class="visually-hidden"> (Venn diagram)</span></a><a href="/umlimator/examples/types/strat-venn.json" target="_self">Model<span class="visually-hidden"> (Venn diagram)</span></a></div>
</article>
<article class="ex-card" id="type-strat-pyramid">
<a class="ex-still" href="./strat-pyramid.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-pyramid/pyramid.png'" alt="A four-tier reliability engineering pyramid from Monitoring, SLOs &amp; Telemetry up to Product Innovation" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-pyramid.html">Pyramid diagram</a></h3>
<p>Stacked hierarchy and maturity pyramids with percentage tiers.</p>
<ul class="ex-shows-short"><li>Stacked trapezoid pyramid tiers expanding from apex to base</li><li>Inline tier labels and percentages with side leader callout on narrow apex</li><li>Ordered hierarchy from Monitoring &amp; Telemetry to Product Innovation</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-pyramid.html#view=pyramid" target="_self">Reliability engineering hierarchy</a></p>
<div class="ex-links"><a href="./strat-pyramid.html">Open<span class="visually-hidden"> (Pyramid diagram)</span></a><a href="/umlimator/examples/types/strat-pyramid.pdf" target="_self">PDF<span class="visually-hidden"> (Pyramid diagram)</span></a><a href="/umlimator/examples/types/strat-pyramid.json" target="_self">Model<span class="visually-hidden"> (Pyramid diagram)</span></a></div>
</article>
<article class="ex-card" id="type-strat-funnel">
<a class="ex-still" href="./strat-funnel.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/strat-funnel/funnel.png'" alt="A five-stage checkout conversion funnel from Storefront Visits (100%) down to Paid Orders (11%) with drop-off rates" loading="lazy" width="640" height="320"></a>
<h3><a href="./strat-funnel.html">Conversion funnel</a></h3>
<p>Inverted conversion funnels with stage values and drop-off percentages.</p>
<ul class="ex-shows-short"><li>Inverted trapezoid funnel stages narrowing from Visits to Paid Orders</li><li>Stage conversion percentage labels inside each tier</li><li>Automatic stage-to-stage drop-off conversion pills between funnel necks</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/strat-funnel.html#view=funnel" target="_self">Bookshop checkout funnel</a></p>
<div class="ex-links"><a href="./strat-funnel.html">Open<span class="visually-hidden"> (Conversion funnel)</span></a><a href="/umlimator/examples/types/strat-funnel.pdf" target="_self">PDF<span class="visually-hidden"> (Conversion funnel)</span></a><a href="/umlimator/examples/types/strat-funnel.json" target="_self">Model<span class="visually-hidden"> (Conversion funnel)</span></a></div>
</article>
</div>

## Organization, Thinking & Editorial {#organization-thinking-editorial}

Org charts, N-ary balanced trees, nested concentric scopes, mindmaps, editorial timelines, Ishikawa fishbone diagrams and freeform whiteboards.

<div class="ex-grid">
<article class="ex-card" id="type-org-chart">
<a class="ex-still" href="./org-chart.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/org-chart/org-chart.png'" alt="An org chart rooted at CEO Ada Lovelace with Chief of Staff assistant, VP Engineering, Platform Team and dotted-line Security Lead" loading="lazy" width="640" height="320"></a>
<h3><a href="./org-chart.html">Org chart</a></h3>
<p>Reporting hierarchies, assistant roles, dotted lines and unit boxes.</p>
<ul class="ex-shows-short"><li>Solid reporting hierarchy from CEO down to units</li><li>Assistant flag positioning Chief of Staff off the main spine</li><li>Dotted advisory line from Security Lead</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/org-chart.html#view=org-chart" target="_self">Engineering org chart</a></p>
<div class="ex-links"><a href="./org-chart.html">Open<span class="visually-hidden"> (Org chart)</span></a><a href="/umlimator/examples/types/org-chart.pdf" target="_self">PDF<span class="visually-hidden"> (Org chart)</span></a><a href="/umlimator/examples/types/org-chart.json" target="_self">Model<span class="visually-hidden"> (Org chart)</span></a></div>
</article>
<article class="ex-card" id="type-org-tree">
<a class="ex-still" href="./org-tree.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/org-tree/org-tree.png'" alt="A balanced N-ary tree rooted at Platform branching to Core (Model, Registry), Layout and Packs" loading="lazy" width="640" height="320"></a>
<h3><a href="./org-tree.html">Balanced tree</a></h3>
<p>N-ary balanced hierarchies for taxonomies and command trees.</p>
<ul class="ex-shows-short"><li>Balanced multi-way branching from root Platform</li><li>Subtitles and parent-child branch connectors</li><li>Cycle-free hierarchical validation</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/org-tree.html#view=org-tree" target="_self">Platform taxonomy tree</a></p>
<div class="ex-links"><a href="./org-tree.html">Open<span class="visually-hidden"> (Balanced tree)</span></a><a href="/umlimator/examples/types/org-tree.pdf" target="_self">PDF<span class="visually-hidden"> (Balanced tree)</span></a><a href="/umlimator/examples/types/org-tree.json" target="_self">Model<span class="visually-hidden"> (Balanced tree)</span></a></div>
</article>
<article class="ex-card" id="type-org-nested">
<a class="ex-still" href="./org-nested.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/org-nested/org-nested.png'" alt="Nested concentric scopes showing Global Cloud enclosing EU Cluster with Ingress and Worker members" loading="lazy" width="640" height="320"></a>
<h3><a href="./org-nested.html">Nested scopes</a></h3>
<p>Concentric containment scopes for tenancy, regions and clusters.</p>
<ul class="ex-shows-short"><li>Concentric nested scope rings/boxes colored by tone</li><li>Members placed inside the innermost scope and linked</li><li>Cycle-checked parent containment hierarchy</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/org-nested.html#view=org-nested" target="_self">Concentric scopes</a></p>
<div class="ex-links"><a href="./org-nested.html">Open<span class="visually-hidden"> (Nested scopes)</span></a><a href="/umlimator/examples/types/org-nested.pdf" target="_self">PDF<span class="visually-hidden"> (Nested scopes)</span></a><a href="/umlimator/examples/types/org-nested.json" target="_self">Model<span class="visually-hidden"> (Nested scopes)</span></a></div>
</article>
<article class="ex-card" id="type-mindmap">
<a class="ex-still" href="./mindmap.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/mindmap/plan.png'" alt="A mindmap of opening a bookshop: the root in the middle, Catalogue, Website and Staff on the right and Launch, Warehouse, Legal and money and Hosting on the left, each branch in its own colour and joined by curves, a long topic cut with an ellipsis, a branch four levels deep and Launch marked as opening launch day's own mindmap" loading="lazy" width="640" height="320"></a>
<h3><a href="./mindmap.html">Mindmap</a></h3>
<p>Ideas branching out from one topic.</p>
<ul class="ex-shows-short"><li>The root in the middle, in a larger, bolder box (Opening the bookshop)</li><li>Topics as rounded boxes, joined to their parents by curves, thicker from the root</li><li>Each first-level branch in its own colour, borders and curves alike, the six colours cycled (Staff takes Catalogue's)</li><li><a href="./mindmap.html#shows">7 more</a></li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/mindmap.html#view=plan" target="_self">Opening the bookshop</a>; also <a href="/umlimator/examples/types/mindmap.html#view=launch-day" target="_self">Launch day</a></p>
<div class="ex-links"><a href="./mindmap.html">Open<span class="visually-hidden"> (Mindmap)</span></a><a href="/umlimator/examples/types/mindmap.pdf" target="_self">PDF<span class="visually-hidden"> (Mindmap)</span></a><a href="/umlimator/examples/types/mindmap.json" target="_self">Model<span class="visually-hidden"> (Mindmap)</span></a></div>
</article>
<article class="ex-card" id="type-ed-timeline">
<a class="ex-still" href="./ed-timeline.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ed-timeline/timeline.png'" alt="An editorial timeline tracking Core Alpha, Enterprise Beta and v3 GA Release" loading="lazy" width="640" height="320"></a>
<h3><a href="./ed-timeline.html">Timeline</a></h3>
<p>Chronological editorial timelines with eras and milestones.</p>
<ul class="ex-shows-short"><li>Chronologically sorted Eras and Milestones with dates</li><li>Forward-validated causal Follows links</li><li>Parseable ISO-8601 date labels on each milestone</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ed-timeline.html#view=timeline" target="_self">Platform roadmap</a></p>
<div class="ex-links"><a href="./ed-timeline.html">Open<span class="visually-hidden"> (Timeline)</span></a><a href="/umlimator/examples/types/ed-timeline.pdf" target="_self">PDF<span class="visually-hidden"> (Timeline)</span></a><a href="/umlimator/examples/types/ed-timeline.json" target="_self">Model<span class="visually-hidden"> (Timeline)</span></a></div>
</article>
<article class="ex-card" id="type-ed-fishbone">
<a class="ex-still" href="./ed-fishbone.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ed-fishbone/fishbone.png'" alt="An Ishikawa fishbone diagram analyzing P95 Latency Spike across Machine, Method and Data causes" loading="lazy" width="640" height="320"></a>
<h3><a href="./ed-fishbone.html">Fishbone</a></h3>
<p>Ishikawa cause-and-effect root-cause analysis diagrams.</p>
<ul class="ex-shows-short"><li>Central spine leading into the Effect head</li><li>Angled Category ribs holding specific Causes</li><li>Cycle-free root-cause validation</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ed-fishbone.html#view=fishbone" target="_self">Latency root-cause analysis</a></p>
<div class="ex-links"><a href="./ed-fishbone.html">Open<span class="visually-hidden"> (Fishbone)</span></a><a href="/umlimator/examples/types/ed-fishbone.pdf" target="_self">PDF<span class="visually-hidden"> (Fishbone)</span></a><a href="/umlimator/examples/types/ed-fishbone.json" target="_self">Model<span class="visually-hidden"> (Fishbone)</span></a></div>
</article>
<article class="ex-card" id="type-ed-freeform">
<a class="ex-still" href="./ed-freeform.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/ed-freeform/freeform.png'" alt="A freeform whiteboard showing Checkout Workshop frame, an amber Async Stock Hold sticky and ADR-014 Adopted card" loading="lazy" width="640" height="320"></a>
<h3><a href="./ed-freeform.html">Freeform whiteboard</a></h3>
<p>Spatial whiteboards with frames, sticky notes and cards.</p>
<ul class="ex-shows-short"><li>Author-positioned Frame, Sticky and Card elements via x/y/w/h</li><li>Toned sticky note and freeform connector</li><li>Containment of Sticky and Card inside Checkout Workshop frame</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/ed-freeform.html#view=freeform" target="_self">Architecture whiteboard</a></p>
<div class="ex-links"><a href="./ed-freeform.html">Open<span class="visually-hidden"> (Freeform whiteboard)</span></a><a href="/umlimator/examples/types/ed-freeform.pdf" target="_self">PDF<span class="visually-hidden"> (Freeform whiteboard)</span></a><a href="/umlimator/examples/types/ed-freeform.json" target="_self">Model<span class="visually-hidden"> (Freeform whiteboard)</span></a></div>
</article>
</div>

## Code, Protocols & Hardware {#code-protocols-hardware}

Software Code (git commit graphs, module dependency graphs) and Hardware & Protocols (packet bitfields, WaveDrom timing waveforms, WireViz cable harnesses).

### Software Code

<div class="ex-grid">
<article class="ex-card" id="type-tech-git-graph">
<a class="ex-still" href="./tech-git-graph.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/tech-git-graph/git-graph.png'" alt="A git commit graph across main and feat/packs branches with v0.1 and v1.0 tags and a merge commit" loading="lazy" width="640" height="320"></a>
<h3><a href="./tech-git-graph.html">Git graph</a></h3>
<p>Branching commit DAGs with branch lanes, tags and merges.</p>
<ul class="ex-shows-short"><li>Parallel branch lanes for main and feat/packs</li><li>Tagged commits (v0.1, v1.0) and multi-parent merge edge</li><li>Acyclic commit DAG validation</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/tech-git-graph.html#view=git-graph" target="_self">Release git graph</a></p>
<div class="ex-links"><a href="./tech-git-graph.html">Open<span class="visually-hidden"> (Git graph)</span></a><a href="/umlimator/examples/types/tech-git-graph.pdf" target="_self">PDF<span class="visually-hidden"> (Git graph)</span></a><a href="/umlimator/examples/types/tech-git-graph.json" target="_self">Model<span class="visually-hidden"> (Git graph)</span></a></div>
</article>
<article class="ex-card" id="type-tech-dependency">
<a class="ex-still" href="./tech-dependency.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/tech-dependency/dependency.png'" alt="A module dependency graph from app/cli through core/layout and core/render into core/model" loading="lazy" width="640" height="320"></a>
<h3><a href="./tech-dependency.html">Dependency graph</a></h3>
<p>Layered module dependency graphs with cycle and hotspot detection.</p>
<ul class="ex-shows-short"><li>Package and Module nodes grouped by architectural layer</li><li>Directed Imports edges with acyclic and fan-in checks</li><li>Top-down layering from app through engine to core</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/tech-dependency.html#view=dependency" target="_self">Module dependencies</a></p>
<div class="ex-links"><a href="./tech-dependency.html">Open<span class="visually-hidden"> (Dependency graph)</span></a><a href="/umlimator/examples/types/tech-dependency.pdf" target="_self">PDF<span class="visually-hidden"> (Dependency graph)</span></a><a href="/umlimator/examples/types/tech-dependency.json" target="_self">Model<span class="visually-hidden"> (Dependency graph)</span></a></div>
</article>
</div>

### Hardware & Protocols

<div class="ex-grid">
<article class="ex-card" id="type-tech-packet">
<a class="ex-still" href="./tech-packet.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/tech-packet/packet.png'" alt="A 32-bit packet header diagram showing Version, IHL, DSCP, Total Length, Identification and Flags + Offset" loading="lazy" width="640" height="320"></a>
<h3><a href="./tech-packet.html">Packet bitfield</a></h3>
<p>Network protocol headers laid out by bit offset and width.</p>
<ul class="ex-shows-short"><li>32-bit-wide rows ruled with bit offset ticks</li><li>Non-overlapping fields sized proportionally to bit width</li><li>FieldRef link relating IHL to Total Length</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/tech-packet.html#view=packet" target="_self">32-bit packet header</a></p>
<div class="ex-links"><a href="./tech-packet.html">Open<span class="visually-hidden"> (Packet bitfield)</span></a><a href="/umlimator/examples/types/tech-packet.pdf" target="_self">PDF<span class="visually-hidden"> (Packet bitfield)</span></a><a href="/umlimator/examples/types/tech-packet.json" target="_self">Model<span class="visually-hidden"> (Packet bitfield)</span></a></div>
</article>
<article class="ex-card" id="type-tech-wavedrom">
<a class="ex-still" href="./tech-wavedrom.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/tech-wavedrom/wavedrom.png'" alt="A digital timing waveform showing clk, valid, ready and data bus segments HDR and PAY" loading="lazy" width="640" height="320"></a>
<h3><a href="./tech-wavedrom.html">Digital waveform</a></h3>
<p>WaveDrom digital timing waveforms with clock, signals and trigger edges.</p>
<ul class="ex-shows-short"><li>Clock (p), binary (0/1), high-Z/unknown (x) and data (=) waveform tracks</li><li>Labeled data segments and cross-signal timing trigger edge</li><li>Validated WaveDrom token strings</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/tech-wavedrom.html#view=wavedrom" target="_self">Handshake waveform</a></p>
<div class="ex-links"><a href="./tech-wavedrom.html">Open<span class="visually-hidden"> (Digital waveform)</span></a><a href="/umlimator/examples/types/tech-wavedrom.pdf" target="_self">PDF<span class="visually-hidden"> (Digital waveform)</span></a><a href="/umlimator/examples/types/tech-wavedrom.json" target="_self">Model<span class="visually-hidden"> (Digital waveform)</span></a></div>
</article>
<article class="ex-card" id="type-tech-wireviz">
<a class="ex-still" href="./tech-wireviz.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/tech-wireviz/wireviz.png'" alt="A WireViz harness connecting J1 Host through Shielded 24AWG cable to J2 Device" loading="lazy" width="640" height="320"></a>
<h3><a href="./tech-wireviz.html">WireViz harness</a></h3>
<p>Electrical cable harnesses, connector pinouts and color-coded wires.</p>
<ul class="ex-shows-short"><li>Pin-indexed connector blocks and multi-core cable</li><li>Validated pin-to-pin Wire links with color labels</li><li>24AWG gauge and connector gender metadata</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/tech-wireviz.html#view=wireviz" target="_self">USB harness pinout</a></p>
<div class="ex-links"><a href="./tech-wireviz.html">Open<span class="visually-hidden"> (WireViz harness)</span></a><a href="/umlimator/examples/types/tech-wireviz.pdf" target="_self">PDF<span class="visually-hidden"> (WireViz harness)</span></a><a href="/umlimator/examples/types/tech-wireviz.json" target="_self">Model<span class="visually-hidden"> (WireViz harness)</span></a></div>
</article>
</div>

## Science, Bio & 3D Technical {#science-bio-3d}

SBGN biological pathways, axonometric isometric stacks and exploded subsystem views.

<div class="ex-grid">
<article class="ex-card" id="type-sci-sbgn">
<a class="ex-still" href="./sci-sbgn.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/sci-sbgn/sbgn.png'" alt="An SBGN PD pathway inside Cytosol showing ATP consumption, Kinase catalysis and ADP production" loading="lazy" width="640" height="320"></a>
<h3><a href="./sci-sbgn.html">SBGN pathway</a></h3>
<p>Systems Biology Graphical Notation (PD/AF/ER) pathways.</p>
<ul class="ex-shows-short"><li>Compartment enclosing SBGN glyphs (SimpleChemical, Macromolecule, Process)</li><li>Consumption, Catalysis and Production arcs validated for PD mode</li><li>Distinct biochemical glyph shapes per SBGN role</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/sci-sbgn.html#view=sbgn" target="_self">SBGN PD pathway</a></p>
<div class="ex-links"><a href="./sci-sbgn.html">Open<span class="visually-hidden"> (SBGN pathway)</span></a><a href="/umlimator/examples/types/sci-sbgn.pdf" target="_self">PDF<span class="visually-hidden"> (SBGN pathway)</span></a><a href="/umlimator/examples/types/sci-sbgn.json" target="_self">Model<span class="visually-hidden"> (SBGN pathway)</span></a></div>
</article>
<article class="ex-card" id="type-sci-axonometric">
<a class="ex-still" href="./sci-axonometric.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/sci-axonometric/axonometric.png'" alt="An axonometric isometric stack layering Edge Ingress, Service Mesh and Storage Tier" loading="lazy" width="640" height="320"></a>
<h3><a href="./sci-axonometric.html">Axonometric stack</a></h3>
<p>Isometric / axonometric multi-tier architecture stacks.</p>
<ul class="ex-shows-short"><li>Isometric slabs stacked by tier elevation</li><li>Vertical inter-tier links</li><li>Numeric tier validation across Layer and Block elements</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/sci-axonometric.html#view=axonometric" target="_self">Isometric platform stack</a></p>
<div class="ex-links"><a href="./sci-axonometric.html">Open<span class="visually-hidden"> (Axonometric stack)</span></a><a href="/umlimator/examples/types/sci-axonometric.pdf" target="_self">PDF<span class="visually-hidden"> (Axonometric stack)</span></a><a href="/umlimator/examples/types/sci-axonometric.json" target="_self">Model<span class="visually-hidden"> (Axonometric stack)</span></a></div>
</article>
<article class="ex-card" id="type-sci-exploded">
<a class="ex-still" href="./sci-exploded.html" tabindex="-1" aria-hidden="true"><img :src="'/umlimator/examples/types/stills/sci-exploded/exploded.png'" alt="An exploded subsystem view separating Hub Housing, Seal Gasket, Copper Rotor and Endcap" loading="lazy" width="640" height="320"></a>
<h3><a href="./sci-exploded.html">Exploded view</a></h3>
<p>Exploded mechanical or hardware subsystem assemblies.</p>
<ul class="ex-shows-short"><li>Assembly and Part slabs spaced by numeric explosion offset</li><li>ExplodeAxis alignment lines and Fastener callout</li><li>Ordered subsystem separation along the assembly axis</li></ul>
<p class="ex-views">Opens on <a href="/umlimator/examples/types/sci-exploded.html#view=exploded" target="_self">Exploded motor assembly</a></p>
<div class="ex-links"><a href="./sci-exploded.html">Open<span class="visually-hidden"> (Exploded view)</span></a><a href="/umlimator/examples/types/sci-exploded.pdf" target="_self">PDF<span class="visually-hidden"> (Exploded view)</span></a><a href="/umlimator/examples/types/sci-exploded.json" target="_self">Model<span class="visually-hidden"> (Exploded view)</span></a></div>
</article>
</div>
