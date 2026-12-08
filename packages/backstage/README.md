# `@cyberskill/umlimator-backstage`

Spotify Backstage IDP plugin providing `EntityUmlimatorCard` and `UmlimatorCatalogProcessor` for `catalog-info.yaml` entities.

## `catalog-info.yaml`

```yaml
apiVersion: backstage.io/v1alpha1
kind: System
metadata:
  name: checkout-platform
  annotations:
    umlimator.dev/model: ./architecture/checkout.umlimator.json
    umlimator.dev/view: system-overview
    umlimator.dev/skin: editorial-light
```

## Exports

- `EntityUmlimatorCard`: Entity overview card rendering inline or fetched Umlimator models cleanly (SSR-safe).
- `UmlimatorCatalogProcessor`: Catalog processor that parses `umlimator.dev/model`, indexes view metadata into `umlimator.dev/views`, and emits `dependsOn` relations for federated `urn:service:*` nodes.
- `isUmlimatorAvailable`, `parseEntityUmlimatorSpec`, `umlimatorPlugin`.
