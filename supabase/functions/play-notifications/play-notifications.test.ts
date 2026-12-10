/**
 * ST-52 / AD-14 · Google Play notifications (Pub/Sub push) keep subscriptions in step.
 * AC  Renewals extend Premium; a failed renewal keeps it in the grace period; if it still
 *     fails, the student drops to the free plan (progress kept, see 109_play_notifications).
 * AD  Notifications update the record for renewals, cancellations, refunds and holds.
 */
import { deepStrictEqual as assertEquals } from 'node:assert/strict';
import { createPublicHandler, AppError, type LogEntry } from '../_shared/handler.ts';
import type { PlayClient, PlaySubscription, SubscriptionStatus } from '../_shared/google-play.ts';
import { sha256Hex } from '../verify-purchase/verify-purchase.ts';
import { playNotificationsSpec, type PlayNotificationsDeps } from './play-notifications.ts';

const PKG = 'lk.fizzix.app';
const TOKEN = 'renewed.token-abc_123';
const USER = '11111111-1111-4111-8111-111111111111';
const EXPIRY = '2027-02-08T10:00:00.000Z';

function message(notification: Record<string, unknown>) {
  const data = btoa(
    JSON.stringify({ version: '1.0', packageName: PKG, eventTimeMillis: '1', ...notification }),
  );
  return {
    message: { data, messageId: 'm-1', message_id: 'm-1' },
    subscription: 'projects/p/subscriptions/s',
  };
}

const renewed = (type = 2) =>
  message({
    subscriptionNotification: {
      version: '1.0',
      notificationType: type,
      purchaseToken: TOKEN,
      subscriptionId: 'premium',
    },
  });

function google(overrides: Partial<PlaySubscription> = {}): PlaySubscription {
  return {
    subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
    acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    lineItems: [{ productId: 'premium', expiryTime: EXPIRY }],
    ...overrides,
  };
}

function fake(sub: PlaySubscription | null, overrides: Partial<PlayNotificationsDeps> = {}) {
  const calls = {
    owner: [] as Array<[string, string | null, string | null]>,
    record: [] as Array<[string, string, SubscriptionStatus, string]>,
    voided: [] as string[],
    ack: [] as string[],
    get: 0,
  };
  const play: PlayClient = {
    getSubscription: () => {
      calls.get += 1;
      return Promise.resolve(sub);
    },
    acknowledge: (_p, t) => {
      calls.ack.push(t);
      return Promise.resolve();
    },
  };
  const deps: PlayNotificationsDeps = {
    play,
    packageName: PKG,
    productId: 'premium',
    verifyCaller: (req) =>
      Promise.resolve(req.headers.get('authorization') === 'Bearer google-oidc'),
    sha256Hex,
    owner: (t, l, a) => {
      calls.owner.push([t, l, a]);
      return Promise.resolve(USER);
    },
    record: (u, h, s, e) => {
      calls.record.push([u, h, s, e]);
      return Promise.resolve(s === 'active' || s === 'grace' || s === 'cancelled');
    },
    voidPurchase: (h) => {
      calls.voided.push(h);
      return Promise.resolve();
    },
    ...overrides,
  };
  return { deps, calls };
}

async function push(deps: PlayNotificationsDeps, body: unknown, auth = 'Bearer google-oidc') {
  const logs: LogEntry[] = [];
  const res = await createPublicHandler(playNotificationsSpec(deps), {
    log: (e) => logs.push(e),
    requestId: () => 'r',
  })(
    new Request('http://x/play-notifications', {
      method: 'POST',
      headers: { authorization: auth, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json(), logs };
}

Deno.test('only Google (OIDC) may call it; nothing is read otherwise', async () => {
  const { deps, calls } = fake(google());
  const res = await push(deps, renewed(), 'Bearer forged');
  assertEquals([res.status, res.body], [401, { error: { code: 'not_authenticated' } }]);
  assertEquals([calls.get, calls.record], [0, []]);
});

Deno.test('renewed: the state comes from Google, Premium extended to the new date', async () => {
  const { deps, calls } = fake(google());
  const res = await push(deps, renewed(2));
  assertEquals([res.status, res.body], [200, { handled: 'updated' }]);
  assertEquals(calls.get, 1);
  assertEquals(calls.record, [[USER, await sha256Hex(TOKEN), 'active', EXPIRY]]);
});

Deno.test('renewal failed (low balance): grace period recorded, Premium stays', async () => {
  const { deps, calls } = fake(google({ subscriptionState: 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' }));
  assertEquals((await push(deps, renewed(6))).body, { handled: 'updated' });
  assertEquals(calls.record[0]![2], 'grace');
});

Deno.test('still failing: on hold, then expired — the record follows Google', async () => {
  for (const [state, ours] of [
    ['SUBSCRIPTION_STATE_ON_HOLD', 'on_hold'],
    ['SUBSCRIPTION_STATE_EXPIRED', 'expired'],
    ['SUBSCRIPTION_STATE_CANCELED', 'cancelled'],
  ] as const) {
    const { deps, calls } = fake(google({ subscriptionState: state }));
    assertEquals((await push(deps, renewed())).body, { handled: 'updated' });
    assertEquals(calls.record[0]![2], ours);
  }
});

Deno.test('a purchase the app never confirmed: found by account id and acknowledged', async () => {
  const accountId = await sha256Hex(USER);
  const { deps, calls } = fake(
    google({
      acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
      externalAccountIdentifiers: { obfuscatedExternalAccountId: accountId },
      linkedPurchaseToken: 'older.token-xyz_987',
    }),
  );
  assertEquals((await push(deps, renewed(4))).body, { handled: 'updated' });
  assertEquals(calls.owner, [
    [await sha256Hex(TOKEN), await sha256Hex('older.token-xyz_987'), accountId],
  ]);
  assertEquals(calls.ack, [TOKEN]);
});

Deno.test('refund or chargeback: Premium from that purchase ends now', async () => {
  const { deps, calls } = fake(google());
  const res = await push(
    deps,
    message({
      voidedPurchaseNotification: {
        purchaseToken: TOKEN,
        orderId: 'GPA.1',
        productType: 1,
        refundType: 1,
      },
    }),
  );
  assertEquals(res.body, { handled: 'voided' });
  assertEquals(calls.voided, [await sha256Hex(TOKEN)]);
  assertEquals(calls.get, 0);
});

Deno.test("Play Console's test notification is acknowledged", async () => {
  const { deps, calls } = fake(google());
  assertEquals((await push(deps, message({ testNotification: { version: '1.0' } }))).body, {
    handled: 'test',
  });
  assertEquals(calls.record, []);
});

Deno.test('not ours or not usable: acknowledged and ignored, nothing recorded', async () => {
  const otherPkg = {
    message: { data: btoa(JSON.stringify({ packageName: 'com.other', testNotification: {} })) },
  };
  const otherProduct = message({
    subscriptionNotification: {
      notificationType: 2,
      purchaseToken: TOKEN,
      subscriptionId: 'coins',
    },
  });
  const garbage = { message: { data: btoa('not json') } };
  for (const body of [otherPkg, otherProduct, garbage]) {
    const { deps, calls } = fake(google());
    assertEquals((await push(deps, body)).body, { handled: 'ignored' });
    assertEquals(calls.record, []);
  }
  const unknownToGoogle = fake(null);
  assertEquals((await push(unknownToGoogle.deps, renewed())).body, { handled: 'ignored' });
  const pending = fake(google({ subscriptionState: 'SUBSCRIPTION_STATE_PENDING' }));
  assertEquals((await push(pending.deps, renewed())).body, { handled: 'ignored' });
  assertEquals(pending.calls.record, []);
  const nobody = fake(google(), { owner: () => Promise.resolve(null) });
  assertEquals((await push(nobody.deps, renewed())).body, { handled: 'ignored' });
  assertEquals(nobody.calls.record, []);
  const taken = fake(google(), { record: () => Promise.reject(new AppError('purchase_in_use')) });
  assertEquals((await push(taken.deps, renewed())).body, { handled: 'ignored' });
});

Deno.test(
  'Google unreachable: an error status so Pub/Sub retries; no token in the logs',
  async () => {
    const { deps } = fake(google(), {
      play: {
        getSubscription: () => Promise.reject(new Error('internal:play_get:503')),
        acknowledge: () => Promise.resolve(),
      },
    });
    const res = await push(deps, renewed());
    assertEquals(res.status, 500);
    assertEquals(JSON.stringify(res.logs).includes(TOKEN), false);
  },
);

Deno.test('Play not configured: refused with a retryable status, nothing recorded', async () => {
  const { deps, calls } = fake(google(), { play: null });
  assertEquals((await push(deps, renewed())).status, 503);
  assertEquals(calls.record, []);
});

Deno.test('a malformed envelope is refused', async () => {
  const { deps } = fake(google());
  assertEquals((await push(deps, { nothing: true })).status, 400);
});
