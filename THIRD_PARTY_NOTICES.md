# Third-party notices

umlimator contains, or builds on, the work below. Each entry says what is used and under which licence.

1. super-board `/visual` (MIT): the engine in `lib/` and `engine/`. Its own notices for BuilderIO/skills and archify follow,
   kept as super-board wrote them, with one note added on archify's later licence change.
2. caru-ini/stack-diagram (MIT): `tools/fetch_icons.py` and the rules for brand logos.
3. Lucide (ISC, some icons MIT from Feather): the line icons in `icons/`.
4. `@cyberskill/design` (its `package.json` says `UNLICENSED`) and the three typefaces it carries (SIL Open Font License 1.1): the documentation site built from `docs/` only, not the npm package.
5. Brand logos: not distributed with umlimator (see the last section).

## EricTechPro/super-board, `/visual` skill

`src/` (built into `lib/umlimator.js`) and `engine/assets/template.html` derive from super-board's `skills/visual/assets/template.html`
at commit `d0b7d5a` (29 Oct 2026), modified by umlimator (the changes are in its git history and `docs/module-api.md`);
`engine/scripts/visual.py` and `engine/references/` are copied from that commit unmodified. Source:
https://github.com/EricTechPro/super-board

MIT License

Copyright (c) 2026 Eric Tech

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

super-board's own third-party notice for `/visual`, as it ships it:

`/visual` adapts ideas from two MIT-licensed projects. No source file is copied
whole; the borrowed parts are named below so the attribution is precise.

## BuilderIO/skills (visual-recap, visual-plan)

Adapted from BuilderIO/skills (MIT): the per-mode section list, the recap and
plan quality bar, the grounding and secret-redaction rules, and the
"Key changes" + file-tree layout. `references/sections.md` carries them. The
hosted Agent-Native Plans app, MDX blocks, MCP connector, and `npx` tooling are
not used.

Source: https://github.com/BuilderIO/skills

MIT License

Copyright (c) 2026 Builder.io

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## tt-a1i/archify

Diagram style adapted from Archify (MIT): the semantic node palette (dark and
light values), the opaque-mask-under-translucent-fill node construction, the
40px grid canvas, orthogonal rounded routes with arrowhead markers, and
per-kind icons (the cloud, shield, and external-link icon paths follow
Archify's semantic sigils). `assets/template.html` re-implements these as a small inline
renderer.

Viewer UX adapted from Archify's viewer (`viewer/viewer-camera.js`, `semantic-radar.js`,
`focus.js`, `node-finder.js`, `export.js`): camera zoom and pan with fit and 100% presets
and keyboard steps, reading depths that hide detail when zoomed out (map / read / full),
a minimap with a draggable viewport, a node focus panel with upstream and downstream reach
(Archify's "Semantic Passport"), dimming of unrelated nodes on focus, a node finder, SVG and
PNG export, and the floating control-pill and toolbar look. These are re-implemented from
scratch in `assets/template.html`; no Archify source file is copied. The edge router follows
the approach of Archify's `renderers/shared/route-quality.mjs` (`shortestOrthogonalGridRoute`)
and `renderers/architecture/routing.mjs`: one port per edge spread along the node side in the
order of the far ends, a sparse orthogonal visibility grid built from node edges plus clearance
and earlier routes plus separation, Dijkstra with a bend penalty over (cell, direction) states,
no collinear reuse of earlier routes, and labels reserved as obstacles for later routes.
Re-implemented, not copied. Drill-down views,
breadcrumbs, deep links, and the overlap check are /visual's own. Archify's JSON-IR CLI,
validators, viewer runtime, and embedded font are not bundled.

Source: https://github.com/tt-a1i/archify

Note added by umlimator (2 Nov 2026): archify moved to the Apache License 2.0 on 25 Oct 2026 (commit 9c306ee). Its
NOTICE keeps code and contributions received under MIT through commit 25cf370 under their original terms, and keeps
the historical MIT notice, reproduced below, in its LICENSE-MIT. archify itself originated from
Cocoon-AI/architecture-diagram-generator (MIT), which is why Cocoon AI appears in that notice. super-board adapted
ideas, not files, and umlimator copies none of archify's files.

MIT License

Copyright (c) 2026 tt-a1i (Archify)
Copyright (c) 2025 Cocoon AI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## caru-ini/stack-diagram

`tools/fetch_icons.py` is copied unmodified from caru-ini/stack-diagram (commit `30cbbb7`). The rules umlimator follows
for brand logos (official marks only, never recoloured, a white tile, a dark tile for a white mark, fetched rather than
bundled) are stack-diagram's. stack-diagram's bundled fonts (SIL OFL 1.1) are not used. Source:
https://github.com/caru-ini/stack-diagram

MIT License

Copyright (c) 2026 caru-ini

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Lucide icons

The line icons in `icons/` (every manifest entry whose source is `lucide`) are from Lucide, fetched from the
`lucide-static` package; `tools/fetch_icons.py` sets their stroke colour. Source: https://github.com/lucide-icons/lucide

ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

Of the icons umlimator ships, clock, database, link, lock, server, terminal and trash-2 are derived from the Feather
project, under this licence:

The MIT License (MIT)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## The documentation site: `@cyberskill/design` and its typefaces

This entry is about the site built from `docs/`. The npm package (`lib/`, `package.json`, `README.md`, `LICENSE`, `RELEASE_NOTES.md` and this file) holds no file of what follows.

The site takes its colours, type scale and fonts from `@cyberskill/design` 2026.12.1, a dependency named in `docs/package.json`. `docs/.vitepress/theme/index.js` imports the package's `tokens.css` and `fonts.css`, and the build copies the 14 font files `fonts.css` names into the site's assets. No file of the package is committed to this repository.

### The package

Its `package.json` declares `"license": "UNLICENSED"`. Its `LICENSE` file reads, in full:

```text
CyberSkill Design System — restricted rights

Copyright CyberSkill. All rights reserved except as expressly granted in
writing. The package license remains UNLICENSED; public source availability
and installation from npm do not grant a general right to use, redistribute,
modify, sublicense or publish this system.

The existing limited grant for named CyberSkill products is recorded in
docs/consumer-grant.md. Further uses require a written grant from the rights
holder. This notice does not expand or replace that instrument.

CyberSkill names, logos, Lumi, slogans and other brand assets remain reserved.
Third-party materials retain their applicable upstream licenses, identified
in THIRD-PARTY-NOTICES.md and adjacent license files. This notice does not
relicense those materials or establish rights approval for materials whose
provenance/distribution review is recorded as pending.
```

The installed package's files do not include the `docs/consumer-grant.md` that text names.

### The typefaces

The package's own `THIRD-PARTY-NOTICES.md` says the font files are unmodified Latin and Vietnamese subsets from Fontsource 5.3.0, each under the SIL Open Font License 1.1, and the package carries one licence file for each typeface (`fonts/LICENSE-*.txt`).

| Typeface | Files in the site | Copyright line of its licence file |
|---|---|---|
| Be Vietnam Pro | 10: weights 400, 500, 600 and 700, and 400 italic, each as a Latin and a Vietnamese subset | Copyright 2021 The Be Vietnam Pro Project Authors (https://github.com/bettergui/BeVietnamPro) |
| Manrope | 2: the variable weight font, as a Latin and a Vietnamese subset | Copyright 2019 The Manrope Project Authors (https://github.com/sharanda/manrope) |
| JetBrains Mono | 2: the variable weight font, as a Latin and a Vietnamese subset | Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono) |

Be Vietnam Pro's licence file gives its copyright line 18 times, 17 of them before the name of a source font file, and JetBrains Mono's gives its line twice, once before the name of its italic source file. After the copyright lines the three files hold the same text:

```text
This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

## Brand logos (not distributed)

umlimator does not ship any brand logo. `icons/manifest.json` records, for each one, where its official file is
published and a sha256; `umlimator.py render` downloads it into the user's cache the first time a model names it.
The logos are trademarks of their owners and keep their owners' terms: svgl (the project is MIT; the logos belong to
their owners), devicon (MIT), gilbarbara/logos (CC0), Microsoft's Azure and Entra architecture icons (allowed in
architecture diagrams, training material and documentation), and files published by the brands themselves. Their use
in a diagram does not imply endorsement.

The Google Cloud, Microsoft Azure and AWS architecture icon packs are not distributed either: `umlimator.py pack fetch`
downloads one into the user's cache only after its vendor's terms are shown and accepted (`icons/packs.json` pins each).
Since 16 Nov 2026 the project's GitHub Pages site, and only it, is built with the three packs fetched, their terms
accepted, so its cloud examples show the vendors' icons with their legal lines. Google Cloud and the Google Cloud logo
are trademarks of Google LLC. Amazon Web Services, AWS and the AWS service icons shown are trademarks of Amazon.com, Inc.
or its affiliates. Umlimator is not affiliated with, endorsed by or sponsored by Amazon Web Services, Google or Microsoft.
