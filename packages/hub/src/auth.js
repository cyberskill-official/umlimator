/**
 * @fileoverview Enterprise IAM & Access Control for @cyberskill/umlimator-hub:
 *   - SAML 2.0 XML Assertion Parser & XML-DSig Verifier (node:crypto)
 *   - OIDC JWT Signer & Verifier (RS256, HS256, EdDSA + JWK/JWKS via node:crypto)
 *   - SCIM 2.0 Provisioning Directory & HTTP Router (/scim/v2/Users, /scim/v2/Groups)
 *   - RBAC (viewer, editor, reviewer, admin) + ABAC & Contractor Perspective Redaction
 */

import { createHash, createHmac, createPublicKey, createSecretKey, createVerify, randomUUID, sign, timingSafeEqual, verify } from 'node:crypto';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4 !== 0) s += '=';
  return Buffer.from(s, 'base64');
}

function decodeXmlEntities(str) {
  return String(str)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function canonicalizeXmlFragment(xml) {
  return String(xml)
    .replace(/\r\n/g, '\n')
    .replace(/>\s+</g, '><')
    .trim();
}

// ---------------------------------------------------------------------------
// SAML 2.0 XML Assertion Parser, Signer & Verifier
// ---------------------------------------------------------------------------

/**
 * Parse a SAML 2.0 Assertion (raw XML or Base64-encoded Response/Assertion).
 * @param {string} xmlOrBase64
 */
export function parseSamlAssertion(xmlOrBase64) {
  if (typeof xmlOrBase64 !== 'string' || !xmlOrBase64.trim()) {
    throw new Error('SAML payload must be a non-empty string');
  }
  const trimmed = xmlOrBase64.trim();
  const xml = trimmed.startsWith('<')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8');

  const assertionMatch = xml.match(/<(?:[\w-]+:)?Assertion\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?Assertion>/);
  if (!assertionMatch) {
    throw new Error('Invalid SAML payload: missing <Assertion> element');
  }
  const assertionXml = assertionMatch[0];
  const assertionAttrs = assertionMatch[1];

  const idMatch = assertionAttrs.match(/\bID="([^"]+)"/);
  const issueInstantMatch = assertionAttrs.match(/\bIssueInstant="([^"]+)"/);
  const issuerMatch = assertionXml.match(/<(?:[\w-]+:)?Issuer\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?Issuer>/);
  const nameIdMatch = assertionXml.match(/<(?:[\w-]+:)?NameID\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?NameID>/);
  const conditionsMatch = assertionXml.match(/<(?:[\w-]+:)?Conditions\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?Conditions>/);
  const audienceMatch = assertionXml.match(/<(?:[\w-]+:)?Audience\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?Audience>/);

  let notBefore = null;
  let notOnOrAfter = null;
  if (conditionsMatch) {
    const nb = conditionsMatch[1].match(/\bNotBefore="([^"]+)"/);
    const noa = conditionsMatch[1].match(/\bNotOnOrAfter="([^"]+)"/);
    if (nb) notBefore = nb[1];
    if (noa) notOnOrAfter = noa[1];
  }

  const attributes = {};
  const attrRegex = /<(?:[\w-]+:)?Attribute\b[^>]*\bName="([^"]+)"[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?Attribute>/g;
  let attrMatch;
  while ((attrMatch = attrRegex.exec(assertionXml)) !== null) {
    const name = decodeXmlEntities(attrMatch[1]);
    const body = attrMatch[2];
    const values = [];
    const valRegex = /<(?:[\w-]+:)?AttributeValue\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?AttributeValue>/g;
    let valMatch;
    while ((valMatch = valRegex.exec(body)) !== null) {
      values.push(decodeXmlEntities(valMatch[1].trim()));
    }
    attributes[name] = values.length <= 1 ? (values[0] ?? '') : values;
  }

  const sigMatch = assertionXml.match(/<(?:[\w-]+:)?Signature\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?Signature>/);
  const signedInfoMatch = sigMatch && sigMatch[0].match(/<(?:[\w-]+:)?SignedInfo\b[^>]*>[\s\S]*?<\/(?:[\w-]+:)?SignedInfo>/);
  const sigValueMatch = sigMatch && sigMatch[0].match(/<(?:[\w-]+:)?SignatureValue\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?SignatureValue>/);
  const digestValueMatch = sigMatch && sigMatch[0].match(/<(?:[\w-]+:)?DigestValue\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?DigestValue>/);
  const sigMethodMatch = sigMatch && sigMatch[0].match(/<(?:[\w-]+:)?SignatureMethod\b[^>]*\bAlgorithm="([^"]+)"/);
  const refUriMatch = signedInfoMatch && signedInfoMatch[0].match(/<(?:[\w-]+:)?Reference\b[^>]*\bURI="([^"]*)"/);
  const assertionCount = (xml.match(/<(?:[\w-]+:)?Assertion\b/g) || []).length;

  return {
    id: idMatch ? idMatch[1] : null,
    issueInstant: issueInstantMatch ? issueInstantMatch[1] : null,
    issuer: issuerMatch ? decodeXmlEntities(issuerMatch[1].trim()) : null,
    nameId: nameIdMatch ? decodeXmlEntities(nameIdMatch[1].trim()) : null,
    notBefore,
    notOnOrAfter,
    audience: audienceMatch ? decodeXmlEntities(audienceMatch[1].trim()) : null,
    attributes,
    assertionCount,
    signature: sigMatch ? {
      raw: sigMatch[0],
      signedInfo: signedInfoMatch ? signedInfoMatch[0] : null,
      signatureValue: sigValueMatch ? sigValueMatch[1].replace(/\s+/g, '') : null,
      digestValue: digestValueMatch ? digestValueMatch[1].replace(/\s+/g, '') : null,
      algorithm: sigMethodMatch ? sigMethodMatch[1] : null,
      referenceUri: refUriMatch ? refUriMatch[1] : null
    } : null,
    assertionXml,
    rawXml: xml
  };
}

/**
 * Create a signed SAML 2.0 Assertion XML document (RSA-SHA256 enveloped signature).
 * Useful for testing and federated IdP integration harnesses.
 */
export function createSignedSamlAssertion({
  id = `_${randomUUID()}`,
  issuer = 'https://idp.enterprise.local',
  nameId = 'alice@enterprise.local',
  audience = 'https://umlimator-hub.enterprise.local',
  notBefore = new Date(Date.now() - 60_000).toISOString(),
  notOnOrAfter = new Date(Date.now() + 300_000).toISOString(),
  attributes = {},
  privateKeyPem
}) {
  if (!privateKeyPem) throw new Error('createSignedSamlAssertion requires privateKeyPem');
  const issueInstant = new Date().toISOString();
  const attrXml = Object.entries(attributes).map(([name, val]) => {
    const vals = Array.isArray(val) ? val : [val];
    const valNodes = vals.map(v => `<saml:AttributeValue>${escapeXml(String(v))}</saml:AttributeValue>`).join('');
    return `<saml:Attribute Name="${escapeXml(name)}">${valNodes}</saml:Attribute>`;
  }).join('');

  const unsignedAssertion = `<saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${escapeXml(id)}" Version="2.0" IssueInstant="${escapeXml(issueInstant)}"><saml:Issuer>${escapeXml(issuer)}</saml:Issuer><saml:Subject><saml:NameID>${escapeXml(nameId)}</saml:NameID></saml:Subject><saml:Conditions NotBefore="${escapeXml(notBefore)}" NotOnOrAfter="${escapeXml(notOnOrAfter)}"><saml:AudienceRestriction><saml:Audience>${escapeXml(audience)}</saml:Audience></saml:AudienceRestriction></saml:Conditions><saml:AttributeStatement>${attrXml}</saml:AttributeStatement></saml:Assertion>`;

  const digestValue = createHash('sha256')
    .update(canonicalizeXmlFragment(unsignedAssertion), 'utf8')
    .digest('base64');

  const signedInfo = `<ds:SignedInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/><ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/><ds:Reference URI="#${escapeXml(id)}"><ds:Transforms><ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/></ds:Transforms><ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><ds:DigestValue>${digestValue}</ds:DigestValue></ds:Reference></ds:SignedInfo>`;

  const signatureValue = sign('RSA-SHA256', Buffer.from(canonicalizeXmlFragment(signedInfo), 'utf8'), privateKeyPem).toString('base64');
  const signatureBlock = `<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#">${signedInfo}<ds:SignatureValue>${signatureValue}</ds:SignatureValue></ds:Signature>`;

  return unsignedAssertion.replace('</saml:Issuer>', `</saml:Issuer>${signatureBlock}`);
}

const ALLOWED_SAML_SIGNATURE_ALGORITHMS = Object.freeze({
  'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256': 'RSA-SHA256',
  'http://www.w3.org/2001/04/xmldsig-more#rsa-sha512': 'RSA-SHA512',
  'http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256': 'SHA256',
  'http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha512': 'SHA512'
});

/**
 * Bounded TTL + max-size replay protection cache for SAML Assertion IDs.
 */
export class ReplayCache {
  constructor({ maxSize = 10_000, ttlMs = 15 * 60 * 1000 } = {}) {
    this.maxSize = Math.max(1, Number(maxSize) || 10_000);
    this.ttlMs = Math.max(1000, Number(ttlMs) || 15 * 60 * 1000);
    /** @type {Map<string, number>} id -> expiresAtMs */
    this.entries = new Map();
  }

  get size() {
    return this.entries.size;
  }

  prune(nowMs = Date.now()) {
    for (const [id, exp] of this.entries) {
      if (exp <= nowMs) this.entries.delete(id);
    }
    while (this.entries.size > this.maxSize) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }

  has(id, nowMs = Date.now()) {
    const exp = this.entries.get(id);
    if (exp === undefined) return false;
    if (exp <= nowMs) {
      this.entries.delete(id);
      return false;
    }
    return true;
  }

  add(id, expiresAtMs, nowMs = Date.now()) {
    this.prune(nowMs);
    const exp = Number.isFinite(expiresAtMs) ? expiresAtMs : nowMs + this.ttlMs;
    if (this.entries.has(id)) this.entries.delete(id);
    this.entries.set(id, exp);
    while (this.entries.size > this.maxSize) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }
}

function isReplayCacheLike(cache) {
  return cache && typeof cache.has === 'function' && typeof cache.add === 'function';
}

/**
 * Verify a SAML 2.0 assertion's XML signature, digest, issuer, audience, timestamps, and replay ID.
 * Returns normalized subject claims ready for RBAC/ABAC authorization.
 */
export function verifySamlAssertion(xmlOrBase64, options = {}) {
  const parsed = parseSamlAssertion(xmlOrBase64);
  const nowMs = options.now instanceof Date ? options.now.getTime() : Number(options.now || Date.now());
  const skewMs = (Number(options.clockSkewSec ?? 60)) * 1000;

  if (parsed.assertionCount > 1) {
    throw new Error('SAML payload with multiple <Assertion> elements rejected (signature wrapping defense)');
  }
  if (options.issuer && parsed.issuer !== options.issuer) {
    throw new Error(`SAML issuer mismatch: expected ${options.issuer}, got ${parsed.issuer}`);
  }
  if (options.audience && parsed.audience !== options.audience) {
    throw new Error(`SAML audience mismatch: expected ${options.audience}, got ${parsed.audience}`);
  }
  if (parsed.notBefore) {
    const nb = Date.parse(parsed.notBefore);
    if (Number.isFinite(nb) && nowMs + skewMs < nb) {
      throw new Error('SAML assertion is not yet valid (NotBefore)');
    }
  }
  let expiresAtMs = nowMs + 15 * 60 * 1000;
  if (parsed.notOnOrAfter) {
    const noa = Date.parse(parsed.notOnOrAfter);
    if (Number.isFinite(noa)) {
      expiresAtMs = noa + skewMs;
      if (nowMs - skewMs >= noa) {
        throw new Error('SAML assertion has expired (NotOnOrAfter)');
      }
    }
  }
  if (isReplayCacheLike(options.seenAssertionIds)) {
    if (!parsed.id) throw new Error('SAML assertion missing ID for replay protection');
    const seen = options.seenAssertionIds instanceof ReplayCache
      ? options.seenAssertionIds.has(parsed.id, nowMs)
      : options.seenAssertionIds.has(parsed.id);
    if (seen) {
      throw new Error(`SAML assertion replay detected for ID ${parsed.id}`);
    }
  }

  if (options.requireSignature !== false) {
    if (!parsed.signature || !parsed.signature.signedInfo || !parsed.signature.signatureValue || !parsed.signature.digestValue) {
      throw new Error('SAML assertion missing XML digital signature elements');
    }
    const cryptoAlg = ALLOWED_SAML_SIGNATURE_ALGORITHMS[parsed.signature.algorithm];
    if (!cryptoAlg) {
      throw new Error(`SAML SignatureMethod algorithm not permitted: ${parsed.signature.algorithm || 'missing'}`);
    }
    const refUri = parsed.signature.referenceUri;
    const validRef = refUri !== null && (refUri === '' || (parsed.id && refUri === `#${parsed.id}`));
    if (!validRef) {
      throw new Error(`SAML <ds:Reference> URI mismatch: expected "#${parsed.id || ''}" or "", got "${refUri}"`);
    }

    const pubKey = options.publicKey || options.certificatePem;
    if (!pubKey) {
      throw new Error('SAML signature verification requires certificatePem or publicKey');
    }

    // Remove enveloped Signature element to verify DigestValue over Assertion
    const assertionWithoutSig = canonicalizeXmlFragment(
      parsed.assertionXml.replace(parsed.signature.raw, '')
    );
    const computedDigest = createHash('sha256').update(assertionWithoutSig, 'utf8').digest('base64');
    if (computedDigest !== parsed.signature.digestValue) {
      throw new Error('SAML assertion DigestValue mismatch (content tampered)');
    }

    const signedInfoCanon = canonicalizeXmlFragment(parsed.signature.signedInfo);
    const verifier = createVerify(cryptoAlg);
    verifier.update(signedInfoCanon, 'utf8');
    const sigBuf = Buffer.from(parsed.signature.signatureValue, 'base64');
    if (!verifier.verify(pubKey, sigBuf)) {
      throw new Error('SAML XML signature verification failed');
    }
  }

  if (isReplayCacheLike(options.seenAssertionIds) && parsed.id) {
    if (options.seenAssertionIds instanceof ReplayCache) {
      options.seenAssertionIds.add(parsed.id, expiresAtMs, nowMs);
    } else {
      options.seenAssertionIds.add(parsed.id);
    }
  }

  const rawRoles = parsed.attributes.roles ?? parsed.attributes.role ?? ['viewer'];
  const roles = (Array.isArray(rawRoles) ? rawRoles : [rawRoles]).map(r => String(r).toLowerCase());
  // An absent attribute is unscoped; a present one with no value is an empty scope (deny-all),
  // never "unrestricted".
  const scopeAttribute = raw => {
    if (raw === undefined || raw === null) return undefined;
    if (Array.isArray(raw)) return raw.filter(v => v !== '');
    return raw === '' ? [] : [raw];
  };
  const domains = scopeAttribute(parsed.attributes.domains ?? parsed.attributes.domain);
  const workspaces = scopeAttribute(parsed.attributes.workspaces ?? parsed.attributes.workspace);

  return {
    verified: true,
    protocol: 'saml2',
    assertionId: parsed.id,
    issuer: parsed.issuer,
    sub: parsed.nameId,
    email: parsed.attributes.email || parsed.nameId,
    roles,
    clearance: String(parsed.attributes.clearance || 'internal').toLowerCase(),
    contractor: String(parsed.attributes.contractor || 'false').toLowerCase() === 'true',
    domains,
    workspaces,
    attributes: parsed.attributes
  };
}

// ---------------------------------------------------------------------------
// OIDC JWT Signer & Verifier (RS256, HS256, EdDSA via node:crypto)
// ---------------------------------------------------------------------------

/**
 * Sign a JWT token using HS256, RS256, or EdDSA.
 */
export function signJwt(payload, key, { alg = 'RS256', kid, header = {} } = {}) {
  const jwtHeader = { alg, typ: 'JWT', ...(kid ? { kid } : {}), ...header };
  const signingInput = `${base64UrlEncode(JSON.stringify(jwtHeader))}.${base64UrlEncode(JSON.stringify(payload))}`;
  let sig;
  if (alg === 'HS256') {
    sig = createHmac('sha256', key).update(signingInput).digest();
  } else if (alg === 'RS256') {
    sig = sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), key);
  } else if (alg === 'EdDSA') {
    sig = sign(null, Buffer.from(signingInput, 'utf8'), key);
  } else {
    throw new Error(`Unsupported JWT signing algorithm: ${alg}`);
  }
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

function classifyVerificationKey(keyObj, jwk) {
  if (jwk) {
    if (jwk.kty === 'oct') return { kind: 'hs', key: keyObj, jwkAlg: jwk.alg || null };
    if (jwk.kty === 'RSA') return { kind: 'rsa', key: keyObj, jwkAlg: jwk.alg || null };
    if (jwk.kty === 'OKP') return { kind: 'eddsa', key: keyObj, jwkAlg: jwk.alg || null };
    throw new Error(`Unsupported JWK key type: ${jwk.kty}`);
  }
  if (typeof keyObj === 'object' && keyObj !== null && typeof keyObj.type === 'string') {
    if (keyObj.type === 'secret') return { kind: 'hs', key: keyObj, jwkAlg: null };
    if (keyObj.type === 'public') {
      if (keyObj.asymmetricKeyType === 'rsa' || keyObj.asymmetricKeyType === 'rsa-pss') {
        return { kind: 'rsa', key: keyObj, jwkAlg: null };
      }
      if (keyObj.asymmetricKeyType === 'ed25519' || keyObj.asymmetricKeyType === 'ed448') {
        return { kind: 'eddsa', key: keyObj, jwkAlg: null };
      }
      throw new Error(`Unsupported asymmetric key type: ${keyObj.asymmetricKeyType}`);
    }
    if (keyObj.type === 'private') {
      throw new Error('JWT verification requires a public or secret key, not a private key');
    }
  }
  const maybePem = typeof keyObj === 'string'
    ? keyObj
    : (Buffer.isBuffer(keyObj) ? keyObj.toString('utf8') : null);
  if (maybePem && /-----BEGIN\s+[A-Z0-9 ]+-----/.test(maybePem)) {
    const parsedPub = createPublicKey(maybePem);
    return classifyVerificationKey(parsedPub, null);
  }
  if (typeof keyObj === 'string' || Buffer.isBuffer(keyObj) || ArrayBuffer.isView(keyObj)) {
    return { kind: 'hs', key: keyObj, jwkAlg: null };
  }
  throw new Error('Unsupported JWT verification key format');
}

/** Asymmetric key types verifyJwt can verify with (RS256 for RSA, EdDSA for Ed25519/Ed448). */
export const SUPPORTED_ASYMMETRIC_KEY_TYPES = Object.freeze(['rsa', 'rsa-pss', 'ed25519', 'ed448']);

/**
 * The keys of a JWKS that verifyJwt can use: kty oct, RSA, or OKP with crv Ed25519/Ed448,
 * with "use" unset or "sig", and no private material ("d"). Others (encryption keys,
 * EC keys, private JWKs) are left out, so they are never tried.
 * @param {{ keys?: object[] }} jwks
 * @returns {object[]}
 */
export function supportedJwks(jwks) {
  const keys = jwks && Array.isArray(jwks.keys) ? jwks.keys : [];
  return keys.filter(k => k && typeof k === 'object'
    && (k.use === undefined || k.use === 'sig')
    && k.d === undefined
    && (k.kty === 'oct' ? typeof k.k === 'string'
      : k.kty === 'RSA' || (k.kty === 'OKP' && (k.crv === 'Ed25519' || k.crv === 'Ed448'))));
}

function resolveJwtVerificationKey(header, options) {
  let keyObj = options.key || null;
  let jwk = options.jwk || null;
  if (!jwk && options.jwks && Array.isArray(options.jwks.keys)) {
    const usable = supportedJwks(options.jwks);
    if (header.kid !== undefined) {
      jwk = usable.find(k => k.kid === header.kid) || null;
    } else if (usable.length === 1) {
      jwk = usable[0];
    } else if (usable.length > 1) {
      // Which key? Guessing would let a token pick the weakest one; require the kid.
      throw new Error('JWT has no kid and the JWKS holds more than one key');
    }
  }
  if (jwk) {
    if (jwk.kty === 'oct') {
      keyObj = createSecretKey(base64UrlDecode(jwk.k));
    } else {
      keyObj = createPublicKey({ key: jwk, format: 'jwk' });
    }
  }
  if (!keyObj) {
    throw new Error('JWT verification key/JWK not found');
  }
  return classifyVerificationKey(keyObj, jwk);
}

const KEY_KIND_DEFAULT_ALGS = Object.freeze({
  hs: ['HS256'],
  rsa: ['RS256'],
  eddsa: ['EdDSA']
});

/**
 * A domains/workspaces claim as a list: a single string becomes [string], absent stays undefined
 * (unscoped), an empty list stays [] (a scope that matches nothing), and anything else (object,
 * number, list with non-strings) is refused so that a malformed claim can never read as "no scope".
 */
function scopeClaim(payload, name) {
  const value = payload[name];
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return [value];
  if (Array.isArray(value) && value.every(v => typeof v === 'string')) return value;
  throw new Error(`JWT claim "${name}" must be a string or a list of strings`);
}

/**
 * Verify an OIDC JWT signature (RS256/HS256/EdDSA) and standard claims (iss, aud, exp, nbf).
 * Enforces strict key-type-to-algorithm binding to prevent RS256 -> HS256 algorithm confusion.
 */
export function verifyJwt(token, options = {}) {
  if (typeof token !== 'string') throw new Error('JWT token must be a string');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid JWT format');
  const [headerB64, payloadB64, sigB64] = parts;

  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
  } catch {
    throw new Error('Invalid JWT header or payload encoding');
  }

  const alg = header.alg;
  if (!alg || alg === 'none') {
    throw new Error('JWT algorithm "none" is rejected');
  }

  const { kind, key, jwkAlg } = resolveJwtVerificationKey(header, options);
  if (alg.startsWith('HS') && kind !== 'hs') {
    throw new Error(`JWT algorithm confusion rejected: asymmetric ${kind.toUpperCase()} key cannot verify ${alg}`);
  }
  if ((alg === 'RS256' || alg === 'EdDSA') && kind === 'hs') {
    throw new Error(`JWT algorithm mismatch: symmetric secret cannot verify ${alg}`);
  }
  if (jwkAlg && jwkAlg !== alg) {
    throw new Error(`JWT algorithm ${alg} does not match JWK alg ${jwkAlg}`);
  }

  const keyPermittedAlgs = KEY_KIND_DEFAULT_ALGS[kind] || [];
  const allowedAlgs = Array.isArray(options.algorithms)
    ? options.algorithms.filter(a => keyPermittedAlgs.includes(a))
    : keyPermittedAlgs;

  if (!allowedAlgs.includes(alg)) {
    throw new Error(`JWT algorithm ${alg} not permitted`);
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const sigBuf = base64UrlDecode(sigB64);

  let validSig = false;
  if (alg === 'HS256') {
    const expected = createHmac('sha256', key).update(signingInput).digest();
    validSig = sigBuf.length === expected.length && timingSafeEqual(sigBuf, expected);
  } else if (alg === 'RS256') {
    validSig = verify('RSA-SHA256', signingInput, key, sigBuf);
  } else if (alg === 'EdDSA') {
    validSig = verify(null, signingInput, key, sigBuf);
  }

  if (!validSig) {
    throw new Error('JWT signature verification failed');
  }

  const nowSec = Math.floor((options.now instanceof Date ? options.now.getTime() : Number(options.now || Date.now())) / 1000);
  const skew = Number(options.clockSkewSec ?? 60);

  // A token without exp never expires: refuse it rather than accept it forever.
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new Error('JWT token has no numeric exp claim');
  }
  if (nowSec - skew >= payload.exp) {
    throw new Error('JWT token has expired');
  }
  // A present nbf that is not a number cannot be checked: refuse it rather than ignore it.
  if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf))) {
    throw new Error('JWT nbf claim must be a number');
  }
  if (typeof payload.nbf === 'number' && nowSec + skew < payload.nbf) {
    throw new Error('JWT token is not yet active (nbf)');
  }
  if (options.issuer && payload.iss !== options.issuer) {
    throw new Error(`JWT issuer mismatch: expected ${options.issuer}, got ${payload.iss}`);
  }
  if (options.audience) {
    const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audList.includes(options.audience)) {
      throw new Error(`JWT audience mismatch: expected ${options.audience}`);
    }
  }

  return {
    verified: true,
    protocol: 'oidc',
    header,
    claims: payload,
    subject: {
      sub: payload.sub,
      email: payload.email || payload.preferred_username || payload.sub,
      roles: Array.isArray(payload.roles)
        ? payload.roles.map(r => String(r).toLowerCase())
        : payload.role ? [String(payload.role).toLowerCase()] : ['viewer'],
      clearance: String(payload.clearance || 'internal').toLowerCase(),
      contractor: Boolean(payload.contractor),
      domains: scopeClaim(payload, 'domains'),
      workspaces: scopeClaim(payload, 'workspaces')
    }
  };
}

// ---------------------------------------------------------------------------
// SCIM 2.0 Provisioning Directory (/scim/v2/Users, /scim/v2/Groups)
// ---------------------------------------------------------------------------

const SCIM_LIST_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:ListResponse';
const SCIM_ERROR_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:Error';
const SCIM_USER_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:User';
const SCIM_GROUP_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group';

function scimError(status, detail, scimType) {
  return {
    status,
    headers: { 'content-type': 'application/scim+json; charset=utf-8' },
    body: {
      schemas: [SCIM_ERROR_SCHEMA],
      status: String(status),
      ...(scimType ? { scimType } : {}),
      detail
    }
  };
}

function matchesScimFilter(resource, filterExpr) {
  if (!filterExpr) return true;
  const m = String(filterExpr).trim().match(/^([\w.]+)\s+eq\s+(?:"([^"]*)"|'([^']*)'|(true|false|\d+))$/i);
  if (!m) return true;
  const [, field, dq, sq, bare] = m;
  const target = dq ?? sq ?? (bare === 'true' ? true : bare === 'false' ? false : Number.isNaN(Number(bare)) ? bare : Number(bare));
  const parts = field.split('.');
  let cur = resource;
  for (const p of parts) {
    cur = cur && typeof cur === 'object' ? cur[p] : undefined;
  }
  return cur === target;
}

function applyScimPatch(resource, operations = []) {
  const next = structuredClone(resource);
  for (const op of operations) {
    const action = String(op.op || '').toLowerCase();
    const path = op.path || '';
    if (action === 'replace') {
      if (!path && op.value && typeof op.value === 'object') {
        Object.assign(next, op.value);
      } else if (path) {
        next[path] = op.value;
      }
    } else if (action === 'add') {
      if (path === 'members' && Array.isArray(op.value)) {
        const cur = Array.isArray(next.members) ? next.members : [];
        const existingIds = new Set(cur.map(m => m.value));
        for (const item of op.value) {
          if (!existingIds.has(item.value)) cur.push(item);
        }
        next.members = cur;
      } else if (!path && op.value && typeof op.value === 'object') {
        Object.assign(next, op.value);
      } else if (path) {
        next[path] = op.value;
      }
    } else if (action === 'remove') {
      if (path.startsWith('members[value eq "') || path === 'members') {
        const valMatch = path.match(/value eq "([^"]+)"/);
        if (valMatch && Array.isArray(next.members)) {
          next.members = next.members.filter(m => m.value !== valMatch[1]);
        } else if (Array.isArray(op.value) && Array.isArray(next.members)) {
          const removeSet = new Set(op.value.map(v => v.value));
          next.members = next.members.filter(m => !removeSet.has(m.value));
        } else {
          next.members = [];
        }
      } else if (path) {
        delete next[path];
      }
    }
  }
  return next;
}

/**
 * In-memory/storage-backed SCIM 2.0 Directory for Users and Groups.
 */
export class ScimDirectory {
  constructor() {
    /** @type {Map<string, object>} */
    this.users = new Map();
    /** @type {Map<string, object>} */
    this.groups = new Map();
  }

  createUser(input) {
    if (!input || !input.userName) throw new Error('SCIM User requires userName');
    for (const u of this.users.values()) {
      if (u.userName === input.userName) {
        const err = new Error(`User ${input.userName} already exists`);
        err.status = 409;
        throw err;
      }
    }
    const id = input.id || randomUUID();
    const now = new Date().toISOString();
    const user = {
      schemas: [SCIM_USER_SCHEMA],
      id,
      externalId: input.externalId || null,
      userName: input.userName,
      name: input.name || { formatted: input.displayName || input.userName },
      displayName: input.displayName || input.userName,
      emails: input.emails || [{ value: input.userName, primary: true }],
      active: input.active !== undefined ? Boolean(input.active) : true,
      roles: input.roles || [{ value: 'viewer' }],
      enterprise: input.enterprise || input['urn:ietf:params:scim:schemas:extension:enterprise:2.0:User'] || {},
      meta: { resourceType: 'User', created: now, lastModified: now, location: `/scim/v2/Users/${id}` }
    };
    this.users.set(id, user);
    return structuredClone(user);
  }

  getUser(id) {
    const u = this.users.get(id);
    return u ? structuredClone(u) : null;
  }

  listUsers({ filter, startIndex = 1, count = 100 } = {}) {
    const all = [...this.users.values()].filter(u => matchesScimFilter(u, filter));
    const start = Math.max(1, Number(startIndex) || 1);
    const limit = Math.max(1, Number(count) || 100);
    const Resources = all.slice(start - 1, start - 1 + limit).map(u => structuredClone(u));
    return {
      schemas: [SCIM_LIST_SCHEMA],
      totalResults: all.length,
      startIndex: start,
      itemsPerPage: Resources.length,
      Resources
    };
  }

  updateUser(id, patchOrPut, isPatch = false) {
    const existing = this.users.get(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const updated = isPatch
      ? applyScimPatch(existing, patchOrPut.Operations || [])
      : { ...existing, ...patchOrPut, id, schemas: [SCIM_USER_SCHEMA] };
    updated.meta = { ...existing.meta, lastModified: now };
    this.users.set(id, updated);
    return structuredClone(updated);
  }

  deleteUser(id) {
    const deleted = this.users.delete(id);
    if (deleted) {
      for (const grp of this.groups.values()) {
        grp.members = (grp.members || []).filter(m => m.value !== id);
      }
    }
    return deleted;
  }

  createGroup(input) {
    if (!input || !input.displayName) throw new Error('SCIM Group requires displayName');
    const id = input.id || randomUUID();
    const now = new Date().toISOString();
    const group = {
      schemas: [SCIM_GROUP_SCHEMA],
      id,
      displayName: input.displayName,
      members: Array.isArray(input.members) ? input.members : [],
      meta: { resourceType: 'Group', created: now, lastModified: now, location: `/scim/v2/Groups/${id}` }
    };
    this.groups.set(id, group);
    return structuredClone(group);
  }

  getGroup(id) {
    const g = this.groups.get(id);
    return g ? structuredClone(g) : null;
  }

  listGroups({ filter, startIndex = 1, count = 100 } = {}) {
    const all = [...this.groups.values()].filter(g => matchesScimFilter(g, filter));
    const start = Math.max(1, Number(startIndex) || 1);
    const limit = Math.max(1, Number(count) || 100);
    const Resources = all.slice(start - 1, start - 1 + limit).map(g => structuredClone(g));
    return {
      schemas: [SCIM_LIST_SCHEMA],
      totalResults: all.length,
      startIndex: start,
      itemsPerPage: Resources.length,
      Resources
    };
  }

  updateGroup(id, patchOrPut, isPatch = false) {
    const existing = this.groups.get(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const updated = isPatch
      ? applyScimPatch(existing, patchOrPut.Operations || [])
      : { ...existing, ...patchOrPut, id, schemas: [SCIM_GROUP_SCHEMA] };
    updated.meta = { ...existing.meta, lastModified: now };
    this.groups.set(id, updated);
    return structuredClone(updated);
  }

  deleteGroup(id) {
    return this.groups.delete(id);
  }

  /**
   * Handle an incoming SCIM 2.0 HTTP-style request.
   * @param {{ method: string, path: string, body?: object, query?: object }} req
   */
  handleRequest({ method, path, body = {}, query = {} }) {
    const m = String(method || 'GET').toUpperCase();
    const cleanPath = String(path || '').split('?')[0];
    const userMatch = cleanPath.match(/^\/scim\/v2\/Users(?:\/([^/]+))?$/);
    const groupMatch = cleanPath.match(/^\/scim\/v2\/Groups(?:\/([^/]+))?$/);
    const headers = { 'content-type': 'application/scim+json; charset=utf-8' };

    if (userMatch) {
      const id = userMatch[1] ? decodeURIComponent(userMatch[1]) : null;
      if (m === 'GET' && !id) return { status: 200, headers, body: this.listUsers(query) };
      if (m === 'GET' && id) {
        const u = this.getUser(id);
        return u ? { status: 200, headers, body: u } : scimError(404, `User ${id} not found`);
      }
      if (m === 'POST' && !id) {
        try {
          return { status: 201, headers, body: this.createUser(body) };
        } catch (err) {
          return scimError(err.status || 400, err.message, err.status === 409 ? 'uniqueness' : 'invalidValue');
        }
      }
      if ((m === 'PUT' || m === 'PATCH') && id) {
        const updated = this.updateUser(id, body, m === 'PATCH');
        return updated ? { status: 200, headers, body: updated } : scimError(404, `User ${id} not found`);
      }
      if (m === 'DELETE' && id) {
        return this.deleteUser(id) ? { status: 204, headers, body: null } : scimError(404, `User ${id} not found`);
      }
    }

    if (groupMatch) {
      const id = groupMatch[1] ? decodeURIComponent(groupMatch[1]) : null;
      if (m === 'GET' && !id) return { status: 200, headers, body: this.listGroups(query) };
      if (m === 'GET' && id) {
        const g = this.getGroup(id);
        return g ? { status: 200, headers, body: g } : scimError(404, `Group ${id} not found`);
      }
      if (m === 'POST' && !id) {
        try {
          return { status: 201, headers, body: this.createGroup(body) };
        } catch (err) {
          return scimError(err.status || 400, err.message, 'invalidValue');
        }
      }
      if ((m === 'PUT' || m === 'PATCH') && id) {
        const updated = this.updateGroup(id, body, m === 'PATCH');
        return updated ? { status: 200, headers, body: updated } : scimError(404, `Group ${id} not found`);
      }
      if (m === 'DELETE' && id) {
        return this.deleteGroup(id) ? { status: 204, headers, body: null } : scimError(404, `Group ${id} not found`);
      }
    }

    return scimError(404, `SCIM endpoint not found: ${m} ${cleanPath}`);
  }
}

// ---------------------------------------------------------------------------
// RBAC + ABAC Policy Engine & Contractor Perspective Redaction
// ---------------------------------------------------------------------------

export const ROLES = Object.freeze({
  viewer: Object.freeze(['model:read', 'atlas:read', 'catalog:read', 'blast-radius:read']),
  editor: Object.freeze(['model:read', 'model:write', 'atlas:read', 'atlas:ingest', 'catalog:read', 'blast-radius:read']),
  reviewer: Object.freeze(['model:read', 'model:approve', 'model:comment', 'atlas:read', 'catalog:read', 'blast-radius:read', 'audit:read']),
  admin: Object.freeze([
    'model:read', 'model:write', 'model:delete', 'model:approve', 'model:comment',
    'atlas:read', 'atlas:ingest', 'catalog:read', 'blast-radius:read',
    'audit:read', 'audit:export', 'scim:manage', 'kms:manage', 'policy:manage'
  ])
});

export const CLASSIFICATION_LEVELS = Object.freeze({
  public: 0,
  internal: 1,
  confidential: 2,
  restricted: 3
});

function effectivePermissions(subject) {
  const perms = new Set();
  const roles = Array.isArray(subject?.roles)
    ? subject.roles
    : subject?.role ? [subject.role] : [];
  for (const r of roles) {
    const list = ROLES[String(r).toLowerCase()];
    if (list) for (const p of list) perms.add(p);
  }
  return perms;
}

/**
 * Evaluate RBAC + ABAC authorization for a principal performing an action on a resource.
 * @param {object} subject
 * @param {string} action
 * @param {object} [resource]
 * @returns {{ allowed: boolean, reason: string }}
 */
export function authorize(subject, action, resource = {}) {
  if (!subject || typeof subject !== 'object') {
    return { allowed: false, reason: 'Unauthenticated principal' };
  }
  const perms = effectivePermissions(subject);
  if (!perms.has(action)) {
    return { allowed: false, reason: `RBAC denied: roles lack permission "${action}"` };
  }

  // ABAC: contractor restriction
  if (subject.contractor) {
    const resClass = String(resource.classification || 'internal').toLowerCase();
    if (resClass === 'confidential' || resClass === 'restricted') {
      return { allowed: false, reason: `ABAC denied: contractor cannot access ${resClass} resource` };
    }
    if (action === 'audit:export' || action === 'scim:manage' || action === 'kms:manage') {
      return { allowed: false, reason: `ABAC denied: contractor cannot perform "${action}"` };
    }
  }

  // ABAC: classification clearance
  if (resource.classification) {
    const needed = CLASSIFICATION_LEVELS[String(resource.classification).toLowerCase()] ?? 1;
    const clearanceKey = subject.clearance ? String(subject.clearance).toLowerCase() : (subject.contractor ? 'public' : 'internal');
    const held = CLASSIFICATION_LEVELS[clearanceKey] ?? 1;
    if (held < needed) {
      return {
        allowed: false,
        reason: `ABAC denied: clearance "${clearanceKey}" insufficient for "${resource.classification}"`
      };
    }
  }

  // ABAC: domain scope. An absent claim is unscoped; a list (even an empty one,
  // which matches nothing) limits the subject to the domains it names, '*' to all.
  if (resource.domain && Array.isArray(subject.domains) && !subject.domains.includes('*')) {
    if (!subject.domains.includes(resource.domain)) {
      return { allowed: false, reason: `ABAC denied: domain "${resource.domain}" outside subject scope` };
    }
  }

  // ABAC: workspace scope
  if (resource.workspace && Array.isArray(subject.workspaces) && !subject.workspaces.includes('*')) {
    if (!subject.workspaces.includes(resource.workspace)) {
      return { allowed: false, reason: `ABAC denied: workspace "${resource.workspace}" outside subject scope` };
    }
  }

  // ABAC: view perspective restriction
  if (resource.view) {
    if (Array.isArray(subject.deniedViews) && subject.deniedViews.includes(resource.view)) {
      return { allowed: false, reason: `ABAC denied: view "${resource.view}" explicitly denied` };
    }
    if (Array.isArray(subject.allowedViews) && subject.allowedViews.length > 0 && !subject.allowedViews.includes('*')) {
      if (!subject.allowedViews.includes(resource.view)) {
        return { allowed: false, reason: `ABAC denied: view "${resource.view}" not in allowed perspective` };
      }
    }
  }

  return { allowed: true, reason: 'Allowed by RBAC/ABAC policy' };
}

const SENSITIVE_PROP_KEYS = new Set([
  'secrets', 'credentials', 'apiKey', 'ipAddress', 'internalEndpoint',
  'cost', 'ownerEmail', 'pii', 'securityControls', 'vulnerabilityNotes'
]);

function isEntityAllowedForSubject(entity, { isContractor, subjectClearance, allowedDomains }, defaultClassification = 'internal') {
  if (!entity || typeof entity !== 'object') return false;
  const props = entity.props || {};
  const entityClass = String(entity.classification || props.classification || defaultClassification).toLowerCase();
  const neededClearance = CLASSIFICATION_LEVELS[entityClass] ?? 1;
  const entityDomain = entity.domain || props.domain;
  const internalOnly = Boolean(entity.internalOnly || props.internalOnly);

  if (isContractor && (internalOnly || neededClearance >= CLASSIFICATION_LEVELS.confidential)) {
    return false;
  }
  if (neededClearance > subjectClearance) {
    return false;
  }
  if (allowedDomains && entityDomain && !allowedDomains.has(entityDomain)) {
    return false;
  }
  return true;
}

function stripSensitiveProps(entity, isContractor) {
  if (!isContractor || !entity || typeof entity !== 'object') return;
  if (entity.props && typeof entity.props === 'object') {
    for (const k of Object.keys(entity.props)) {
      if (SENSITIVE_PROP_KEYS.has(k)) {
        delete entity.props[k];
      }
    }
  }
}

/**
 * Redact model nodes, edges, views (including view-local nodes, containers, and inline edges),
 * and sensitive properties according to the subject's ABAC attributes and contractor perspective set.
 * @param {object} model
 * @param {object} subject
 */
export function redactModelForSubject(model, subject) {
  const clone = structuredClone(model);
  const isContractor = Boolean(subject?.contractor);
  const subjectClearance = CLASSIFICATION_LEVELS[String(subject?.clearance || (isContractor ? 'public' : 'internal')).toLowerCase()] ?? 1;
  const allowedDomains = Array.isArray(subject?.domains) && !subject.domains.includes('*')
    ? new Set(subject.domains)
    : null;
  const allowedViews = Array.isArray(subject?.allowedViews) && subject.allowedViews.length > 0 && !subject.allowedViews.includes('*')
    ? new Set(subject.allowedViews)
    : null;
  const deniedViews = new Set(Array.isArray(subject?.deniedViews) ? subject.deniedViews : []);
  const policyCtx = { isContractor, subjectClearance, allowedDomains };

  const keptTopNodeIds = new Set();
  const removedTopNodeIds = new Set();
  let removedNodes = 0;
  let removedEdges = 0;
  let removedViews = 0;

  if (Array.isArray(clone.nodes)) {
    clone.nodes = clone.nodes.filter(node => {
      if (!isEntityAllowedForSubject(node, policyCtx)) {
        if (node?.id) removedTopNodeIds.add(node.id);
        removedNodes++;
        return false;
      }
      stripSensitiveProps(node, isContractor);
      if (node?.id) keptTopNodeIds.add(node.id);
      return true;
    });
  } else if (clone.nodes && typeof clone.nodes === 'object') {
    for (const [id, node] of Object.entries(clone.nodes)) {
      const entity = node && typeof node === 'object' ? { id, ...node } : { id };
      if (!isEntityAllowedForSubject(entity, policyCtx)) {
        delete clone.nodes[id];
        removedTopNodeIds.add(id);
        removedNodes++;
      } else {
        stripSensitiveProps(node, isContractor);
        keptTopNodeIds.add(id);
      }
    }
  }

  if (Array.isArray(clone.edges)) {
    clone.edges = clone.edges.filter(edge => {
      const keep = Boolean(
        edge &&
        keptTopNodeIds.has(edge.from) &&
        keptTopNodeIds.has(edge.to) &&
        isEntityAllowedForSubject(edge, policyCtx, 'public')
      );
      if (!keep) removedEdges++;
      return keep;
    });
  }

  const keptEdgeIds = new Set((clone.edges || []).map(e => e.id).filter(Boolean));
  if (Array.isArray(clone.views)) {
    clone.views = clone.views.filter(view => {
      if (!view || typeof view !== 'object') return false;
      if (deniedViews.has(view.id)) {
        removedViews++;
        return false;
      }
      if (allowedViews && !allowedViews.has(view.id)) {
        removedViews++;
        return false;
      }
      if (!isEntityAllowedForSubject(view, policyCtx, 'public')) {
        removedViews++;
        return false;
      }

      const viewKeptNodeIds = new Set(keptTopNodeIds);

      if (Array.isArray(view.nodes)) {
        view.nodes = view.nodes.filter(node => {
          if (typeof node === 'string') {
            if (removedTopNodeIds.has(node) || !viewKeptNodeIds.has(node)) {
              removedNodes++;
              return false;
            }
            return true;
          }
          if (!node || typeof node !== 'object') return false;
          if ((node.id && removedTopNodeIds.has(node.id)) || !isEntityAllowedForSubject(node, policyCtx)) {
            if (node.id) viewKeptNodeIds.delete(node.id);
            removedNodes++;
            return false;
          }
          stripSensitiveProps(node, isContractor);
          if (node.id) viewKeptNodeIds.add(node.id);
          return true;
        });
      }

      if (Array.isArray(view.nodeIds)) {
        view.nodeIds = view.nodeIds.filter(id => viewKeptNodeIds.has(id));
      }

      if (Array.isArray(view.containers)) {
        view.containers = view.containers.filter(container => {
          if (!container || typeof container !== 'object') return false;
          if (!isEntityAllowedForSubject(container, policyCtx)) {
            removedNodes++;
            return false;
          }
          stripSensitiveProps(container, isContractor);
          if (Array.isArray(container.nodeIds)) {
            container.nodeIds = container.nodeIds.filter(id => viewKeptNodeIds.has(id));
          }
          if (Array.isArray(container.nodes)) {
            container.nodes = container.nodes.filter(n => {
              if (typeof n === 'string') return viewKeptNodeIds.has(n);
              if (!n || typeof n !== 'object') return false;
              if ((n.id && removedTopNodeIds.has(n.id)) || !isEntityAllowedForSubject(n, policyCtx)) {
                removedNodes++;
                return false;
              }
              stripSensitiveProps(n, isContractor);
              if (n.id) viewKeptNodeIds.add(n.id);
              return true;
            });
          }
          return true;
        });
      }

      if (Array.isArray(view.edges)) {
        view.edges = view.edges.filter(edge => {
          if (typeof edge === 'string') {
            const keep = keptEdgeIds.has(edge);
            if (!keep) removedEdges++;
            return keep;
          }
          if (!edge || typeof edge !== 'object') {
            removedEdges++;
            return false;
          }
          const keep = Boolean(
            viewKeptNodeIds.has(edge.from) &&
            viewKeptNodeIds.has(edge.to) &&
            isEntityAllowedForSubject(edge, policyCtx, 'public')
          );
          if (!keep) removedEdges++;
          return keep;
        });
      }

      return true;
    });
  }

  clone._redaction = {
    redacted: removedNodes > 0 || removedEdges > 0 || removedViews > 0 || isContractor,
    perspective: isContractor ? 'contractor-restricted' : 'standard',
    removedNodes,
    removedEdges,
    removedViews
  };
  return clone;
}
