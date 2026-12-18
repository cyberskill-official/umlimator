#!/usr/bin/env node
/**
 * Air-gapped HTTP server entrypoint for @cyberskill/umlimator-hub.
 *
 * Environment:
 *   PORT, HOST                  where to listen (default 0.0.0.0:8080)
 *   UMLIMATOR_OFFLINE           '0' allows outbound calls; anything else keeps the hub offline
 *   UMLIMATOR_REQUIRE_AUTH      '0' turns authentication off; anything else requires it
 *   UMLIMATOR_ANONYMOUS_ROLE    with auth off, the role a request without credentials gets
 *                               (viewer, editor, reviewer or admin; default viewer)
 *   UMLIMATOR_JWT_SECRET        HS256 shared secret for OIDC bearer tokens
 *   UMLIMATOR_JWT_PUBLIC_KEY    PEM public key (RS256 or EdDSA); or UMLIMATOR_JWT_PUBLIC_KEY_FILE
 *   UMLIMATOR_JWT_JWKS          JWKS JSON ({"keys": [...]}); or UMLIMATOR_JWT_JWKS_FILE (no URL: the hub stays offline)
 *   UMLIMATOR_JWT_ISSUER        expected iss claim (optional)
 *   UMLIMATOR_JWT_AUDIENCE      expected aud claim; required with a public key or JWKS (an IdP key
 *                               signs tokens for many apps, so without it any of them would be accepted)
 *
 * Every bearer token must carry exp.
 *
 * Storage is in memory (InMemoryStorage): models live in one process, so run a single replica.
 */
import { createPublicKey } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHubServer } from './server.js';
import { ROLES, SUPPORTED_ASYMMETRIC_KEY_TYPES, supportedJwks } from './auth.js';

/** The jwt option of createHubServer() from the environment, or null when no verification key is set. */
export function jwtConfigFromEnv(env = process.env) {
  const read = (name) => {
    if (env[name]) return env[name];
    if (env[`${name}_FILE`]) return readFileSync(env[`${name}_FILE`], 'utf8');
    return null;
  };
  const secret = env.UMLIMATOR_JWT_SECRET || null;
  const publicKey = read('UMLIMATOR_JWT_PUBLIC_KEY');
  const jwksText = read('UMLIMATOR_JWT_JWKS');
  const given = [secret, publicKey, jwksText].filter(Boolean).length;
  if (given === 0) return null;
  if (given > 1) {
    throw new Error('set only one of UMLIMATOR_JWT_SECRET, UMLIMATOR_JWT_PUBLIC_KEY(_FILE) and UMLIMATOR_JWT_JWKS(_FILE)');
  }
  const config = {};
  if (jwksText) {
    let jwks;
    try {
      jwks = JSON.parse(jwksText);
    } catch {
      throw new Error('UMLIMATOR_JWT_JWKS is not JSON');
    }
    if (!jwks || !Array.isArray(jwks.keys)) throw new Error('UMLIMATOR_JWT_JWKS has no "keys" list');
    if (jwks.keys.some(k => k && typeof k === 'object' && k.d !== undefined)) {
      throw new Error('UMLIMATOR_JWT_JWKS holds a private key ("d"): give only public keys');
    }
    // Keep only keys verifyJwt can use for signatures; a JWKS with none would make every token fail.
    const keys = supportedJwks(jwks);
    if (keys.length === 0) {
      throw new Error('UMLIMATOR_JWT_JWKS has no usable signing key (RSA, OKP Ed25519/Ed448 or oct, with "use" unset or "sig")');
    }
    for (const k of keys) {
      try {
        if (k.kty !== 'oct') createPublicKey({ key: k, format: 'jwk' });
      } catch (err) {
        throw new Error(`UMLIMATOR_JWT_JWKS key ${k.kid ? `"${k.kid}" ` : ''}does not parse: ${err.message}`);
      }
    }
    config.jwks = { ...jwks, keys };
  } else if (publicKey) {
    // Parse it now: text that is not a public key must stop startup, never fall
    // through to verifyJwt as a string, where it would read as an HS256 secret
    // and let anyone who knows the (public) key text sign admin tokens.
    // createPublicKey() would derive the public half from a private key: refuse private
    // key text, which does not belong in the hub's configuration.
    if (/PRIVATE KEY/.test(publicKey)) {
      throw new Error('UMLIMATOR_JWT_PUBLIC_KEY holds a private key: give the public key only');
    }
    let keyObject;
    try {
      keyObject = createPublicKey(publicKey);
    } catch (err) {
      throw new Error(`UMLIMATOR_JWT_PUBLIC_KEY is not a PEM public key (RS256 or EdDSA): ${err.message}`);
    }
    if (keyObject.type !== 'public') throw new Error('UMLIMATOR_JWT_PUBLIC_KEY must be a public key');
    if (!SUPPORTED_ASYMMETRIC_KEY_TYPES.includes(keyObject.asymmetricKeyType)) {
      throw new Error(`UMLIMATOR_JWT_PUBLIC_KEY is a ${keyObject.asymmetricKeyType} key; the hub verifies RS256 (RSA) and EdDSA (Ed25519, Ed448) only`);
    }
    config.key = keyObject;
  } else {
    config.key = secret;
  }
  if (env.UMLIMATOR_JWT_ISSUER) config.issuer = env.UMLIMATOR_JWT_ISSUER;
  if (env.UMLIMATOR_JWT_AUDIENCE) config.audience = env.UMLIMATOR_JWT_AUDIENCE;
  if ((publicKey || jwksText) && !config.audience) {
    throw new Error('UMLIMATOR_JWT_AUDIENCE is required with UMLIMATOR_JWT_PUBLIC_KEY or UMLIMATOR_JWT_JWKS');
  }
  return config;
}

/**
 * The subject a request without credentials acts as when authentication is off.
 * Least privilege by default (viewer); an unknown role stops startup rather than granting nothing or everything.
 */
export function anonymousSubjectFromEnv(env = process.env) {
  const role = (env.UMLIMATOR_ANONYMOUS_ROLE || 'viewer').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(ROLES, role)) {
    throw new Error(`UMLIMATOR_ANONYMOUS_ROLE must be one of ${Object.keys(ROLES).join(', ')}; got "${role}"`);
  }
  return { sub: 'anonymous', email: 'anonymous', roles: [role], clearance: 'internal', contractor: false };
}

/** createHubServer()'s options from the environment. */
export function hubOptionsFromEnv(env = process.env) {
  const requireAuth = env.UMLIMATOR_REQUIRE_AUTH !== '0';
  const options = {
    offline: env.UMLIMATOR_OFFLINE !== '0',
    requireAuth,
    jwt: jwtConfigFromEnv(env)
  };
  if (!requireAuth) options.defaultSubject = anonymousSubjectFromEnv(env);
  return options;
}

async function main() {
  const port = Number(process.env.PORT || 8080);
  const host = process.env.HOST || '0.0.0.0';
  const options = hubOptionsFromEnv(process.env);
  const hub = createHubServer(options);

  const addr = await hub.listen(port, host);
  console.log(JSON.stringify({
    event: 'hub.listening',
    host: addr.address,
    port: addr.port,
    offline: hub.offline,
    auth: options.jwt ? 'jwt' : (options.requireAuth ? 'unconfigured' : 'off'),
    storage: 'memory'
  }));
  if (options.requireAuth && !options.jwt) {
    console.error(JSON.stringify({
      event: 'hub.auth.unconfigured',
      message: 'UMLIMATOR_REQUIRE_AUTH is on but no UMLIMATOR_JWT_* key is set: every route but /healthz and /readyz answers 401'
    }));
  }

  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, async () => {
      await hub.close();
      process.exit(0);
    });
  }
}

const self = fileURLToPath(import.meta.url);
let invoked = null;
try {
  invoked = process.argv[1] ? realpathSync(process.argv[1]) : null;
} catch {
  invoked = null;
}
if (invoked === realpathSync(self)) {
  await main();
}
