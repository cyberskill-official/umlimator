#!/usr/bin/env node
/**
 * Air-gapped HTTP server entrypoint for @cyberskill/umlimator-hub.
 */
import { createHubServer } from './server.js';

const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || '0.0.0.0';
const offline = process.env.UMLIMATOR_OFFLINE !== '0';

const hub = createHubServer({
  offline,
  requireAuth: process.env.UMLIMATOR_REQUIRE_AUTH !== '0'
});

const addr = await hub.listen(port, host);
console.log(JSON.stringify({
  event: 'hub.listening',
  host: addr.address,
  port: addr.port,
  offline: hub.offline
}));

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    await hub.close();
    process.exit(0);
  });
}
