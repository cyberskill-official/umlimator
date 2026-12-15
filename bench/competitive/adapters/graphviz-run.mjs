// node graphviz-run.mjs in.dot out.svg : what `dot -Tsvg in.dot -o out.svg` does, through the WASM build.
// A syntax error throws, so the process exits 1 with Graphviz's message on stderr.
import { readFileSync, writeFileSync } from 'node:fs';
import { Graphviz } from '../deps/graphviz/node_modules/@hpcc-js/wasm-graphviz/dist/index.js';

const [src, out] = process.argv.slice(2);
const graphviz = await Graphviz.load();
writeFileSync(out, graphviz.layout(readFileSync(src, 'utf8'), 'svg', 'dot'));
