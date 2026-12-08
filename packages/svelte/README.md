# `@cyberskill/umlimator-svelte`

Official zero-dependency, SSR-safe Svelte action (`use:umlimatorAction`) and component (`UmlimatorDiagram.svelte`) for [Umlimator](https://cyberskill-official.github.io/umlimator/).

## Usage

### Action (`use:umlimatorAction`)

```svelte
<script>
  import { umlimatorAction } from '@cyberskill/umlimator-svelte';
  export let model;
</script>

<div
  style="width:100%;height:520px"
  use:umlimatorAction={{
    model,
    minimap: true,
    onSelect: (e) => console.log('select', e),
    onOpen: (e) => console.log('open', e),
    onViewChange: (e) => console.log('viewchange', e),
    onEdit: (e) => console.log('edit', e),
    onState: (e) => console.log('state', e),
  }}
></div>
```

### Component (`UmlimatorDiagram.svelte`)

```svelte
<script>
  import UmlimatorDiagram from '@cyberskill/umlimator-svelte/UmlimatorDiagram.svelte';
  export let model;
</script>

<UmlimatorDiagram {model} view="main" minimap height={520} on:select={(e) => console.log(e.detail)} />
```

- **Zero runtime dependencies** (`< 10 KB` gzipped).
- **SSR-safe**: guards `typeof document === 'undefined'`.
