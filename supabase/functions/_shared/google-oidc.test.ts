/**
 * ST-52 · only Google Pub/Sub, for our endpoint and as our service account, gets through.
 * A throwaway key stands in for Google's; its public half is served as the JWKS.
 */
import { deepStrictEqual as assertEquals } from 'node:assert/strict';
import { bearerToken, createGoogleOidcVerifier } from './google-oidc.ts';

const AUDIENCE = 'https://example.supabase.co/functions/v1/play-notifications';
const EMAIL = 'play-rtdn@fizzix-test.iam.gserviceaccount.com';
const NOW = 1_800_000_000_000;

function b64url(bytes: Uint8Array | string): string {
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let s = '';
  for (const b of data) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function google() {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  let certCalls = 0;
  const fetch = (url: string) => {
    certCalls += 1;
    assertEquals(url, 'https://www.googleapis.com/oauth2/v3/certs');
    return Promise.resolve(
      new Response(
        JSON.stringify({ keys: [{ kid: 'k1', kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256' }] }),
        {
          headers: { 'cache-control': 'public, max-age=3600' },
        },
      ),
    );
  };
  async function sign(claims: Record<string, unknown>, kid = 'k1', key = pair.privateKey) {
    const h = b64url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
    const c = b64url(JSON.stringify(claims));
    const sig = await crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      key,
      new TextEncoder().encode(`${h}.${c}`),
    );
    return `${h}.${c}.${b64url(new Uint8Array(sig))}`;
  }
  const good = {
    iss: 'https://accounts.google.com',
    aud: AUDIENCE,
    email: EMAIL,
    email_verified: true,
    iat: NOW / 1000 - 10,
    exp: NOW / 1000 + 3600,
  };
  return { fetch, sign, good, certCalls: () => certCalls };
}

Deno.test('a Google-signed token for our endpoint and service account is accepted', async () => {
  const g = await google();
  const v = createGoogleOidcVerifier({
    audience: AUDIENCE,
    email: EMAIL,
    fetch: g.fetch,
    now: () => NOW,
  });
  assertEquals(await v.verify(await g.sign(g.good)), true);
  assertEquals(await v.verify(await g.sign(g.good)), true);
  assertEquals(g.certCalls(), 1, "Google's keys are cached");
});

Deno.test('anything else is refused', async () => {
  const g = await google();
  const v = createGoogleOidcVerifier({
    audience: AUDIENCE,
    email: EMAIL,
    fetch: g.fetch,
    now: () => NOW,
  });
  const other = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const cases: Array<[string, Promise<string> | string]> = [
    ['signed by someone else', g.sign(g.good, 'k1', other.privateKey)],
    ['unknown key id', g.sign(g.good, 'k2')],
    ['another audience', g.sign({ ...g.good, aud: 'https://evil.example/x' })],
    ['another service account', g.sign({ ...g.good, email: 'x@evil.iam.gserviceaccount.com' })],
    ['email not verified', g.sign({ ...g.good, email_verified: false })],
    ['another issuer', g.sign({ ...g.good, iss: 'https://evil.example' })],
    ['expired', g.sign({ ...g.good, exp: NOW / 1000 - 3600 })],
    ['issued in the future', g.sign({ ...g.good, iat: NOW / 1000 + 3600 })],
    ['not a JWT', 'abc'],
    ['empty', ''],
  ];
  for (const [why, token] of cases) {
    assertEquals(await v.verify(await token), false, why);
  }
});

Deno.test('the bearer token is read from the Authorization header', () => {
  const req = (h?: string) =>
    new Request('http://x', { method: 'POST', headers: h ? { authorization: h } : {} });
  assertEquals(bearerToken(req('Bearer abc.def.ghi')), 'abc.def.ghi');
  assertEquals(bearerToken(req('Basic xyz')), null);
  assertEquals(bearerToken(req()), null);
});
