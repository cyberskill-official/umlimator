# `@cyberskill/umlimator-react`

Official zero-dependency, SSR-safe React 18/19 component and hook for [Umlimator](https://cyberskill-official.github.io/umlimator/).

## Usage

```jsx
import { UmlimatorDiagram } from '@cyberskill/umlimator-react';
import '@cyberskill/umlimator/theme.css';

export function ArchitectureView({ model }) {
  return (
    <UmlimatorDiagram
      model={model}
      view="system"
      minimap
      height={520}
      onSelect={(e) => console.log('Selected:', e.target)}
      onOpen={(e) => console.log('Open view:', e.view)}
      onViewChange={(e) => console.log('View changed:', e.view)}
      onEdit={(e) => console.log('Edit commands:', e.commands)}
      onState={(e) => console.log('State:', e.state)}
    />
  );
}
```

### Hook (`useUmlimator`)

```js
import { createElement } from 'react';
import { useUmlimator } from '@cyberskill/umlimator-react';

export function CustomDiagram({ model }) {
  const { containerRef, fit, zoomTo, toSVG } = useUmlimator({ model, minimap: true });
  return createElement('div', null, [
    createElement('button', { key: 'fit', onClick: () => fit() }, 'Fit'),
    createElement('button', { key: 'zoom', onClick: () => zoomTo('api') }, 'Focus API'),
    createElement('div', { key: 'canvas', ref: containerRef, style: { height: 500 } }),
  ]);
}
```

- **Zero runtime dependencies** (`< 10 KB` gzipped, no JSX build required).
- **SSR-safe**: guards `typeof document === 'undefined'` and outputs an SSR placeholder `<div>`.
