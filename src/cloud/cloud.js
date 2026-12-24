import { everyOwn, registerDiagramType, countOf } from '../core/registry.js';
import { esc, fit, textW, widest, wrap2, wrapLines } from '../core/text.js';
import { SHAPE, r2 } from '../draw/shapes.js';
import { brLines } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';
import { boxHead, ownersOn, readingOrder } from '../uml/owners.js';
import { isGone, usedIds, jsonText, labelOr } from '../core/model.js';

/* ---------- the cloud architecture family: aws, gcp and azure (work package 4a.6, notes/milestone-4a.md §5) ----------
   Groups (a project, a region, a VPC, a subnet…) as stage 2's boxes, nested by parent to any depth as the deployment type
   nests its targets; services on a card of the family's own: the vendor's icon at 32 px on the logo tile maps draw, the label
   and under it the service's full name; lines with an open arrow. Laid out by layoutTyped from the host's ranking, repair and
   reroute off (§11). The icons come from the host's `icons` table, keyed `<pack>/<id>` (§4.5): the module never fetches one,
   draws it only through <image> from a data URL, scaled with meet, never clipped, filtered, masked, faded or transformed (S6);
   with none a 24 px outlined square, the glyph. A picture that draws a Google icon draws Google's legal line under it, inside
   its bounds, and its legend and describe() end with it (S9); AWS's trademark line the same, wherever an AWS icon is drawn
   (AWS's acceptance of 14 Nov 2026, work package 4a.8). AWS is registered since AWS accepted (CLOUD_AWS, decision 1, §4.7).
   The build drops this file's exports, so no public surface carries the definitions. Ships in lib/umlimator-all.js only. */

const CLOUD_AWS = true;
// Google's legal line, as icons/packs.json's gcp row holds it (tests/cloud.test.mjs keeps the two equal)
const GCP_LEGAL = 'Google Cloud and the Google Cloud logo are trademarks of Google LLC.';
// AWS's trademark line, as icons/packs.json's aws row holds it (the same test keeps the two equal)
const AWS_LEGAL = 'Amazon Web Services, AWS and the AWS service icons shown are trademarks of Amazon.com, Inc. or its affiliates.';

const CL_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x), CL_ARR = x => (Array.isArray(x) ? x : []);
const CL_HAS = x => x != null && x !== '';
const clName = x => String(labelOr(x.label, x.id)); // a label "" by its id, as a map's card (audit 34)
const clProps = x => (CL_OBJ(x.props) ? x.props : {});
const clPlural = (k, w) => countOf(k, w);

/* ---- the three families (model.md rows 26 to 28, §5.5): group kinds, where each may sit, the dashed ones ---- */
const CL_FAM = {
  aws: { title: 'an AWS diagram', legal: AWS_LEGAL, group: 'aws.Group', key: 'groupType', items: { 'aws.Service': 'Service', 'aws.Resource': 'Resource' }, line: ['aws.Connection', 'Connection'],
    kinds: { cloud: 'Cloud', account: 'Account', region: 'Region', 'availability-zone': 'Availability zone', vpc: 'VPC', 'public-subnet': 'Public subnet', 'private-subnet': 'Private subnet', 'security-group': 'Security group', generic: 'Group' },
    sits: { cloud: [], account: ['cloud', 'account'], region: ['cloud', 'account'], vpc: ['region'], 'availability-zone': ['vpc', 'region'], 'public-subnet': ['availability-zone', 'vpc'],
      'private-subnet': ['availability-zone', 'vpc'], 'security-group': ['public-subnet', 'private-subnet', 'vpc'] } },
  gcp: { title: 'a Google Cloud diagram', legal: GCP_LEGAL, group: 'gcp.Zone', key: 'zoneType', items: { 'gcp.Product': 'Product' }, user: 'gcp.User', line: ['gcp.Path', 'Path'],
    kinds: { project: 'Project', region: 'Region', zone: 'Zone', network: 'Network', subnetwork: 'Subnetwork', generic: 'Group' },
    sits: { project: [], region: ['project'], network: ['project', 'region'], subnetwork: ['network'], zone: ['region', 'subnetwork'] } },
  azure: { title: 'an Azure diagram', group: 'azure.Group', key: 'groupType', items: { 'azure.Service': 'Service' }, line: ['azure.Connector', 'Connector'],
    kinds: { subscription: 'Subscription', 'resource-group': 'Resource group', region: 'Region', 'virtual-network': 'Virtual network', subnet: 'Subnet', generic: 'Group' },
    sits: { subscription: [], 'resource-group': ['subscription'], region: ['subscription', 'resource-group'], 'virtual-network': ['region', 'resource-group'], subnet: ['virtual-network'] } },
};
const CL_DASHED = ['region', 'availability-zone', 'zone'];
const clKindOf = (F, x) => { const k = clProps(x)[F.key]; return typeof k === 'string' && Object.hasOwn(F.kinds, k) ? k : null; };
const clKindWord = (F, x) => { const k = clKindOf(F, x); return k ? F.kinds[k] : 'Group'; };
const clU = (F, x) => F.user != null && x.type === F.user; // aws and azure have no user: a node with no type is not one
const clWord = (F, x) => (x.type === F.group ? clKindWord(F, x) : Object.hasOwn(F.items, x.type) ? F.items[x.type] : clU(F, x) ? 'User' : String(x.type ?? '').split('.').pop() || 'Element'); // no type: a card all the same
const clA = w => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`; // "an Account group", "a VPC group"
const clThe = w => `the ${w === w.toUpperCase() ? w : w.toLowerCase()}`; // "the VPC", "the resource group"

// the full names an id does not spell, as icons/packs.json's names hold them (tests/cloud.test.mjs keeps the two equal): read
// with no pack fetched too, so a picture says "Pub/Sub" with or without it (audit 25)
const CL_NAMES = { __proto__: null, 'gcp/Pub-Sub': 'Pub/Sub', 'aws/Amazon-VPC_NAT-Gateway': 'Amazon VPC NAT Gateway' };
// a node's icon (S6, S8): its id, the table's entry for it (a data URL only, never markup) and the full name, from the table,
// else CL_NAMES, else the id with hyphens and underscores as spaces; null with no props.icon
function clIcon(F, D, n) {
  const id = clProps(n).icon; if (typeof id !== 'string' || !id) return null;
  const T = CL_OBJ(D && D.icons) ? D.icons : {}, k = F.pack + '/' + id;
  let ev; try { ev = Object.hasOwn(T, k) ? T[k] : undefined; } catch {}
  const e = CL_OBJ(ev) ? ev : {};
  const m = typeof e.src === 'string' ? /^([^;,]*[;,])([\s\S]*)$/.exec(e.src) : null;
  const head = m ? m[1].replace(/[\t\n\r]/g, '').replace(/^[\0- ]+/, '') : '';
  const src = /^data:image\/[\w.+-]+[;,]$/i.test(head) ? head + m[2] : null;
  return { id, src, dark: e.dark === true, name: CL_HAS(e.name) ? String(e.name) : CL_NAMES[k] || id.split(/[-_\s]+/).filter(Boolean).join(' ') };
}
// the host gave this family's pack: its legal entry or any icon of it (icon-missing reads only then)
const clGiven = (F, D) => CL_OBJ(D && D.icons) && Object.keys(D.icons).some(k => k.startsWith(F.pack + '/'));

/* ---- the service card (§5.2): the icon on its tile, the label (13 px, two lines of 180 px), the full name under it ---- */
const CLD = { pad: 12, icon: 32, gap: 10, label: 13, llh: 16, name: 11, nlh: 14, text: 180, minW: 180, maxW: 280, minH: 56 }, CL_TILE = CLD.icon * 34 / 28; // svgOf's tile rule
// a text the author broke (a Mermaid <br>): a line each where they broke it, never one line with a space (audit 23)
const clWrap = (s, px) => { s = String(s ?? ''); const ls = brLines(s); return ls.length > 1 ? ls : textW(s, px) <= CLD.text ? [s] : wrap2(s, px, CLD.text, true) || [fit(s, px, CLD.text, true)]; };
const clText = (x, y, t, px, wt, fill, cls, more = '', anchor = 'start') => `<text x="${r2(x)}" y="${r2(y)}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`} class="${cls}"${more} fill="${fill}" style="font:${wt} ${px}px var(--um-sans, sans-serif)">${esc(t)}</text>`;
function clParts(n) {
  const label = clWrap(n.label, CLD.label), name = CL_HAS(n.name) && n.name !== n.label ? clWrap(n.name, CLD.name) : [], left = CLD.pad + CL_TILE + CLD.gap;
  const tw = Math.max(widest(label, t => textW(t, CLD.label)), widest(name, t => textW(t, CLD.name))), text = label.length * CLD.llh + (name.length ? 2 + name.length * CLD.nlh : 0);
  return { label, name, left, text, w: Math.ceil(Math.min(CLD.maxW, Math.max(CLD.minW, left + tw + CLD.pad))), h: Math.max(CLD.minH, Math.ceil(text + 20)) };
}
/* ---- a card's mark where there is no icon to draw (no pack fetched, or none for this service): a plain glyph of the service's
   kind, drawn by this library in the line colour, in the 24 px the empty square took: a cylinder for a database, drawers for
   storage, a chip for compute, a globe for networking, an envelope for messaging, a shield for security, a chart for
   monitoring, a person for users, a cube for anything else. No vendor's artwork or mark. The kind is read from the words of
   the service's id (its name or label where it has none); the first kind one of them names, in this order ---- */
const CL_KINDS = [
  ['people', /^(users?|clients?|customers?|people|person|visitors?)$/],
  ['database', /^(rds|sql|databases?|db|dynamodb|aurora|cosmos|spanner|bigtable|firestore|redshift|bigquery|synapse|cache|redis|memorystore|elasticache|datastore|documentdb|neptune)$/],
  ['storage', /^(storage|s3|buckets?|blobs?|disks?|ebs|efs|files|filestore|backup|archive|glacier)$/],
  ['messaging', /^(queues?|sqs|sns|pub|sub|pubsub|bus|events?|eventbridge|kinesis|streams?|email|ses|notifications?|mq|messaging|kafka)$/],
  ['network', /^(vpc|route|dns|cdn|cloudfront|load|balanc\w*|gateway|door|network\w*|nat|vpn|interconnect|endpoints?|firewall|peering|subnet)$/],
  ['security', /^(iam|identity|keys?|vaults?|kms|secrets?|cognito|shield|waf|certificates?|guard|guardduty|security|directory|armor)$/],
  ['monitoring', /^(cloudwatch|watch|monitor\w*|logging|logs|trac\w+|insights|metrics|analytics|observability|xray)$/],
  ['compute', /^(ec2|compute|lambda|functions?|run|containers?|kubernetes|eks|gke|aks|ecs|fargate|apps?|vms?|machines?|batch|engine|instances?)$/],
];
const CL_GLYPH = { __proto__: null,
  people: 'M12 4.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7zM5 20c0-3.6 3.1-6 7-6s7 2.4 7 6',
  database: 'M4 6.5C4 4.6 7.6 3 12 3s8 1.6 8 3.5v11c0 1.9-3.6 3.5-8 3.5s-8-1.6-8-3.5zM4 6.5C4 8.4 7.6 10 12 10s8-1.6 8-3.5M4 12c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5',
  storage: 'M4 4h16v5H4zM4 9.5h16v5H4zM4 15h16v5H4zM7 6.5h2.5M7 12h2.5M7 17.5h2.5',
  messaging: 'M3.5 6h17v12h-17zM3.5 6.5l8.5 6.5l8.5-6.5',
  network: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3c-3.2 2.6-3.2 15.4 0 18M12 3c3.2 2.6 3.2 15.4 0 18',
  security: 'M12 3l7.5 3v5.5c0 4.5-3 8-7.5 9.5c-4.5-1.5-7.5-5-7.5-9.5V6zM8.8 12l2.2 2.2l4.2-4.4',
  monitoring: 'M4 4v16h16M7 15l3.5-4l3 2.5L19 7',
  compute: 'M7 7h10v10H7zM10 10h4v4h-4zM9.5 4v3M14.5 4v3M9.5 17v3M14.5 17v3M4 9.5h3M4 14.5h3M17 9.5h3M17 14.5h3',
  service: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5l8-4.5M12 12v9' };
const clKind = n => { const ws = String(n.iconId ?? n.name ?? n.label ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  for (const [k, re] of CL_KINDS) if (ws.some(w => re.test(w))) return k;
  return 'service'; };
const clNodeG = (n, cls, body) => `<g class="node ${cls}" data-id="${esc(n.id)}" data-shape="${cls}" tabindex="-1" role="img" aria-label="${esc(n.aria || n.label || n.id)}">${body}</g>`;
SHAPE['cloud-card'] = {
  size: n => { const p = clParts(n); return { w: p.w, h: p.h }; },
  out: SHAPE.box.out, face: SHAPE.box.face, inset: SHAPE.box.inset,
  draw(n) {
    const P = clParts(n), o = SHAPE.box.out(n), tx = n.x + CLD.pad, ty = n.y + (n.h - CL_TILE) / 2, max = n.w - P.left - CLD.pad, x = n.x + P.left, I = n.img;
    // the icon unmodified, scaled only (S6); the glyph risks.md §6 asks for where the table has none: one of its service's kind (clKind)
    const mark = I ? `<rect x="${r2(tx)}" y="${r2(ty)}" width="${r2(CL_TILE)}" height="${r2(CL_TILE)}" rx="${CLD.icon / 4}" class="n-logo${I.dark ? ' dark' : ''}"/><image class="cl-icon" href="${esc(I.src)}" x="${r2(tx + CLD.icon * 3 / 28)}" y="${r2(ty + CLD.icon * 3 / 28)}" width="${CLD.icon}" height="${CLD.icon}" preserveAspectRatio="xMidYMid meet"/>`
      : `<g class="cl-glyph" fill="none" stroke="var(--um-muted)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" data-kind="${clKind(n)}" transform="translate(${r2(tx + (CL_TILE - 24) / 2)} ${r2(n.y + (n.h - 24) / 2)})"><path d="${CL_GLYPH[clKind(n)]}"/></g>`;
    let y = n.y + (n.h - P.text) / 2; const t = [];
    P.label.forEach((s, i) => { t.push(clText(x, y + 12.5, fit(s, CLD.label, max, true), CLD.label, 600, 'var(--um-text)', 'c-name', i ? '' : ` data-o="${esc(n.id)}"`)); y += CLD.llh; });
    if (P.name.length) y += 2;
    P.name.forEach(s => { t.push(clText(x, y + 10.5, fit(s, CLD.name, max, true), CLD.name, 400, 'var(--um-muted)', 'c-st cl-name')); y += CLD.nlh; });
    return clNodeG(n, 'cloud-card', `<path d="${o}" class="n-mask"/><path d="${o}" class="n-body" fill="var(--um-stage-bg)" stroke="var(--um-muted)"/>${mark}<path d="M${r2(n.x + 12)} ${r2(n.y + 3)}H${r2(n.x + n.w - 12)}" class="n-det n-accent" stroke="var(--um-muted)" stroke-opacity="0.45"/><g class="c-head">${t.join('')}</g>`);
  },
};
// a group (§5.3): open, stage 2's box titled "<label> [<kind>]", dashed by kind; closed (holding nothing shown), a card of that title.
// A title the author broke: a line each, 16 px apart, the card taller and the box's header room grown for them (titleLh, audit 23)
const clDash = d => (d ? ' stroke-dasharray="6 4"' : '');
// a closed group's title, "name [Kind]" at 12 px: a line wider than the card's most is on two rows of about one width where
// two hold it, and on as many rows as it takes where they do not (it was cut to the card, then to two rows)
const clTitle = t => brLines(t).flatMap(l => { const max = CLD.maxW - 24; if (textW(l, 12) <= max) return [l];
  const two = wrap2(l, 12, max, true); return two && two.every(r => textW(r, 12) <= max) && two.join(' ') === l ? two : wrapLines(l, 12, max).map(r => r[0]); });
SHAPE['cloud-group'] = {
  size: n => { const ls = clTitle(n.title); return { w: Math.ceil(Math.min(CLD.maxW, Math.max(120, widest(ls, l => textW(l, 12) + 24)))), h: 44 + (ls.length - 1) * 16 }; },
  out: SHAPE.box.out, face: SHAPE.box.face, inset: SHAPE.box.inset,
  draw: n => { const o = SHAPE.box.out(n);
    return clNodeG(n, 'cloud-group', `<path d="${o}" class="n-mask"/><path d="${o}" class="n-body" fill="var(--um-stage-bg)" stroke="var(--um-muted)"${clDash(n.dashed)}/>`
      + `<g class="c-head">${clTitle(n.title).map((l, i, a) => clText(n.x + n.w / 2, n.y + n.h / 2 + 4 + (i - (a.length - 1) / 2) * 16, fit(l, 12, n.w - 24), 12, 600, 'var(--um-text)', 'c-name', ` data-o="${esc(n.id)}"`, 'middle')).join('')}</g><path d="M${r2(n.x + 12)} ${r2(n.y + 4)}H${r2(n.x + n.w - 12)}" class="n-det n-accent" stroke="var(--um-muted)" stroke-opacity="0.5"/>`); },
  // an open group's title, at 12 px. The layout makes a box as wide as its title measured at 11 px, so a box no wider than
  // that cut the title ("Database security group [Security gro..."): such a title is drawn at the 11 px it was given room for
  frame: f => { const ls = brLines(f.title ?? f.label ?? f.id), px = ls.every(l => textW(l, 12) <= f.w - 24) ? 12 : 11;
    return `<rect class="family-box" x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="6" fill="none" stroke="var(--um-muted)"${clDash(f.dashed)}/>`
      + ls.map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="var(--um-text)" style="font:600 ${px}px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, px, f.w - 24))}</text>`).join(''); },
  titleLh: 16,
};
// a user (gcp.User): the map's person, no icon, its name under the head
SHAPE['cloud-user'] = {
  size: n => { const L = clWrap(n.label, CLD.label); return { w: Math.ceil(Math.min(240, Math.max(120, widest(L, t => textW(t, CLD.label) + 28)))), h: Math.max(CLD.minH, 40 + L.length * CLD.llh) }; },
  out: (n, d) => SHAPE.person.out(n, d), face: n => SHAPE.person.face(n), inset: (n, s, t) => SHAPE.person.inset(n, s, t),
  draw: n => { const o = SHAPE.person.out(n), L = clWrap(n.label, CLD.label); let y = n.y + 30; const t = [];
    L.forEach((s, i) => { t.push(clText(n.x + n.w / 2, y + 12.5, fit(s, CLD.label, n.w - 24, true), CLD.label, 600, 'var(--um-text)', 'c-name', i ? '' : ` data-o="${esc(n.id)}"`, 'middle')); y += CLD.llh; });
    return clNodeG(n, 'cloud-user', `<path d="${o}" class="n-mask"/><path d="${o}" class="n-body" fill="var(--um-stage-bg)" stroke="var(--um-muted)"/>${SHAPE.person.det(n, 'var(--um-muted)')}<g class="c-head">${t.join('')}</g>`); },
};

/* ---- the model read ---- */
const CL_AT_BY_MODEL = new WeakMap(), CL_AT_BY_VIEWS = new WeakMap(), CL_ZONE_MEMO = new WeakMap();
function clAtOf(model) {
  const at = new Map(); CL_ARR(model && model.nodes).forEach(n => { if (CL_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  return at;
}
function clNodeMap(model) {
  const ns = CL_ARR(model && model.nodes), nn = ns.length, n0 = ns[0], nMid = ns[nn >> 1], nPen = nn > 1 ? ns[nn - 2] : undefined, nLast = ns[nn - 1];
  const n0Id = n0 && n0.id, n0T = n0 && n0.type, n0P = n0 && n0.parent, n0I = n0 && CL_OBJ(n0.props) && n0.props.icon;
  const nLId = nLast && nLast.id, nLT = nLast && nLast.type, nLP = nLast && nLast.parent, nLI = nLast && CL_OBJ(nLast.props) && nLast.props.icon;
  const hit = e => e.nn === nn && e.n0 === n0 && e.nMid === nMid && e.nPen === nPen && e.nLast === nLast && e.n0Id === n0Id && e.n0T === n0T && e.n0P === n0P && e.n0I === n0I && e.nLId === nLId && e.nLT === nLT && e.nLP === nLP && e.nLI === nLI;
  const views = CL_OBJ(model) && Array.isArray(model.views) ? model.views : null;
  if (views) {
    let list = CL_AT_BY_VIEWS.get(views); if (!list) CL_AT_BY_VIEWS.set(views, list = []);
    const found = list.find(hit); if (found) return found.at;
    const at = clAtOf(model), entry = { at, nn, n0, nMid, nPen, nLast, n0Id, n0T, n0P, n0I, nLId, nLT, nLP, nLI };
    if (list.length >= 4) list.shift();
    list.push(entry); return at;
  }
  const prev = CL_OBJ(model) ? CL_AT_BY_MODEL.get(model) : null;
  if (prev && prev.nodes === ns && hit(prev)) return prev.at;
  const at = clAtOf(model);
  if (CL_OBJ(model)) CL_AT_BY_MODEL.set(model, { at, nodes: ns, nn, n0, nMid, nPen, nLast, n0Id, n0T, n0P, n0I, nLId, nLT, nLP, nLI });
  return at;
}
function clIndex(model) {
  const at = clAtOf(model);
  // the chain of owners, nearest first; a cycle (the core's error) stops it
  const chain = id => { const out = [], seen = new Set([id]); for (let p = (at.get(id) || {}).parent; p != null && at.has(p) && !seen.has(p); p = at.get(p).parent) { seen.add(p); out.push(p); } return out; };
  let tin = null, tout = null;
  const tour = () => {
    if (tin) return;
    tin = new Map(); tout = new Map();
    const kids = new Map(), roots = [];
    at.forEach((n, id) => { const p = n.parent;
      if (p != null && p !== id && at.has(p)) { let a = kids.get(p); if (!a) kids.set(p, a = []); a.push(id); }
      else if (p == null || !at.has(p)) roots.push(id); });
    let t = 0; const stN = [], stI = [];
    for (const r of roots) {
      stN.push(r); stI.push(-1);
      while (stN.length) {
        const k = stN.length - 1, u = stN[k], i = stI[k];
        if (i < 0) { tin.set(u, ++t); stI[k] = 0; continue; }
        const ks = kids.get(u);
        if (ks && i < ks.length) { stI[k] = i + 1; const c = ks[i]; if (!tin.has(c)) { stN.push(c); stI.push(-1); } }
        else { tout.set(u, t); stN.pop(); stI.pop(); }
      }
    }
  };
  const holds = (a, b) => { tour(); return tin.has(b) ? a !== b && tin.has(a) && tin.get(a) < tin.get(b) && tout.get(b) <= tout.get(a) : chain(b).includes(a); };
  return { at, chain, E: CL_ARR(model && model.edges).filter(e => CL_OBJ(e) && typeof e.id === 'string'), holds };
}
// each of the family's views' own lines (view.edges objects of its line type), which clLinesOf draws as it draws the model's,
// with its path; one a model line's id (or an earlier view's) takes is that one (audit 21, as stProblems since audit 20)
const clOvGone = (v, id) => CL_OBJ(v) && typeof id === 'string' && ((CL_OBJ(v.nodeOverrides) && Object.hasOwn(v.nodeOverrides, id) && isGone(v.nodeOverrides[id])) || (CL_OBJ(v.diffMarks) && CL_OBJ(v.diffMarks.marks) && v.diffMarks.marks[id] === 'removed'));
function clViewGone(v, getNode) {
  if (isGone(v)) return true;
  if (!CL_OBJ(v)) return false;
  const rids = CL_ARR(v.nodeIds), vns = CL_ARR(v.nodes), ves = CL_ARR(v.edges);
  if (rids.length) {
    const vn = id => vns.find(n => CL_OBJ(n) && n.id === id) || (getNode ? getNode(id) : null);
    return rids.every(id => clOvGone(v, id) || isGone(vn(id))) && vns.every(n => !CL_OBJ(n) || isGone(n));
  }
  if (vns.length) return vns.every(n => !CL_OBJ(n) || isGone(n));
  const mk = CL_OBJ(v.diffMarks) && CL_OBJ(v.diffMarks.marks) ? v.diffMarks.marks : null;
  return ves.length > 0 && ves.every(e => typeof e === 'string' ? (!!mk && Object.hasOwn(mk, e) && mk[e] === 'removed') : !CL_OBJ(e) || isGone(e) || (!!mk && Object.hasOwn(mk, e.id) && mk[e.id] === 'removed'));
}
function clOwnLines(F, model, I) {
  const ids = new Set(I.E.map(e => e.id)), out = [];
  CL_ARR(model && model.views).forEach((v, vi) => { if (!CL_OBJ(v) || v.diagram !== F.pack || clViewGone(v, id => I.at.get(id))) return;
    CL_ARR(v.edges).forEach((e, j) => { if (CL_OBJ(e) && typeof e.id === 'string' && e.type === F.line[0] && !ids.has(e.id)) { ids.add(e.id); out.push({ e, path: `views[${vi}].edges[${j}]` }); } }); });
  return out;
}
// the view's boxes: each open group, titled with its kind (decision 10), dashed by kind
function clPic(F, model, view) {
  const pic = ownersOn(model, view, { boxTypes: [F.group], qualify: false, shape: () => 'cloud-group', word: x => clWord(F, x) });
  return { ...pic, boxes: pic.boxes.map(b => { const x = pic.at.get(b.id); return { ...boxHead({ ...b, title: `${clName(x)} [${clKindWord(F, x)}]` }), dashed: CL_DASHED.includes(clKindOf(F, x)) }; }) };
}
// the lines drawn: those of the family's kind the view lists, or with no list the model's of that kind, between two elements it
// shows (a listed line of another kind is left out, as with no list: audit 23); one between a group and what it holds, or from a
// group to itself, is left out (line-inside: the router refuses it)
const clInside = (F, I, a, b) => (a === b && (I.at.get(a) || {}).type === F.group) || I.holds(a, b) || I.holds(b, a);
function clLinesOf(F, model, view, pic, I) {
  const E = Array.isArray(view.edges) ? new Map(I.E.map(e => [e.id, e])) : null, shown = new Set(pic.ids), list = E ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))] : I.E.filter(e => e.type === F.line[0]);
  return list.filter(e => CL_OBJ(e) && typeof e.id === 'string' && e.type === F.line[0] && shown.has(e.from) && shown.has(e.to) && !clInside(F, I, e.from, e.to));
}
// accessible names (§5.2): "Product Shop API, Cloud Run"; "Path HTTPS from Shoppers to Load balancer"
function clNodeName(F, D, n) {
  if (n.type === F.group) return `${clKindWord(F, n)} ${clName(n)}`;
  const ic = clIcon(F, D, n), w = clWord(F, n);
  if (clU(F, n)) return `${w} ${clName(n)}`;
  return `${w} ${clName(n)}${ic && ic.name !== clName(n) ? ', ' + ic.name : ''}${ic && ic.src ? '' : ', icon not available'}`;
}
const clLineName = (F, e, I) => { const nm = id => clName(I.at.get(id) || { id }); return `${F.line[1]} ${CL_HAS(e.label) ? e.label + ' ' : ''}from ${nm(e.from)} to ${nm(e.to)}`; };

/* ---- the legend (§5.7): each icon drawn with its full name, the glyph, the group kinds, the user, the line; Google's line ---- */
// svg: the entry's mark, or a list of marks side by side; more: said in the tooltip alone
const clItem = (name, says, svg, more = '') => `<span class="lgi" title="${esc(name + ' — ' + says + more)}">${[].concat(svg).map(x => `<svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${x}</svg>`).join('')}<b>${esc(name)}</b><span>${esc(says)}</span></span>`;
function clLegend(F, nodes, boxes, edges, legal) {
  const icons = [...new Map(nodes.filter(n => n.img).map(n => [n.iconId, n])).values()];
  const bare = [...new Set(nodes.filter(n => n.shape === 'cloud-card' && !n.img).map(clKind))];
  const kinds = [...new Map([...boxes, ...nodes.filter(n => n.shape === 'cloud-group')].map(b => [b.gkind, b])).values()];
  return [...icons.map(n => clItem(n.name, `icon ${n.iconId}`, `<rect x="5" y="-1" width="18" height="18" rx="4" class="n-logo${n.img.dark ? ' dark' : ''}"/><image class="cl-icon" href="${esc(n.img.src)}" x="6" y="0" width="16" height="16" preserveAspectRatio="xMidYMid meet"/>`)),
    // a card with no icon draws the glyph of its service's kind: the legend shows each glyph the view draws (it showed one empty
    // square, a mark no card draws), all in one entry, their kinds and the reason in its tooltip: an entry a kind made the
    // legend so large that the page fitted the picture smaller
    ...(bare.length ? [clItem('Icon not available', 'a glyph of its kind', bare.map(k => `<g fill="none" stroke="var(--um-muted)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" data-kind="${k}" transform="translate(6 0) scale(0.6667)"><path d="${CL_GLYPH[k]}"/></g>`),
      ` (${bare.join(', ')}): the pack is not fetched, or has no such icon`)] : []),
    ...kinds.map(b => clItem(F.kinds[b.gkind] || 'Group', 'a group, its kind in brackets', `<rect x="3" y="2" width="22" height="12" rx="3" fill="none" stroke="var(--um-muted)" stroke-width="1.4"${b.dashed ? ' stroke-dasharray="3 2"' : ''}/>`)),
    ...(nodes.some(n => n.shape === 'cloud-user') ? [clItem('User', 'a person who uses the system', '<circle cx="14" cy="5" r="3.5" fill="none" stroke="var(--um-muted)" stroke-width="1.4"/><path d="M7 15C7 10 21 10 21 15" fill="none" stroke="var(--um-muted)" stroke-width="1.4"/>')] : []),
    ...(edges.length ? [clItem(F.line[1], 'a request or a flow of data, to the arrow', '<g stroke="var(--um-muted)" stroke-width="1.4" fill="none"><path d="M2 8H25"/><path d="M17 4L26 8L17 12"/></g>')] : []),
    ...(legal ? [`<span class="lgi cl-legal">${esc(F.legal)}</span>`] : [])];
}

/* ---- the view laid out (§5) ---- */
const clGeo = F => ({ model, view, pos, memo }) => {
  const pic = clPic(F, model, view), I = clIndex(model), lines = clLinesOf(F, model, view, pic, I), P = id => (CL_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = pic.ids.filter(id => !pic.open.has(id)).map(id => { const n = pic.at.get(id), ic = clIcon(F, model, n), group = n.type === F.group;
    const shape = group ? 'cloud-group' : clU(F, n) ? 'cloud-user' : 'cloud-card';
    // the drawn texts and the icon are the node's, so a name arriving with a fetched pack sizes and lays the view out again (§5.2)
    const d = { id, label: clName(n), type: n.type || F.group, kind: 'file', shape, aria: clNodeName(F, model, n), col: P(id)[0], row: P(id)[1],
      ...(group ? { title: `${clName(n)} [${clKindWord(F, n)}]`, gkind: clKindOf(F, n), dashed: CL_DASHED.includes(clKindOf(F, n)) } : {}),
      ...(shape === 'cloud-card' && ic ? { iconId: ic.id, name: ic.name, ...(ic.src ? { img: { src: ic.src, dark: ic.dark } } : {}) } : {}) };
    return { ...d, ...SHAPE[shape].size(d) }; });
  const boxes = pic.boxes.map(b => ({ ...b, gkind: clKindOf(F, pic.at.get(b.id)) }));
  const edges = lines.map(e => ({ id: e.id, _id: e.id, type: e.type, from: e.from, to: e.to, label: CL_HAS(e.label) ? String(e.label) : undefined, end: { from: 'none', to: 'open' }, cut: 280,
    aria: clLineName(F, e, I), ...(CL_OBJ(e.style) || typeof e.style === 'string' ? { style: e.style } : {}) }));
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right',
    gap: 48, rgap: 56, labelGaps: true, repair: false, reroute: false, shutBoxes: 2 }, memo);
  // on a copy (§2.5): the vendor's legal line under the picture, inside its bounds, wherever its icon is drawn (S9; AWS's, 4a.8)
  const B = g.bounds, legal = !!F.legal && nodes.some(n => n.img), tw = legal ? textW(F.legal, 10) : 0;
  const slots = [...g.nodes, ...CL_ARR(g.families)].map(n => ({ after: n.id, parent: null, x: n.x + n.w / 2, y: n.y + n.h / 2 })); // the palette's add hears the selection (profile.js's)
  return { ...g, ...(legal ? { bounds: { ...B, w: Math.max(B.w, tw + 32), h: B.h + 18 }, legal: { x: B.x + 16, y: B.y + B.h + 4, text: F.legal } } : {}),
    slots, legend: clLegend(F, g.nodes, boxes, edges, legal), order: [...readingOrder(pic), ...lines.map(e => e.id)] };
};
const clDraw = g => ({ under: '', over: g.legal ? `<text class="cl-legal" x="${r2(g.legal.x)}" y="${r2(g.legal.y)}" fill="var(--um-muted)" style="font:400 10px var(--um-sans, sans-serif)">${esc(g.legal.text)}</text>` : '' });

/* ---- validators (§5.5). Each problem: { level, rule, path, message, ids } ---- */
const CL_RULES = {
  'group-kind': 'a group\'s kind is one of its family\'s',
  'group-nesting': 'a group sits in a group its kind may sit in; a service sits in a group or in none',
  'line-inside': 'a connection does not join a group and something inside it',
  'icon-set': 'a service, resource or product names its icon',
  'icon-missing': 'where the host gave the icon pack, a node\'s icon is in it',
};
function clProblems(F, model) {
  const out = [], I = clIndex(model), packViews = CL_ARR(model && model.views).filter(v => CL_OBJ(v) && v.diagram === F.pack);
  if (packViews.length && packViews.every(v => clViewGone(v, id => I.at.get(id)))) return out;
  const say = (level, rule, path, ids, msg) => out.push({ level, rule, path, ids: [...new Set(ids.filter(x => x != null))], message: `${rule}: ${msg}` });
  const q = id => JSON.stringify(I.at.has(id) ? clName(I.at.get(id)) : String(id)), given = clGiven(F, model);
  const live = id => { const x = I.at.get(id); return x && !isGone(x) ? x : null; };
  const isG = id => (live(id) || {}).type === F.group;
  CL_ARR(model && model.nodes).forEach((n, i) => { if (!CL_OBJ(n) || isGone(n) || I.at.get(n.id) !== n) return; const path = `nodes[${i}]`, up = n.parent != null && live(n.parent);
    if (n.type === F.group) { const k = clKindOf(F, n);
      if (!k) say('error', 'group-kind', `${path}.props.${F.key}`, [n.id], (clProps(n)[F.key] == null ? `${q(n.id)} has no ${F.key}: give it one of ${Object.keys(F.kinds).join(', ')}` : `${q(n.id)}'s ${F.key} ${jsonText(clProps(n)[F.key])} is none of ${Object.keys(F.kinds).join(', ')}`));
      else if (up) { const pk = isG(up.id) ? clKindOf(F, up) : null;
        if (!isG(up.id)) say('warning', 'group-nesting', `${path}.parent`, [n.id, up.id], `${q(n.id)}, ${k === 'generic' ? 'a group' : `${clA(F.kinds[k])} group`}, sits in ${q(up.id)}, which is no group`);
        else if (k !== 'generic' && pk && pk !== 'generic' && !F.sits[k].includes(pk)) say('warning', 'group-nesting', `${path}.parent`, [n.id, up.id], `${q(n.id)}, ${clA(F.kinds[k])} group, sits in ${q(up.id)}, ${clA(F.kinds[pk])} group: ${F.sits[k].length ? `it sits in ${F.sits[k].map(x => F.kinds[x]).join(' or ')}` : 'it sits in no group'}`); } }
    if (Object.hasOwn(F.items, n.type) || clU(F, n)) {
      if (up && !isG(up.id)) say('warning', 'group-nesting', `${path}.parent`, [n.id, up.id], `${q(n.id)} sits in ${q(up.id)}, which is no group`);
      if (clU(F, n)) return;
      const ic = clIcon(F, model, n);
      if (!ic) say('warning', 'icon-set', `${path}.props.icon`, [n.id], `${q(n.id)} names no icon: it is drawn with a glyph`);
      else if (given && !ic.src) say('warning', 'icon-missing', `${path}.props.icon`, [n.id], `the ${F.pack} pack given has no icon ${jsonText(ic.id)} for ${q(n.id)}: it is drawn with a glyph`); } });
  [...Array.from(CL_ARR(model && model.edges), (e, i) => ({ e, path: `edges[${i}]` })), ...clOwnLines(F, model, I)].forEach(({ e, path }) => {
    if (!CL_OBJ(e) || isGone(e) || e.type !== F.line[0] || !I.at.has(e.from) || !I.at.has(e.to) || !clInside(F, I, e.from, e.to)) return;
    say('error', 'line-inside', path, [e.id, e.from, e.to], `${e.id} joins ${q(e.from)} and ${q(e.to)}, ${e.from === e.to ? 'a group and itself' : 'a group and something inside it'}: it cannot be drawn`); });
  return out;
}

/* ---- describe(): the groups as an outline, each service with its full name, then the connections; Google's line last ---- */
function clDescribe(F, model, viewId) {
  const v = CL_ARR(model && model.views).find(x => CL_OBJ(x) && x.id === viewId); if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const pic = clPic(F, model, v), I = clIndex(model), lines = clLinesOf(F, model, v, pic, I), box = new Map(pic.boxes.map(b => [b.id, b.aria]));
  const depths = new Map(), depth = id => {
    if (depths.has(id)) return depths.get(id);
    const path = []; let cur = id;
    while (cur != null && !depths.has(cur)) { path.push(cur); cur = pic.owner(cur); }
    let d = cur != null ? depths.get(cur) : -1;
    for (let i = path.length - 1; i >= 0; i--) depths.set(path[i], ++d);
    return depths.get(id);
  };
  // as layout() draws it: any card (not a group, not the user) whose icon the host gave
  const legal = !!F.legal && pic.ids.some(id => { const x = pic.at.get(id), ic = !pic.open.has(id) && x.type !== F.group && !clU(F, x) && clIcon(F, model, x); return ic && ic.src; });
  return [`${labelOr(v.title, v.id)}: ${F.title} of ${clPlural(pic.ids.length, 'element')} and ${clPlural(lines.length, 'connection')}.`,
    ...readingOrder(pic).map(id => '  '.repeat(depth(id)) + (box.get(id) ?? clNodeName(F, model, pic.at.get(id))) + '.'),
    ...lines.map(e => clLineName(F, e, I) + '.'), ...(legal ? [F.legal] : [])].join('\n');
}

/* ---- editing (§5.6) ---- */
const clNewId = (model, base) => { const used = new Set(); usedIds(model, used);
  let k = 1; while (used.has(base + k)) k++; return base + k; };
// connect: refused between a group and what it holds, or from a group to itself, said on the hint line; else the default
function clConnect(F, model, view, from, to) {
  const I = clIndex(model); if (!clInside(F, I, from, to)) return null;
  const g = from === to || I.holds(from, to) ? from : to;
  return { error: clInsideSay(F, I.at.get(g)) };
}
// line-inside in the hint line's words, the holder by its kind: "the VPC", or a service a hand-edited model has another in by its
// own ("the product Shop API", audit 80: every holder was "the group")
const clInsideSay = (F, x) => `A line cannot join ${x.type === F.group ? clThe(clKindWord(F, x)) : `${clThe(clWord(F, x))} ${clName(x)}`} and what it holds`;
// a new owner for id that would put it, or what it holds, inside a group its line joins (line-inside): that group, else null (audit 19)
// (a line of the model, or one of a view's own: the owner is the model's, so every view's own lines count, audit 21)
function clBlocks(F, I, id, parent, model) {
  if (parent == null || !I.at.has(id) || !I.at.has(parent)) return null;
  const up = new Set([parent, ...I.chain(parent)]); if (up.has(id)) return null; // inside itself: apply() refuses it
  const mine = x => x === id || I.holds(id, x), e = [...I.E, ...clOwnLines(F, model, I).map(o => o.e)].find(e => e.type === F.line[0] && ((mine(e.from) && up.has(e.to)) || (mine(e.to) && up.has(e.from))));
  return e ? (mine(e.from) && up.has(e.to) ? e.to : e.from) : null;
}
// owner: the Owner field's choice, and a drop into another group's box (src/typed/edit.js asks it where a type has no moveTo):
// refused into a group a line of it (or of what it holds) joins, in connect's words; else the default reparent. An owner that is no
// group (a service, a user: the MCP move_to_box names any element) is refused in group-nesting's words, as the Owner field offers
// groups only (audit 80: it was accepted, and validate() then warned)
function clOwner(F, model, view, id, parent) {
  const I = clIndex(model), p = parent != null && I.at.get(parent), x = I.at.get(id);
  if (p && p.type !== F.group && x && (x.parent ?? null) !== parent) return { error: `${clName(p)} is no group: ${x.type === F.group ? 'a group' : 'a service'} sits in a group or in none` };
  const g = clBlocks(F, I, id, parent, model);
  return g == null ? null : { error: clInsideSay(F, I.at.get(g)) };
}
// O(N + E) computation of eligible parent groups for x, matching clBlocks(F, I, x.id, n.id, model) == null and excluding x's subtree
function clOwners(F, model, x, mine) {
  if (!(mine(x) && x.from == null)) return null;
  const I = clIndex(model), kids = new Map();
  for (const [id, n] of I.at) {
    const p = n.parent;
    if (p != null && p !== id && I.at.has(p)) { let a = kids.get(p); if (!a) kids.set(p, a = []); a.push(id); }
  }
  const subtree = new Set(), subQ = I.at.has(x.id) ? [x.id] : [];
  if (subQ.length) subtree.add(x.id);
  for (let i = 0; i < subQ.length; i++) for (const c of kids.get(subQ[i]) || []) if (!subtree.has(c)) { subtree.add(c); subQ.push(c); }
  const blocked = new Set(), bq = [];
  if (subtree.size) {
    for (const e of [...I.E, ...clOwnLines(F, model, I).map(o => o.e)]) {
      if (e.type !== F.line[0]) continue;
      const aIn = subtree.has(e.from), bIn = subtree.has(e.to);
      if (aIn === bIn) continue;
      const other = aIn ? e.to : e.from;
      if (I.at.has(other) && !blocked.has(other)) { blocked.add(other); bq.push(other); }
    }
    for (let i = 0; i < bq.length; i++) {
      for (const c of kids.get(bq[i]) || []) if (!blocked.has(c) && !subtree.has(c)) { blocked.add(c); bq.push(c); }
    }
  }
  const out = [];
  for (const n of I.at.values()) {
    if (n.type === F.group && !subtree.has(n.id) && !blocked.has(n.id)) out.push({ id: n.id, label: `${clName(n)} [${clKindWord(F, n)}]` });
  }
  return out;
}
// add: the palette's entry (a group's kind in its props) into the group selected, else at the top
function clAdd(F, model, view, entry, label, at) {
  const I = clIndex(model), sel = CL_ARR(at && at.sel).find(id => (I.at.get(id) || {}).type === F.group);
  const base = entry.type === F.group ? String(clProps(entry)[F.key] || 'group') : String(entry.type).split('.').pop().toLowerCase();
  return [{ op: 'add', element: { id: clNewId(model, base), type: entry.type, ...(CL_HAS(label) ? { label } : {}), ...(CL_OBJ(entry.props) ? { props: { ...entry.props } } : {}), ...(sel != null ? { parent: sel } : {}) }, view: view.id }];
}
// remove: a group deleted from the model takes what it holds with it (apply()); the hint line counts what goes. Delete hides it,
// its contents then drawn in the next shown group (ownersOn): the default
function clRemove(F, model, view, ids, fromModel) {
  // the view's own nodes too: the core passes the model as it is, and a view's own group or service under the group goes with it (audit 46)
  // and every other view's own nodes: apply() deletes one under a model group in any view, so the hint counts it (audit 51)
  const V = CL_OBJ(view) ? view : CL_ARR(model && model.views).find(v => CL_OBJ(v) && v.id === view);
  const M = everyOwn(model, V), I = clIndex(M.model), all = fromModel ? ids.filter(id => (I.at.get(id) || {}).type === F.group) : [];
  if (!all.length) return null;
  // a group under another selected one is held by it, and what either holds is counted, selected or not: it goes all the same (audit 33)
  // what goes as apply() deletes: a model element under a view's own node is lifted out, not deleted, so it is not counted (audit 47)
  const own = new Set(CL_ARR(M.model.nodes).slice(M.k).map(n => n.id)), allSet = new Set(all);
  const st = new Map(), cyc = new Set();
  for (const s of I.at.keys()) {
    const path = []; let p = s;
    for (; p != null && I.at.has(p) && !st.has(p); p = I.at.get(p).parent) { st.set(p, 1); path.push(p); }
    if (p != null && st.get(p) === 1) for (let i = path.indexOf(p); i < path.length; i++) cyc.add(path[i]);
    for (const u of path) st.set(u, 2);
  }
  const inAllMemo = new Map();
  const hasAll = id => {
    if (cyc.has(id) || !I.at.has(id)) return I.chain(id).some(p => allSet.has(p));
    if (inAllMemo.has(id)) return inAllMemo.get(id);
    const path = [id]; let hit = false;
    for (let p = I.at.get(id).parent; p != null && I.at.has(p); p = I.at.get(p).parent) {
      if (allSet.has(p)) { hit = true; break; }
      if (inAllMemo.has(p)) { hit = inAllMemo.get(p); break; }
      if (cyc.has(p)) { hit = I.chain(p).some(q => allSet.has(q)); break; }
      path.push(p);
    }
    for (const u of path) inAllMemo.set(u, hit);
    return hit;
  };
  const gs = all.filter(id => !hasAll(id)), gsSet = new Set(gs);
  const underMemo = new Map();
  const under = id => {
    if (cyc.has(id) || !I.at.has(id)) {
      for (let c = id, ps = I.chain(id), i = 0; i < ps.length; c = ps[i++]) { if (own.has(ps[i]) && !own.has(c)) return false; if (gsSet.has(ps[i])) return true; }
      return false;
    }
    if (underMemo.has(id)) return underMemo.get(id);
    const path = [id]; let hit = false;
    for (let c = id, p = I.at.get(id).parent; p != null && I.at.has(p); c = p, p = I.at.get(p).parent) {
      if (own.has(p) && !own.has(c)) { hit = false; break; }
      if (gsSet.has(p)) { hit = true; break; }
      if (underMemo.has(p)) { hit = underMemo.get(p); break; }
      if (cyc.has(p)) {
        for (let cc = p, ps = I.chain(p), i = 0; i < ps.length; cc = ps[i++]) { if (own.has(ps[i]) && !own.has(cc)) break; if (gsSet.has(ps[i])) { hit = true; break; } }
        break;
      }
      path.push(p);
    }
    for (const u of path) underMemo.set(u, hit);
    return hit;
  };
  let held = 0;
  if (gs.length) for (const id of I.at.keys()) if (under(id)) held++;
  if (!held) return null;
  const one = gs.length === 1 && I.at.get(gs[0]), moreSet = new Set();
  for (const id of ids) if (!gsSet.has(id) && !under(id)) moreSet.add(id);
  const more = moreSet.size;
  return { commands: ids.map(id => ({ op: 'delete', id })), say: `Deleted ${one ? `${clKindWord(F, one)} ${clName(one)}` : clPlural(gs.length, 'group')} and the ${clPlural(held, 'element')} ${one ? 'it' : 'they'} held${more ? `, and ${clPlural(more, 'other element')}` : ''}` };
}

/* Layout by business flow (docs/diagrams/notes/layout-flow.md section 7.2, section 12 step 10), read only in a view with
   arrange "flow": users and clients first (the family's user, or a service whose icon names users, a client or a device),
   a data or storage service (by its icon: SQL, a database, storage, a bucket, a cache...) in the band under the flow, and an
   outside service (in no group the view shows, where it shows one) last; a line to or from a data service is a dependency */
const CL_CLIENT = /(^|[-_\s])(users?|clients?|mobile|desktop|laptop|browser|devices?)([-_\s]|$)/i;
const CL_DATA = /sql|database|(^|[-_\s])db([-_\s]|$)|dynamo|aurora|(^|[-_])rds|storage|bucket|blob|bigquery|bigtable|spanner|firestore|datastore|memorystore|redis|cache|cosmos|filestore|elastic-block|elastic-file|glacier|redshift|data-lake|disk/i;
const clIconId = x => { const id = clProps(x).icon; return typeof id === 'string' ? id : ''; };
const clClient = (F, x) => clU(F, x) || (Object.hasOwn(F.items, x.type) && CL_CLIENT.test(clIconId(x)));
const clData = (F, x) => Object.hasOwn(F.items, x.type) && !clClient(F, x) && CL_DATA.test(clIconId(x));
function clInShownGroup(z, at, id) {
  if (z.ancGroup.has(id)) return z.ancGroup.get(id);
  const path = [], seen = new Set([id]);
  let cur = (at.get(id) || {}).parent, res = null, cyc = false;
  while (cur != null && at.has(cur)) {
    if (z.groupSet.has(cur)) { res = true; break; }
    if (z.ancGroup.has(cur)) { res = z.ancGroup.get(cur); break; }
    if (seen.has(cur)) { res = false; cyc = true; break; }
    seen.add(cur); path.push(cur); cur = at.get(cur).parent;
  }
  if (res === null) res = false;
  if (!cyc) { z.ancGroup.set(id, res); for (const p of path) z.ancGroup.set(p, res); }
  return res;
}
function clZoneOf(F, x, model, view) {
  if (!CL_OBJ(x) || !CL_OBJ(view)) return null;
  if (clClient(F, x)) return 'first';
  if (clData(F, x)) return 'under';
  if (!Object.hasOwn(F.items, x.type)) return null;
  const at = clNodeMap(model), rArr = view.nodeIds, arr = CL_ARR(rArr), len = arr.length, s0 = arr[0], sM = arr[len >> 1], sL = arr[len - 1];
  let z = CL_ZONE_MEMO.get(view);
  if (!z || z.F !== F || z.at !== at || z.rArr !== rArr || z.len !== len || z.s0 !== s0 || z.sM !== sM || z.sL !== sL) {
    const groupSet = new Set();
    for (const id of arr) if ((at.get(id) || {}).type === F.group) groupSet.add(id);
    z = { F, at, rArr, len, s0, sM, sL, hasGroup: groupSet.size > 0, groupSet, ancGroup: new Map() };
    CL_ZONE_MEMO.set(view, z);
  }
  return z.hasGroup && !clInShownGroup(z, at, x.id) ? 'last' : null;
}
const clFlowRole = (F, e, model) => { if (!CL_OBJ(e)) return null; const at = clNodeMap(model); return [e.from, e.to].some(id => at.has(id) && clData(F, at.get(id))) ? 'dep' : 'branch'; };

/* ---- a family's definition ---- */
const CLOUD_MOTION = (() => {
  const clamp = v => Math.max(0, Math.min(1, Number(v) || 0));
  const segLen = pts => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
  const ptAt = (pts, d) => {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], s = Math.hypot(dx, dy);
      if (acc + s >= d && s > 0) { const k = (d - acc) / s; return [pts[i - 1][0] + dx * k, pts[i - 1][1] + dy * k]; }
      acc += s;
    }
    return pts[pts.length - 1];
  };
  return {
    archetype: 'packet-flow',
    enter(svg, _geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && (opts.still || opts.seekMode))) return [];
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      [...svg.querySelectorAll('.node')].slice(0, 32).forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
            { duration: Math.max(1, Math.round(280 / spd)), delay: Math.round((i * 22) / spd), fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          ));
        } catch {}
      });
      return anims;
    },
    ambient(svg, _geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && opts.still)) return { stop() {} };
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      [...svg.querySelectorAll('.node .n-accent')].slice(0, 24).forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 1 }, { opacity: 0.58 }, { opacity: 1 }],
            { duration: Math.max(600, Math.round(2200 / spd)), delay: (i % 6) * 160, iterations: Infinity, easing: 'ease-in-out' },
          ));
        } catch {}
      });
      return { stop() { anims.forEach(a => { try { a.cancel(); } catch {} }); } };
    },
    interact(svg, _geo, targetId, active) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || targetId == null) return;
      const tid = String(targetId);
      svg.querySelectorAll('.node').forEach(el => {
        if (/** @type {SVGElement} */ (el).dataset?.id === tid) el.classList.toggle('um-wave', !!active);
      });
      svg.querySelectorAll('.edge-g').forEach(el => {
        const d = /** @type {SVGElement} */ (el).dataset;
        if (d && (d.from === tid || d.to === tid)) el.classList.toggle('um-trace-hot', !!active);
      });
    },
    scrub(svg, geo, t) {
      if (!svg || typeof svg.querySelectorAll !== 'function') return;
      const u = clamp(t), g = geo || {}, edges = Array.isArray(g.edges) ? g.edges : [];
      svg.querySelectorAll('.flow-packets .tour-packet').forEach((dot, idx) => {
        const ei = Number(/** @type {SVGElement} */ (dot).dataset?.i), ge = edges[ei];
        if (!ge || !Array.isArray(ge.pts) || ge.pts.length < 2) return;
        const l = segLen(ge.pts), phase = (u * 2 + (idx % 6) * 0.17) % 1;
        const [px, py] = ptAt(ge.pts, l * phase);
        dot.setAttribute('cx', String(px));
        dot.setAttribute('cy', String(py));
      });
      const nodes = [...svg.querySelectorAll('.node')];
      if (u >= 0.999) {
        nodes.forEach(el => { if ('style' in el) { const st = /** @type {SVGElement} */ (el).style; st.opacity = ''; st.transform = ''; } });
        svg.querySelectorAll('.um-wave, .um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
        svg.querySelectorAll('.um-token-layer, .um-playhead-layer').forEach(el => { el.innerHTML = ''; if (typeof el.remove === 'function') el.remove(); });
        return;
      }
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, idx) => {
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = idx < cut ? '1' : '0.55';
      });
    },
  };
})();
function clDef(pack, F) {
  F.pack = pack;
  const kindField = { key: F.key, label: F.key === 'zoneType' ? 'Zone type' : 'Group type', kind: 'enum', options: Object.keys(F.kinds) }, iconField = { key: 'icon', label: 'Icon', kind: 'text' };
  const mine = x => CL_OBJ(x) && (x.type === F.group || clU(F, x) || Object.hasOwn(F.items, x.type));
  return {
    title: F.title.replace(/^an? /, ''),
    // one palette entry per group kind, then the services (and the user)
    elements: [...Object.entries(F.kinds).map(([k, label]) => ({ type: F.group, label, props: { [F.key]: k } })), ...Object.entries(F.items).map(([type, label]) => ({ type, label })),
      ...(F.user ? [{ type: F.user, label: 'User' }] : [])],
    lines: [{ type: F.line[0], label: F.line[1] }],
    // the kinds of line it draws: any other a view lists is not drawn, which validate() says (src/core/model.js, audit 28)
    drawsOnly: [F.line[0]],
    // a line's label names what goes along it ("paid order", "/api"), never a verb: a story says "A to B (paid order)" (audit 69)
    storyNouns: true,
    props: { [F.group]: [kindField], ...Object.fromEntries(Object.keys(F.items).map(t => [t, [iconField]])), ...(F.user ? { [F.user]: [] } : {}), [F.line[0]]: [] },
    layout: clGeo(F),
    flowRole: (e, model, view) => clFlowRole(F, e, model, view),
    zoneOf: (x, model, view) => clZoneOf(F, x, model, view),
    draw: clDraw,
    boxes: (model, view) => clPic(F, model, view).boxes,
    // the Owner field: every group of the family, its kind in brackets, but one a line of it would join it to (line-inside, audit 19)
    owners: (model, x) => clOwners(F, model, x, mine),
    validate: model => clProblems(F, model),
    rules: CL_RULES,
    describe: (model, viewId) => clDescribe(F, model, viewId),
    // the PDF's tables (§5.7): a service's kind, a group's kind; a service's full name, icon id and group
    word: (model, id) => { const x = clNodeMap(model).get(id); return mine(x) ? clWord(F, x) : null; },
    rows: (model, view, id) => { const at = clNodeMap(model), x = at.get(id); if (!x || !Object.hasOwn(F.items, x.type)) return null;
      const ic = clIcon(F, model, x), up = x.parent != null && at.get(x.parent);
      return [...(ic ? [ic.name, `icon ${ic.id}`] : ['no icon']), ...(up ? [`in ${clName(up)} [${clWord(F, up)}]`] : [])]; },
    edits: { connect: (m, v, from, to) => clConnect(F, m, v, from, to), add: (m, v, entry, label, at) => clAdd(F, m, v, entry, label, at), remove: (m, v, ids, fromModel) => clRemove(F, m, v, ids, fromModel),
      owner: (m, v, id, parent) => clOwner(F, m, v, id, parent) },
    motion: CLOUD_MOTION,
  };
}
const CLOUD_DEFS = Object.fromEntries(Object.entries(CL_FAM).map(([k, F]) => [k, clDef(k, F)]));
const GCP_TYPE = registerDiagramType('gcp', CLOUD_DEFS.gcp), AZURE_TYPE = registerDiagramType('azure', CLOUD_DEFS.azure);
if (CLOUD_AWS) registerDiagramType('aws', CLOUD_DEFS.aws); // on since AWS accepted the maintainer's request (14 Nov 2026, 4a.8)

export { CLOUD_AWS, CLOUD_DEFS, CL_NAMES, GCP_LEGAL, AWS_LEGAL, GCP_TYPE, AZURE_TYPE, CL_RULES };
