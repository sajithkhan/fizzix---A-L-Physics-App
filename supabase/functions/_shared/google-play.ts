/**
 * ST-44 · Google Play Developer API, server side only (ADR-0029).
 *
 * Signs in as the Play service account (OAuth 2 JWT bearer, RS256 with WebCrypto, no extra
 * package), reads a subscription purchase (purchases.subscriptionsv2.get) and acknowledges
 * it. The service account key lives only in the Edge Function secret
 * GOOGLE_PLAY_SERVICE_ACCOUNT; it never reaches the app, the repo or the logs.
 */
import { z } from 'zod';
import { stageError } from './handler.ts';

const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';

export const ServiceAccount = z.object({
  client_email: z.string().email(),
  private_key: z.string().includes('PRIVATE KEY'),
  token_uri: z.string().url().optional(),
});
export type ServiceAccount = z.infer<typeof ServiceAccount>;

/** Parses the GOOGLE_PLAY_SERVICE_ACCOUNT secret; null when missing or malformed. */
export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw) return null;
  try {
    const parsed = ServiceAccount.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The parts of a SubscriptionPurchaseV2 the server decides on. */
export const PlaySubscription = z.object({
  subscriptionState: z.string(),
  acknowledgementState: z.string().optional(),
  latestOrderId: z.string().optional(),
  /** ST-52: the earlier token this one replaces (resubscribe, plan change). */
  linkedPurchaseToken: z.string().optional(),
  testPurchase: z.object({}).passthrough().optional(),
  externalAccountIdentifiers: z
    .object({ obfuscatedExternalAccountId: z.string().optional() })
    .passthrough()
    .optional(),
  lineItems: z
    .array(
      z
        .object({
          productId: z.string(),
          expiryTime: z.string().optional(),
          offerDetails: z.object({ basePlanId: z.string().optional() }).passthrough().optional(),
        })
        .passthrough(),
    )
    .default([]),
});
export type PlaySubscription = z.infer<typeof PlaySubscription>;

/** Our subscription states (public.subscription_status). */
export const SubscriptionStatus = z.enum(['active', 'grace', 'on_hold', 'cancelled', 'expired']);
export type SubscriptionStatus = z.infer<typeof SubscriptionStatus>;

/** Google's subscription state → ours. 'pending': not paid yet. null: nothing to record. */
export function toStatus(state: string): SubscriptionStatus | 'pending' | null {
  switch (state) {
    case 'SUBSCRIPTION_STATE_ACTIVE':
      return 'active';
    case 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD':
      return 'grace';
    case 'SUBSCRIPTION_STATE_CANCELED':
      return 'cancelled';
    case 'SUBSCRIPTION_STATE_ON_HOLD':
    case 'SUBSCRIPTION_STATE_PAUSED':
      return 'on_hold';
    case 'SUBSCRIPTION_STATE_EXPIRED':
      return 'expired';
    case 'SUBSCRIPTION_STATE_PENDING':
      return 'pending';
    default:
      return null;
  }
}

export interface PlayClient {
  /** The purchase, or null when Google does not know this token for our app. */
  getSubscription(purchaseToken: string): Promise<PlaySubscription | null>;
  acknowledge(productId: string, purchaseToken: string): Promise<void>;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

function base64Url(bytes: Uint8Array | string): string {
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let binary = '';
  for (const b of data) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\\n/g, '')
    .replace(/\s+/g, '');
  const binary = atob(body);
  const der = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) der[i] = binary.charCodeAt(i);
  return der;
}

/** A signed JWT asking Google for an androidpublisher access token. */
export async function signAssertion(account: ServiceAccount, nowSeconds: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(account.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64Url(
    JSON.stringify({
      iss: account.client_email,
      scope: SCOPE,
      aud: account.token_uri ?? DEFAULT_TOKEN_URI,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const unsigned = `${header}.${claims}`;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
}

export function createPlayClient(opts: {
  account: ServiceAccount;
  packageName: string;
  fetch?: Fetch;
  now?: () => number;
}): PlayClient {
  const doFetch: Fetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const now = opts.now ?? (() => Date.now());
  let cached: { token: string; expiresAt: number } | null = null;

  async function accessToken(): Promise<string> {
    if (cached && cached.expiresAt - 60_000 > now()) return cached.token;
    const assertion = await signAssertion(opts.account, Math.floor(now() / 1000));
    const res = await doFetch(opts.account.token_uri ?? DEFAULT_TOKEN_URI, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
    });
    if (!res.ok) throw stageError('play_auth', String(res.status));
    const body = z
      .object({ access_token: z.string(), expires_in: z.number() })
      .safeParse(await res.json());
    if (!body.success) throw stageError('play_auth', 'bad_body');
    cached = {
      token: body.data.access_token,
      expiresAt: now() + body.data.expires_in * 1000,
    };
    return cached.token;
  }

  const pkg = encodeURIComponent(opts.packageName);

  return {
    async getSubscription(purchaseToken) {
      const res = await doFetch(
        `${API}/${pkg}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`,
        { headers: { authorization: `Bearer ${await accessToken()}` } },
      );
      // Unknown, malformed or someone else's app's token.
      if (res.status === 400 || res.status === 404 || res.status === 410) {
        return null;
      }
      if (!res.ok) throw stageError('play_get', String(res.status));
      const parsed = PlaySubscription.safeParse(await res.json());
      if (!parsed.success) throw stageError('play_get', 'bad_body');
      return parsed.data;
    },
    async acknowledge(productId, purchaseToken) {
      const res = await doFetch(
        `${API}/${pkg}/purchases/subscriptions/${encodeURIComponent(
          productId,
        )}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${await accessToken()}`,
            'content-type': 'application/json',
          },
          body: '{}',
        },
      );
      if (!res.ok) throw stageError('play_ack', String(res.status));
    },
  };
}
