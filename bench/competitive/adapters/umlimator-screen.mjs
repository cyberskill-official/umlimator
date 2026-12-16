// umlimator with its two opt-in view options for a picture read on a screen: identical to umlimator.mjs except that the
// one view asks for compact cards (`density: "compact"`) and a screen-shaped layout (`aspect: "screen"`).
import { meta as base, toSource as plain } from './umlimator.mjs';

export { cmd, cmdValidated, ready, extract } from './umlimator.mjs';
export const meta = {
  ...base,
  tool: 'umlimator-screen',
  config: `${base.config}; the view sets density "compact" and aspect "screen" (both opt-in)`,
};
export function toSource(g) {
  const model = JSON.parse(plain(g).text);
  Object.assign(model.views[0], { density: 'compact', aspect: 'screen' });
  return { ext: 'json', text: JSON.stringify(model, null, 1) };
}
