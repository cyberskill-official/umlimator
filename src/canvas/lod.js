import { KIND } from '../map/kinds.js';

const LOD_DEFAULT_COLOR = [0.45, 0.5, 0.58, 1];
const LOD_DEFAULT_BG = [0.98, 0.99, 1, 1];
const LOD_DEFAULT_EDGE = [0.55, 0.58, 0.63, 0.75];

const LOD_TOKENS = [
  '--um-stage-bg', '--um-panel', '--um-panel-2', '--um-border', '--um-border-2',
  '--um-text', '--um-muted', '--um-accent', '--um-arrow',
  '--um-cyan', '--um-green', '--um-violet', '--um-amber', '--um-rose', '--um-orange', '--um-slate', '--um-fuchsia',
  '--um-k-public', '--um-k-lane', '--um-k-ext', '--um-k-verb', '--um-k-script', '--um-k-hook', '--um-k-board',
  '--um-w-calls', '--um-w-feeds', '--um-w-triggers', '--um-w-state', '--um-w-guard',
];

function parseCssColor(raw, getProbeCtx, fallback = LOD_DEFAULT_COLOR) {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  if (s[0] === '#') {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16) / 255;
      const g = parseInt(hex[1] + hex[1], 16) / 255;
      const b = parseInt(hex[2] + hex[2], 16) / 255;
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      return Number.isFinite(r) ? [r, g, b, a] : fallback;
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16) / 255;
      const g = parseInt(hex.slice(2, 4), 16) / 255;
      const b = parseInt(hex.slice(4, 6), 16) / 255;
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return Number.isFinite(r) ? [r, g, b, a] : fallback;
    }
  }
  if (s.startsWith('rgb')) {
    const nums = s.match(/\d+(?:\.\d+)?/g);
    if (nums && nums.length >= 3) {
      return [
        Math.min(1, +nums[0] / 255),
        Math.min(1, +nums[1] / 255),
        Math.min(1, +nums[2] / 255),
        nums[3] != null ? Math.min(1, +nums[3]) : 1,
      ];
    }
  }
  const probeCtx = typeof getProbeCtx === 'function' ? getProbeCtx() : getProbeCtx;
  if (probeCtx && typeof probeCtx.getImageData === 'function') {
    try {
      probeCtx.clearRect(0, 0, 1, 1);
      probeCtx.fillStyle = s;
      probeCtx.fillRect(0, 0, 1, 1);
      const d = probeCtx.getImageData(0, 0, 1, 1).data;
      return [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255];
    } catch (_) {}
  }
  return fallback;
}

function resolvePalette(host) {
  const css = Object.create(null);
  const rgba = Object.create(null);
  let cs = null;
  try {
    if (host && typeof getComputedStyle === 'function') cs = getComputedStyle(host);
  } catch (_) {}
  let probeCtx = null, probeTried = false;
  const getProbeCtx = () => {
    if (probeTried) return probeCtx;
    probeTried = true;
    try {
      const doc = host && host.ownerDocument;
      if (doc && typeof doc.createElement === 'function') {
        const c = doc.createElement('canvas');
        c.width = 1; c.height = 1;
        probeCtx = c.getContext && c.getContext('2d');
      }
    } catch (_) {}
    return probeCtx;
  };
  for (const tok of LOD_TOKENS) {
    const val = cs ? cs.getPropertyValue(tok).trim() : '';
    css[tok] = val || `var(${tok})`;
    const fb = tok === '--um-stage-bg' ? LOD_DEFAULT_BG : tok === '--um-arrow' ? LOD_DEFAULT_EDGE : LOD_DEFAULT_COLOR;
    rgba[tok] = parseCssColor(val, getProbeCtx, fb);
  }
  return { css, rgba };
}

class SpatialGrid {
  constructor(cellSize = 256) {
    this.cell = Math.max(32, cellSize);
    this.nodes = [];
    this.edges = [];
    this.buckets = new Map();
    this.edgeBuckets = new Map();
    this._stamp = 0;
    this._nodeSeen = new Int32Array(0);
    this._edgeSeen = new Int32Array(0);
    this._nodeOut = [];
    this._edgeOut = [];
  }

  build(nodes = [], edges = []) {
    this.nodes = nodes;
    this.edges = edges;
    this.buckets.clear();
    this.edgeBuckets.clear();
    const nLen = nodes.length, eLen = edges.length;
    if (this._nodeSeen.length < nLen) this._nodeSeen = new Int32Array(Math.max(nLen, 64));
    if (this._edgeSeen.length < eLen) this._edgeSeen = new Int32Array(Math.max(eLen, 64));
    this._stamp = 0;
    this._nodeSeen.fill(0);
    this._edgeSeen.fill(0);
    const cs = this.cell;
    for (let i = 0; i < nLen; i++) {
      const n = nodes[i];
      if (!n) continue;
      const x0 = Math.floor(n.x / cs), y0 = Math.floor(n.y / cs);
      const x1 = Math.floor((n.x + n.w) / cs), y1 = Math.floor((n.y + n.h) / cs);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
          const key = (gx + 32768) * 65536 + (gy + 32768);
          let arr = this.buckets.get(key);
          if (!arr) { arr = []; this.buckets.set(key, arr); }
          arr.push(i);
        }
      }
    }
    for (let i = 0; i < eLen; i++) {
      const e = edges[i];
      if (!e || !Array.isArray(e.pts) || e.pts.length < 2) continue;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let k = 0; k < e.pts.length; k++) {
        const px = e.pts[k][0], py = e.pts[k][1];
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
      const x0 = Math.floor(minX / cs), y0 = Math.floor(minY / cs);
      const x1 = Math.floor(maxX / cs), y1 = Math.floor(maxY / cs);
      // Cap ultra-long spanning edges to avoid blowing up cell arrays; still queryable by bounding cells
      const span = (x1 - x0 + 1) * (y1 - y0 + 1);
      if (span > 64) {
        let global = this.edgeBuckets.get(-1);
        if (!global) { global = []; this.edgeBuckets.set(-1, global); }
        global.push(i);
        continue;
      }
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
          const key = (gx + 32768) * 65536 + (gy + 32768);
          let arr = this.edgeBuckets.get(key);
          if (!arr) { arr = []; this.edgeBuckets.set(key, arr); }
          arr.push(i);
        }
      }
    }
  }

  queryNodes(minX, minY, maxX, maxY) {
    const out = this._nodeOut;
    out.length = 0;
    if (!this.nodes.length) return out;
    const cs = this.cell;
    const x0 = Math.floor(minX / cs), y0 = Math.floor(minY / cs);
    const x1 = Math.floor(maxX / cs), y1 = Math.floor(maxY / cs);
    const stamp = ++this._stamp;
    if (stamp > 0x7ffffff0) { this._nodeSeen.fill(0); this._edgeSeen.fill(0); this._stamp = 1; }
    const seen = this._nodeSeen, nodes = this.nodes;
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const list = this.buckets.get((gx + 32768) * 65536 + (gy + 32768));
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const idx = list[k];
          if (seen[idx] === stamp) continue;
          seen[idx] = stamp;
          const n = nodes[idx];
          if (n.x + n.w >= minX && n.x <= maxX && n.y + n.h >= minY && n.y <= maxY) out.push(idx);
        }
      }
    }
    return out;
  }

  queryEdges(minX, minY, maxX, maxY) {
    const out = this._edgeOut;
    out.length = 0;
    if (!this.edges.length) return out;
    const cs = this.cell;
    const x0 = Math.floor(minX / cs), y0 = Math.floor(minY / cs);
    const x1 = Math.floor(maxX / cs), y1 = Math.floor(maxY / cs);
    const stamp = ++this._stamp;
    if (stamp > 0x7ffffff0) { this._nodeSeen.fill(0); this._edgeSeen.fill(0); this._stamp = 1; }
    const seen = this._edgeSeen;
    const pushList = list => {
      if (!list) return;
      for (let k = 0; k < list.length; k++) {
        const idx = list[k];
        if (seen[idx] === stamp) continue;
        seen[idx] = stamp;
        out.push(idx);
      }
    };
    pushList(this.edgeBuckets.get(-1));
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        pushList(this.edgeBuckets.get((gx + 32768) * 65536 + (gy + 32768)));
      }
    }
    return out;
  }

  hitTest(wx, wy) {
    const cs = this.cell;
    const key = (Math.floor(wx / cs) + 32768) * 65536 + (Math.floor(wy / cs) + 32768);
    const list = this.buckets.get(key);
    if (!list) return null;
    for (let k = list.length - 1; k >= 0; k--) {
      const n = this.nodes[list[k]];
      if (n && wx >= n.x && wx <= n.x + n.w && wy >= n.y && wy <= n.y + n.h) return n;
    }
    return null;
  }
}

function tierFor(zoom, visibleCount, mode = 'auto') {
  if (mode === 'svg') return 'near';
  if (mode === 'webgl') return 'far';
  if (mode === 'canvas') return (zoom < 0.35 || visibleCount > 800) ? 'far' : 'mid';
  if (zoom < 0.35 || visibleCount > 800) return 'far';
  if (zoom >= 0.8 && visibleCount <= 400) return 'near';
  return 'mid';
}

function nodeToneToken(n) {
  const k = n && n.k && KIND[n.k] ? KIND[n.k][0] : 'slate';
  return `--um-${k}`;
}

function edgeToneToken(e) {
  return e && e.wk ? `--um-w-${e.wk}` : '--um-arrow';
}

function createWebGLBackend(canvas) {
  let gl = null;
  try { gl = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('webgl2', { antialias: true, alpha: true }) : null; } catch (_) { gl = null; }
  if (!gl || typeof gl.createBuffer !== 'function' || typeof gl.drawArraysInstanced !== 'function') return null;

  const vsNodeSrc = `#version 300 es
  layout(location=0) in vec2 a_unit;
  layout(location=1) in vec4 a_rect;
  layout(location=2) in vec4 a_col;
  uniform vec3 u_cam;
  uniform vec2 u_vp;
  out vec4 v_col;
  void main(){
    vec2 wp = a_rect.xy + a_unit * a_rect.zw;
    vec2 sp = (wp - u_cam.xy) * u_cam.z + u_vp * 0.5;
    vec2 ndc = (sp / u_vp) * 2.0 - 1.0;
    gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
    v_col = a_col;
  }`;
  const fsSrc = `#version 300 es
  precision mediump float;
  in vec4 v_col;
  out vec4 outColor;
  void main(){ outColor = v_col; }`;
  const vsLineSrc = `#version 300 es
  layout(location=0) in vec2 a_pos;
  layout(location=1) in vec4 a_col;
  uniform vec3 u_cam;
  uniform vec2 u_vp;
  out vec4 v_col;
  void main(){
    vec2 sp = (a_pos - u_cam.xy) * u_cam.z + u_vp * 0.5;
    vec2 ndc = (sp / u_vp) * 2.0 - 1.0;
    gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
    v_col = a_col;
  }`;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
    return sh;
  };
  const link = (vs, fs) => {
    const p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    return p;
  };
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  const vsN = compile(gl.VERTEX_SHADER, vsNodeSrc);
  const vsL = compile(gl.VERTEX_SHADER, vsLineSrc);
  if (!fs || !vsN || !vsL) return null;
  const progN = link(vsN, fs), progL = link(vsL, fs);
  if (!progN || !progL) return null;

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);

  const instBuf = gl.createBuffer();
  const lineBuf = gl.createBuffer();
  const vaoN = gl.createVertexArray();
  const vaoL = gl.createVertexArray();

  gl.bindVertexArray(vaoN);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
  gl.vertexAttribDivisor(2, 1);

  gl.bindVertexArray(vaoL);
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8); // colour after the two position floats

  gl.bindVertexArray(null);

  const uCamN = gl.getUniformLocation(progN, 'u_cam');
  const uVpN = gl.getUniformLocation(progN, 'u_vp');
  const uCamL = gl.getUniformLocation(progL, 'u_cam');
  const uVpL = gl.getUniformLocation(progL, 'u_vp');
  let nodeCount = 0, lineVerts = 0;

  return {
    kind: 'webgl2',
    upload(nodes, edges, palette, families = []) {
      nodeCount = nodes.length;
      const nData = new Float32Array(nodeCount * 8);
      for (let i = 0; i < nodeCount; i++) {
        const n = nodes[i], c = palette.rgba[nodeToneToken(n)] || LOD_DEFAULT_COLOR;
        const off = i * 8;
        nData[off] = n.x; nData[off + 1] = n.y; nData[off + 2] = n.w; nData[off + 3] = n.h;
        nData[off + 4] = c[0]; nData[off + 5] = c[1]; nData[off + 6] = c[2]; nData[off + 7] = c[3];
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
      gl.bufferData(gl.ARRAY_BUFFER, nData, gl.STATIC_DRAW);

      // a box (family) is four segments, drawn in the line pass: its outline
      const loops = families.filter(f => f && Number.isFinite(f.x)).map(f => ({ pts: [[f.x, f.y], [f.x + f.w, f.y], [f.x + f.w, f.y + f.h], [f.x, f.y + f.h], [f.x, f.y]], box: true }));
      edges = [...loops, ...edges];
      let segs = 0;
      for (let i = 0; i < edges.length; i++) {
        const pts = edges[i] && edges[i].pts;
        if (pts && pts.length > 1) segs += pts.length - 1;
      }
      lineVerts = segs * 2;
      const lData = new Float32Array(lineVerts * 6);
      let p = 0;
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i], pts = e && e.pts;
        if (!pts || pts.length < 2) continue;
        const c = (e.box ? palette.rgba['--um-border-2'] : palette.rgba[edgeToneToken(e)]) || LOD_DEFAULT_EDGE;
        for (let k = 1; k < pts.length; k++) {
          lData[p++] = pts[k - 1][0]; lData[p++] = pts[k - 1][1];
          lData[p++] = c[0]; lData[p++] = c[1]; lData[p++] = c[2]; lData[p++] = c[3];
          lData[p++] = pts[k][0]; lData[p++] = pts[k][1];
          lData[p++] = c[0]; lData[p++] = c[1]; lData[p++] = c[2]; lData[p++] = c[3];
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, lData, gl.STATIC_DRAW);
    },
    draw(cam, W, H, bg) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(bg[0], bg[1], bg[2], bg[3]);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      if (lineVerts > 0) {
        gl.useProgram(progL);
        gl.uniform3f(uCamL, cam.cx, cam.cy, cam.k);
        gl.uniform2f(uVpL, W, H);
        gl.bindVertexArray(vaoL);
        gl.drawArrays(gl.LINES, 0, lineVerts);
      }
      if (nodeCount > 0) {
        gl.useProgram(progN);
        gl.uniform3f(uCamN, cam.cx, cam.cy, cam.k);
        gl.uniform2f(uVpN, W, H);
        gl.bindVertexArray(vaoN);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, nodeCount);
      }
      gl.bindVertexArray(null);
    },
    destroy() {
      try { gl.deleteBuffer(quadBuf); gl.deleteBuffer(instBuf); gl.deleteBuffer(lineBuf); gl.deleteVertexArray(vaoN); gl.deleteVertexArray(vaoL); } catch (_) {}
    },
  };
}

class LodRenderer {
  constructor(options = {}) {
    this.host = options.host || null;
    this.stage = options.stage || null;
    this.canvas = options.canvas || null;
    this.mode = options.renderer || 'auto';
    this.lodThreshold = Number.isFinite(options.lodThreshold) ? options.lodThreshold : 400;
    this.onNear = typeof options.onNear === 'function' ? options.onNear : null;
    this.grid = new SpatialGrid(options.cellSize || 256);
    this.geo = null;
    this.palette = null;
    this.gl = null;
    this.ctx2d = null;
    this.lastTier = null;
    this.lastStats = { tier: 'near', backend: 'svg', visibleNodes: 0, visibleEdges: 0, totalNodes: 0 };
    this._buckets = new Map();
    this._packedX = new Float32Array(0);
    this._packedY = new Float32Array(0);
    this._packedW = new Float32Array(0);
    this._packedH = new Float32Array(0);
    this._packedTok = [];
    if (this.mode === 'canvas' || this.mode === 'webgl' || this.canvas) {
      this._initContexts();
    }
  }

  _initContexts() {
    if (!this.canvas && this.stage && this.stage.ownerDocument && typeof this.stage.ownerDocument.createElement === 'function') {
      const c = this.stage.ownerDocument.createElement('canvas');
      c.className = 'um-lod';
      if (typeof c.setAttribute === 'function') c.setAttribute('aria-hidden', 'true');
      if (typeof this.stage.insertBefore === 'function') {
        this.stage.insertBefore(c, this.stage.firstChild || null);
      } else if (typeof this.stage.appendChild === 'function') {
        this.stage.appendChild(c);
      }
      this.canvas = c;
    }
    if (!this.canvas) return;
    if (this.mode === 'webgl' && !this.gl) { // only when asked for: a canvas holds one kind of context, and auto's mid tier draws in 2D
      this.gl = createWebGLBackend(this.canvas);
    }
    if (!this.gl && !this.ctx2d && typeof this.canvas.getContext === 'function') {
      try { this.ctx2d = this.canvas.getContext('2d'); } catch (_) { this.ctx2d = null; }
    }
  }

  refreshPalette() {
    if (!this.canvas && !this.gl && !this.ctx2d && this.mode !== 'canvas' && this.mode !== 'webgl' && !(this.geo && this.shouldEngage(this.geo))) return;
    this.palette = resolvePalette(this.host);
    if (this.gl && this.geo) this.gl.upload(this.geo.nodes || [], this.geo.edges || [], this.palette, this.geo.families || []);
  }

  setGeo(geo) {
    this.geo = geo || { nodes: [], edges: [], families: [], bounds: { x: 0, y: 0, w: 400, h: 300 } };
    const nodes = this.geo.nodes || [], edges = this.geo.edges || [];
    const avgW = nodes.length ? nodes.reduce((s, n) => s + (n.w || 160), 0) / nodes.length : 160;
    this.grid = new SpatialGrid(Math.max(128, Math.round(avgW * 1.5)));
    this.grid.build(nodes, edges);

    const nLen = nodes.length;
    this._packedX = new Float32Array(nLen);
    this._packedY = new Float32Array(nLen);
    this._packedW = new Float32Array(nLen);
    this._packedH = new Float32Array(nLen);
    this._packedTok = new Array(nLen);
    this._buckets.clear();
    for (let i = 0; i < nLen; i++) {
      const n = nodes[i];
      this._packedX[i] = n.x;
      this._packedY[i] = n.y;
      this._packedW[i] = n.w;
      this._packedH[i] = n.h;
      const tok = nodeToneToken(n);
      this._packedTok[i] = tok;
      let list = this._buckets.get(tok);
      if (!list) { list = []; this._buckets.set(tok, list); }
      list.push(i);
    }
    if (this.shouldEngage(this.geo) || this.canvas) this._initContexts();
    if (this.gl) {
      if (!this.palette) this.palette = resolvePalette(this.host);
      this.gl.upload(nodes, edges, this.palette, this.geo.families || []);
    }
    this.lastTier = null;
  }

  setMode(mode) {
    this.mode = mode || 'auto';
    if (this.mode === 'canvas' || this.mode === 'webgl' || (this.geo && this.shouldEngage(this.geo))) {
      this._initContexts();
    }
    if (this.mode === 'webgl' && !this.gl && this.canvas) {
      this.gl = createWebGLBackend(this.canvas);
      if (this.gl && this.geo) {
        if (!this.palette) this.palette = resolvePalette(this.host);
        this.gl.upload(this.geo.nodes || [], this.geo.edges || [], this.palette, this.geo.families || []);
      }
    }
  }

  shouldEngage(geo = this.geo) {
    if (!geo) return false;
    if (this.mode === 'svg') return false;
    if (this.mode === 'canvas' || this.mode === 'webgl') return true;
    const total = (geo.nodes || []).length;
    return total >= this.lodThreshold || !!(geo.lodHint && geo.lodHint.mode === 'lod');
  }

  hitTest(wx, wy) {
    return this.grid.hitTest(wx, wy);
  }

  renderFrame(cam, size = [800, 500]) {
    if (!this.geo) return this.lastStats;
    const [W, H] = size;
    const k = Math.max(0.01, cam.k || 1);
    const minX = cam.cx - W / (2 * k), minY = cam.cy - H / (2 * k);
    const maxX = cam.cx + W / (2 * k), maxY = cam.cy + H / (2 * k);
    const visNodes = this.grid.queryNodes(minX, minY, maxX, maxY);
    const totalNodes = (this.geo.nodes || []).length;
    const tier = tierFor(k, visNodes.length, this.mode);
    if (tier !== 'near' && !this.gl && !this.ctx2d) this._initContexts();
    if (tier !== 'near' && !this.palette) this.palette = resolvePalette(this.host);

    if (this.canvas) {
      const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? Math.min(2, window.devicePixelRatio) : 1;
      const cw = Math.max(1, Math.round(W * dpr)), ch = Math.max(1, Math.round(H * dpr));
      if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw; this.canvas.height = ch;
      }
      if (this.canvas.style) this.canvas.style.display = tier === 'near' ? 'none' : 'block';
    }

    if (tier === 'near') {
      const visEdges = this.grid.queryEdges(minX, minY, maxX, maxY);
      if (this.onNear) this.onNear(visNodes, visEdges, { minX, minY, maxX, maxY, k });
      this.lastTier = tier;
      return (this.lastStats = { tier: 'near', backend: 'svg', visibleNodes: visNodes.length, visibleEdges: visEdges.length, totalNodes });
    }

    if (tier === 'far' && this.gl) {
      const bg = this.palette.rgba['--um-stage-bg'] || LOD_DEFAULT_BG;
      this.gl.draw({ cx: cam.cx, cy: cam.cy, k }, W, H, bg);
      this.lastTier = tier;
      return (this.lastStats = { tier: 'far', backend: 'webgl2', visibleNodes: visNodes.length, visibleEdges: (this.geo.edges || []).length, totalNodes });
    }

    const ctx = this.ctx2d || (this.canvas && typeof this.canvas.getContext === 'function' ? (this.ctx2d = this.canvas.getContext('2d')) : null);
    if (!ctx) {
      this.lastTier = tier;
      return (this.lastStats = { tier, backend: 'canvas2d-noop', visibleNodes: visNodes.length, visibleEdges: 0, totalNodes });
    }

    const dpr = this.canvas ? this.canvas.width / Math.max(1, W) : 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.translate(W / 2 - cam.cx * k, H / 2 - cam.cy * k);
    ctx.scale(k, k);

    const nodes = this.geo.nodes || [], edges = this.geo.edges || [];
    const css = this.palette.css;
    const visEdges = tier === 'far' && totalNodes <= 10000 ? null : this.grid.queryEdges(minX, minY, maxX, maxY);

    // Draw edges batched cleanly
    ctx.lineWidth = Math.max(1, 1.4 / Math.max(0.4, k));
    ctx.strokeStyle = css['--um-arrow'] || css['--um-muted'];
    ctx.beginPath();
    if (visEdges === null) {
      for (let i = 0; i < edges.length; i++) {
        const pts = edges[i] && edges[i].pts;
        if (!pts || pts.length < 2) continue;
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
      }
    } else {
      for (let idx = 0; idx < visEdges.length; idx++) {
        const pts = edges[visEdges[idx]] && edges[visEdges[idx]].pts;
        if (!pts || pts.length < 2) continue;
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
      }
    }
    ctx.stroke();

    // the boxes (families): an outline in both tiers, the title where the cards' names show too
    const fams = this.geo.families || [];
    if (fams.length) {
      ctx.strokeStyle = css['--um-border-2'];
      ctx.beginPath();
      for (const f of fams) if (f && Number.isFinite(f.x) && f.x <= maxX && f.x + f.w >= minX && f.y <= maxY && f.y + f.h >= minY) ctx.rect(f.x, f.y, f.w, f.h);
      ctx.stroke();
    }

    if (tier === 'far') {
      // Far tier: batched fillRect per color bucket (minimal state switches)
      const px = this._packedX, py = this._packedY, pw = this._packedW, ph = this._packedH;
      if (visNodes.length >= totalNodes * 0.7) {
        for (const [tok, indices] of this._buckets) {
          ctx.fillStyle = css[tok] || css['--um-slate'];
          for (let i = 0; i < indices.length; i++) {
            const idx = indices[i];
            ctx.fillRect(px[idx], py[idx], pw[idx], ph[idx]);
          }
        }
      } else {
        for (let i = 0; i < visNodes.length; i++) {
          const idx = visNodes[i];
          ctx.fillStyle = css[this._packedTok[idx]] || css['--um-slate'];
          ctx.fillRect(px[idx], py[idx], pw[idx], ph[idx]);
        }
      }
      this.lastTier = tier;
      return (this.lastStats = { tier: 'far', backend: 'canvas2d', visibleNodes: visNodes.length, visibleEdges: visEdges === null ? edges.length : visEdges.length, totalNodes });
    }

    // Mid tier: culled card bodies + borders + labels
    const showText = k >= 0.45 && visNodes.length <= 600;
    const panelCss = css['--um-panel'];
    const borderCss = css['--um-border-2'];
    const textCss = css['--um-text'];
    ctx.lineWidth = Math.max(1, 1.4 / k);
    for (let i = 0; i < visNodes.length; i++) {
      const n = nodes[visNodes[i]];
      ctx.fillStyle = panelCss;
      ctx.fillRect(n.x, n.y, n.w, n.h);
      ctx.strokeStyle = css[this._packedTok[visNodes[i]]] || borderCss;
      ctx.strokeRect(n.x, n.y, n.w, n.h);
      ctx.fillRect(n.x, n.y, 4, n.h);
    }
    if (showText) {
      ctx.fillStyle = css['--um-muted'];
      ctx.font = '600 11px sans-serif';
      ctx.textBaseline = 'alphabetic';
      for (const f of fams) if (f && Number.isFinite(f.x) && f.x <= maxX && f.x + f.w >= minX && f.y <= maxY && f.y + f.h >= minY) ctx.fillText(String(f.label || f.id).slice(0, 40), f.x + 12, f.y + 18, Math.max(20, f.w - 24));
      ctx.fillStyle = textCss;
      ctx.font = '600 12px sans-serif';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < visNodes.length; i++) {
        const n = nodes[visNodes[i]];
        if (n.label) ctx.fillText(String(n.label).slice(0, 28), n.x + 12, n.y + n.h / 2, Math.max(20, n.w - 20));
      }
    }
    this.lastTier = tier;
    return (this.lastStats = { tier: 'mid', backend: 'canvas2d', visibleNodes: visNodes.length, visibleEdges: visEdges.length, totalNodes });
  }

  destroy() {
    if (this.gl) { this.gl.destroy(); this.gl = null; }
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.canvas = null;
    this.ctx2d = null;
  }
}

export { LodRenderer, SpatialGrid, resolvePalette, tierFor };
