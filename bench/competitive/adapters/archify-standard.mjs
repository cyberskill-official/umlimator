// Archify with its documented dense profile (`--quality standard`, meta.quality_profile "standard"). Variant of archify.mjs.
import { make } from './archify.mjs';
export const { meta, toSource, cmd, cmdValidated, ready, extract } = make('standard');
