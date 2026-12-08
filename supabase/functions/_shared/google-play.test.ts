/**
 * ST-44 · Google Play Developer API client: service-account sign-in (RS256 JWT), reading a
 * subscription and acknowledging it. Uses a throwaway key and a fake fetch; no network.
 */
import { deepStrictEqual as assertEquals, ok as assert, rejects } from 'node:assert/strict';
import {
  createPlayClient,
  parseServiceAccount,
  type ServiceAccount,
  signAssertion,
} from './google-play.ts';

async function testAccount(): Promise<{ account: ServiceAccount; publicKey: CryptoKey }> {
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
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  let binary = '';
  for (const b of der) binary += String.fromCharCode(b);
  // A throwaway key made for this test run (never stored). The PEM label is assembled so
  // secret scanners do not mistake this code for a committed key.
  const label = ['PRIVATE', 'KEY'].join(' ');
  const body = btoa(binary).replace(/(.{64})/g, '$1\n');
  const pem = [`-----BEGIN ${label}-----`, body, `-----END ${label}-----`, ''].join('\n');
  return {
    account: {
      client_email: 'play@fizzix-test.iam.gserviceaccount.com',
      private_key: pem,
    },
    publicKey: pair.publicKey,
  };
}

function fromBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

Deno.test('the service account secret is parsed, or null when missing or wrong', () => {
  assertEquals(parseServiceAccount(undefined), null);
  assertEquals(parseServiceAccount('not json'), null);
  assertEquals(parseServiceAccount('{"client_email":"x"}'), null);
  assert(
    parseServiceAccount(
      JSON.stringify({
        client_email: 'a@b.iam.gserviceaccount.com',
        private_key: '-----BEGIN PRIVATE KEY-----\nAA\n-----END PRIVATE KEY-----',
      }),
    ),
  );
});

Deno.test(
  'the sign-in JWT is RS256, for androidpublisher, valid for an hour, and verifies',
  async () => {
    const { account, publicKey } = await testAccount();
    const jwt = await signAssertion(account, 1_800_000_000);
    const [h, c, s] = jwt.split('.');
    assertEquals(JSON.parse(new TextDecoder().decode(fromBase64Url(h!))), {
      alg: 'RS256',
      typ: 'JWT',
    });
    assertEquals(JSON.parse(new TextDecoder().decode(fromBase64Url(c!))), {
      iss: account.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_800_000_000,
      exp: 1_800_003_600,
    });
    assert(
      await crypto.subtle.verify(
        'RSASSA-PKCS1-v1_5',
        publicKey,
        fromBase64Url(s!),
        new TextEncoder().encode(`${h}.${c}`),
      ),
    );
  },
);

function fakeFetch(routes: (url: string, init?: RequestInit) => Response) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  return {
    calls,
    fetch: (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(routes(url, init));
    },
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

Deno.test('reads a subscription with a cached access token, then acknowledges it', async () => {
  const { account } = await testAccount();
  const f = fakeFetch((url) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      return json({ access_token: 'at-1', expires_in: 3600 });
    }
    if (url.includes('/subscriptionsv2/tokens/')) {
      return json({
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
        lineItems: [
          {
            productId: 'premium',
            expiryTime: '2027-01-08T10:00:00Z',
          },
        ],
        unknownField: true,
      });
    }
    if (url.endsWith(':acknowledge')) return new Response('', { status: 200 });
    return new Response('', { status: 500 });
  });
  const play = createPlayClient({
    account,
    packageName: 'lk.fizzix.app',
    fetch: f.fetch,
    now: () => 0,
  });
  const sub = await play.getSubscription('tok.en-1');
  assertEquals(sub?.subscriptionState, 'SUBSCRIPTION_STATE_ACTIVE');
  await play.acknowledge('premium', 'tok.en-1');

  assertEquals(
    f.calls.map((c) => c.url),
    [
      'https://oauth2.googleapis.com/token',
      'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/lk.fizzix.app/purchases/subscriptionsv2/tokens/tok.en-1',
      'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/lk.fizzix.app/purchases/subscriptions/premium/tokens/tok.en-1:acknowledge',
    ],
    'one sign-in for both calls',
  );
  assertEquals((f.calls[1]!.init!.headers as Record<string, string>).authorization, 'Bearer at-1');
  assert(
    String(f.calls[0]!.init!.body).startsWith(
      'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=',
    ),
  );
});

Deno.test(
  'an unknown token is null; a Google failure is an internal error with a stage',
  async () => {
    const { account } = await testAccount();
    for (const status of [400, 404, 410]) {
      const f = fakeFetch((url) =>
        url.includes('oauth2')
          ? json({ access_token: 'a', expires_in: 3600 })
          : new Response('', { status }),
      );
      const play = createPlayClient({
        account,
        packageName: 'p',
        fetch: f.fetch,
      });
      assertEquals(await play.getSubscription('tok'), null);
    }
    const broken = fakeFetch((url) =>
      url.includes('oauth2')
        ? json({ access_token: 'a', expires_in: 3600 })
        : new Response('', { status: 503 }),
    );
    const play = createPlayClient({
      account,
      packageName: 'p',
      fetch: broken.fetch,
    });
    await rejects(play.getSubscription('tok'), /^Error: internal:play_get:503$/);
    await rejects(play.acknowledge('premium', 'tok'), /^Error: internal:play_ack:503$/);

    const denied = fakeFetch(() => new Response('', { status: 401 }));
    await rejects(
      createPlayClient({ account, packageName: 'p', fetch: denied.fetch }).getSubscription('tok'),
      /^Error: internal:play_auth:401$/,
    );
  },
);
