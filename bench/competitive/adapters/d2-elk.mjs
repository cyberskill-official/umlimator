// D2 with its bundled ELK layout engine: identical to d2.mjs except for `--layout elk`.
import { D2_BIN, meta as base } from './d2.mjs';

export { toSource, ready, extract } from './d2.mjs';
export const meta = {
  ...base,
  tool: 'd2-elk',
  config: 'official release binary, --layout elk (bundled ELK, layered), default theme, no sketch; direction from the hint',
};
export function cmd(srcPath, outPath) { return [D2_BIN, '--layout', 'elk', srcPath, outPath]; }
