/**
 * ST-44 · Subscribe to Premium (Google Play), server side.
 * AC Premium opens only after the purchase is confirmed with Google on the server; a token
 *    for another account, another product, or a payment still pending does not open it.
 */
import { deepStrictEqual as assertEquals, ok as assert } from 'node:assert/strict';
import { type AuthUser, createHandler, type Deps, type LogEntry } from '../_shared/handler.ts';
import type { PlayClient, PlaySubscription } from '../_shared/google-play.ts';
import {
  sha256Hex,
  type SubscriptionStatus,
  toStatus,
  type VerifyPurchaseDeps,
  verifyPurchaseSpec,
} from './verify-purchase.ts';

const USER: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  phone: '+94771111111',
};
const TOKEN = 'abcdefghij.klmnop-QRST_uvw';
const NOW = Date.parse('2026-12-08T10:00:00Z');
const EXPIRY = '2027-01-08T10:00:00.000Z';

async function subscription(overrides: Partial<PlaySubscription> = {}): Promise<PlaySubscription> {
  return {
    subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
    acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
    latestOrderId: 'GPA.1234',
    externalAccountIdentifiers: {
      obfuscatedExternalAccountId: await sha256Hex(USER.id),
    },
    lineItems: [
      {
        productId: 'premium',
        expiryTime: EXPIRY,
        offerDetails: { basePlanId: 'monthly' },
      },
    ],
    ...overrides,
  };
}

function fake(sub: PlaySubscription | null, overrides: Partial<VerifyPurchaseDeps> = {}) {
  const calls = {
    get: [] as string[],
    ack: [] as Array<[string, string]>,
    record: [] as Array<[string, string, SubscriptionStatus, string]>,
  };
  const play: PlayClient = {
    getSubscription: (t) => {
      calls.get.push(t);
      return Promise.resolve(sub);
    },
    acknowledge: (p, t) => {
      calls.ack.push([p, t]);
      return Promise.resolve();
    },
  };
  const deps: VerifyPurchaseDeps = {
    play,
    productId: 'premium',
    basePlanId: 'monthly',
    sha256Hex,
    record: (u, h, s, e) => {
      calls.record.push([u, h, s, e]);
      return Promise.resolve(s === 'active' || s === 'grace' || s === 'cancelled');
    },
    now: () => NOW,
    ...overrides,
  };
  return { deps, calls };
}

async function call(deps: VerifyPurchaseDeps, body: unknown, token = 'good') {
  const logs: LogEntry[] = [];
  const base: Deps = {
    verifyToken: (t) => Promise.resolve(t === 'good' ? USER : null),
    rateLimit: () => Promise.resolve(true),
    isPremium: () => Promise.resolve(false),
    log: (e) => logs.push(e),
    requestId: () => 'r',
  };
  const res = await createHandler(
    verifyPurchaseSpec(deps),
    base,
  )(
    new Request('http://x/verify-purchase', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json(), logs };
}

const BODY = { purchase_token: TOKEN, product_id: 'premium' };

Deno.test(
  'a confirmed active purchase opens Premium, is recorded by hash and acknowledged',
  async () => {
    const { deps, calls } = fake(await subscription());
    const res = await call(deps, BODY);
    assertEquals(res.status, 200);
    assertEquals(res.body, {
      premium: true,
      status: 'active',
      period_end: EXPIRY,
    });
    assertEquals(calls.record, [[USER.id, await sha256Hex(TOKEN), 'active', EXPIRY]]);
    assertEquals(calls.ack, [['premium', TOKEN]]);
  },
);

Deno.test('the raw token never reaches the database or the logs', async () => {
  const { deps, calls } = fake(await subscription());
  const res = await call(deps, BODY);
  assert(!JSON.stringify(calls.record).includes(TOKEN));
  assert(!JSON.stringify(res.logs).includes(TOKEN));
  assert(!JSON.stringify(res.body).includes(TOKEN));
});

Deno.test('already acknowledged: not acknowledged again', async () => {
  const { deps, calls } = fake(
    await subscription({
      acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    }),
  );
  assertEquals((await call(deps, BODY)).status, 200);
  assertEquals(calls.ack, []);
});

Deno.test('a token Google does not know: invalid_purchase, nothing recorded', async () => {
  const { deps, calls } = fake(null);
  const res = await call(deps, BODY);
  assertEquals(
    [res.status, res.body],
    [
      422,
      {
        error: { code: 'invalid_purchase' },
      },
    ],
  );
  assertEquals(calls.record, []);
});

Deno.test("another account's purchase cannot open Premium here (ST-51: says so)", async () => {
  const { deps, calls } = fake(
    await subscription({
      externalAccountIdentifiers: {
        obfuscatedExternalAccountId: await sha256Hex('someone-else'),
      },
    }),
  );
  const res = await call(deps, BODY);
  assertEquals([res.status, res.body], [409, { error: { code: 'purchase_other_account' } }]);
  assertEquals([calls.record, calls.ack], [[], []]);
});

Deno.test('a purchase without an account id is refused', async () => {
  const { deps } = fake(await subscription({ externalAccountIdentifiers: undefined }));
  assertEquals((await call(deps, BODY)).body, {
    error: { code: 'invalid_purchase' },
  });
});

Deno.test('another product or base plan is refused', async () => {
  const other = fake(
    await subscription({
      lineItems: [{ productId: 'coins', expiryTime: EXPIRY }],
    }),
  );
  assertEquals((await call(other.deps, BODY)).body, {
    error: { code: 'invalid_purchase' },
  });
  const yearly = fake(
    await subscription({
      lineItems: [
        {
          productId: 'premium',
          expiryTime: EXPIRY,
          offerDetails: { basePlanId: 'yearly' },
        },
      ],
    }),
  );
  assertEquals((await call(yearly.deps, BODY)).body, {
    error: { code: 'invalid_purchase' },
  });
  const asked = fake(await subscription());
  assertEquals((await call(asked.deps, { ...BODY, product_id: 'coins' })).body, {
    error: { code: 'invalid_purchase' },
  });
  assertEquals(asked.calls.get, [], 'not even asked Google');
});

Deno.test(
  'payment still pending (e.g. a reload not done yet): purchase_pending, no Premium',
  async () => {
    const { deps, calls } = fake(
      await subscription({ subscriptionState: 'SUBSCRIPTION_STATE_PENDING' }),
    );
    const res = await call(deps, BODY);
    assertEquals(
      [res.status, res.body],
      [
        409,
        {
          error: { code: 'purchase_pending' },
        },
      ],
    );
    assertEquals([calls.record, calls.ack], [[], []]);
  },
);

Deno.test('expired: recorded as expired, Premium closed, not acknowledged', async () => {
  const past = '2026-11-08T10:00:00.000Z';
  const { deps, calls } = fake(
    await subscription({
      subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED',
      lineItems: [{ productId: 'premium', expiryTime: past }],
    }),
  );
  const res = await call(deps, BODY);
  assertEquals(res.body, {
    premium: false,
    status: 'expired',
    period_end: past,
  });
  assertEquals(calls.ack, []);
});

Deno.test('cancelled but paid until the end of the month: still Premium until then', async () => {
  const { deps } = fake(
    await subscription({
      subscriptionState: 'SUBSCRIPTION_STATE_CANCELED',
      acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    }),
  );
  assertEquals((await call(deps, BODY)).body, {
    premium: true,
    status: 'cancelled',
    period_end: EXPIRY,
  });
});

Deno.test('a token already used by another account: purchase_in_use', async () => {
  const { AppError } = await import('../_shared/handler.ts');
  const { deps, calls } = fake(await subscription(), {
    record: () => Promise.reject(new AppError('purchase_in_use')),
  });
  const res = await call(deps, BODY);
  assertEquals(
    [res.status, res.body],
    [
      409,
      {
        error: { code: 'purchase_in_use' },
      },
    ],
  );
  assertEquals(calls.ack, []);
});

Deno.test('Play not configured: billing_not_configured, Google never called', async () => {
  const { deps } = fake(await subscription(), { play: null });
  const res = await call(deps, BODY);
  assertEquals(
    [res.status, res.body],
    [
      503,
      {
        error: { code: 'billing_not_configured' },
      },
    ],
  );
});

Deno.test('signed out or malformed input is refused before Google is asked', async () => {
  const { deps, calls } = fake(await subscription());
  assertEquals((await call(deps, BODY, 'bad')).status, 401);
  assertEquals((await call(deps, { ...BODY, purchase_token: 'short' })).status, 400);
  assertEquals((await call(deps, { ...BODY, purchase_token: 'has spaces in it!' })).status, 400);
  assertEquals((await call(deps, { ...BODY, extra: 1 })).status, 400);
  assertEquals(calls.get, []);
});

Deno.test('Google states map to ours', () => {
  assertEquals(
    [
      'SUBSCRIPTION_STATE_ACTIVE',
      'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
      'SUBSCRIPTION_STATE_CANCELED',
      'SUBSCRIPTION_STATE_ON_HOLD',
      'SUBSCRIPTION_STATE_PAUSED',
      'SUBSCRIPTION_STATE_EXPIRED',
      'SUBSCRIPTION_STATE_PENDING',
      'SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED',
      'SUBSCRIPTION_STATE_UNSPECIFIED',
    ].map(toStatus),
    ['active', 'grace', 'cancelled', 'on_hold', 'on_hold', 'expired', 'pending', null, null],
  );
});
