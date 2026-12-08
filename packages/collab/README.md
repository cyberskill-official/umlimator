# `@cyberskill/umlimator-collab`

Enterprise L3 multiplayer collaboration for Umlimator (`schemaVersion: 2 | 3`).

## Features

- **CRDT Adapter (`./crdt`)**: Deterministic `CollabSession` mapping `apply(model, commands)` transactions onto conflict-free CRDT operations (LWW-Element-Set + causal RGA list ordering) with state-vector delta sync, `views[].layout` pin preservation, clean Git-diffable JSON export (`toGitJson`), and optional `Y.Doc` bridge (`yjs` peerDependency loaded via dynamic `import('yjs')`).
- **Presence & Live Cursors (`./presence`)**: High-throughput `PresenceManager` supporting 50+ concurrent cursors (`{ clientId, user: { name, color, avatar? }, viewId, cursor: { x, y }, selection: Ref | null, updatedAt }`) with sub-50ms incremental merge/broadcast.
- **Anchored Comments (`./comments`)**: `CommentStore` anchoring review threads & replies directly to Umlimator `Ref` (`node`, `edge`, `member`, `view`, `container`, `badge`, `chip`) with resolve/reopen and CRDT state merge.
- **Approval Sign-off Workflow (`./workflow`)**: Baseline lifecycle state machine (`'draft' | 'review' | 'approved' | 'deprecated'`) with canonical SHA-256 baseline digest verification (`node:crypto`) and tamper detection.

## Quick Start

```js
import { CollabSession, PresenceManager, CommentStore, ApprovalWorkflow } from '@cyberskill/umlimator-collab';

const sessionA = new CollabSession({ clientId: 'alice', model: baseModel });
const sessionB = new CollabSession({ clientId: 'bob', model: baseModel });

const updateA = sessionA.applyLocal([{ op: 'set', id: 'api', path: 'label', value: 'Gateway' }]);
const updateB = sessionB.applyLocal([{ op: 'set', view: 'overview', path: ['layout', 'db'], value: [2, 1] }]);

sessionA.applyUpdate(updateB);
sessionB.applyUpdate(updateA);
// sessionA.getModel() and sessionB.getModel() converge deterministically!
```
