# `@cyberskill/umlimator-vue`

Official zero-dependency, SSR-safe Vue 3 component and composable for [Umlimator](https://cyberskill-official.github.io/umlimator/).

## Usage

```vue
<script setup>
import { ref } from 'vue';
import { UmlimatorDiagram } from '@cyberskill/umlimator-vue';
import '@cyberskill/umlimator/theme.css';

const model = ref({ nodes: [{ id: 'api', label: 'API' }], views: [{ id: 'main', nodeIds: ['api'] }] });
</script>

<template>
  <UmlimatorDiagram
    :model="model"
    view="main"
    minimap
    :height="520"
    @select="(e) => console.log('select', e)"
    @open="(e) => console.log('open', e)"
    @viewchange="(e) => console.log('viewchange', e)"
    @edit="(e) => console.log('edit', e)"
    @state="(e) => console.log('state', e)"
  />
</template>
```

### Composable (`useUmlimator`)

```js
import { ref } from 'vue';
import { useUmlimator } from '@cyberskill/umlimator-vue';

const model = ref({ nodes: [], views: [] });
const { containerRef, fit, zoomTo, update, destroy } = useUmlimator({ model, minimap: true });
```

- **Zero runtime dependencies** (`< 10 KB` gzipped).
- **SSR-safe**: guards `typeof document === 'undefined'` cleanly.
