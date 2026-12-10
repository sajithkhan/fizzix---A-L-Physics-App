/**
 * ST-52 · Checks that a request really comes from Google Cloud Pub/Sub (push with an OIDC
 * token, ADR-0032). The token is a Google-signed RS256 JWT: its signature is checked against
 * Google's published keys, and it must be for our endpoint (audience) and sent as our Pub/Sub
 * service account (email, verified). Anything else is refused. No extra package: WebCrypto.
 */
import { z } from 'zod';

const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const SKEW_SECONDS = 60;

const Jwk = z.object({
  kid: z.string(),
  kty: z.literal('RSA'),
  n: z.string(),
  e: z.string(),
  alg: z.string().optional(),
});
const Jwks = z.object({ keys: z.array(Jwk) });

const Header = z.object({ alg: z.literal('RS256'), kid: z.string() });
const Claims = z.object({
  iss: z.string(),
  aud: z.string(),
  exp: z.number(),
  iat: z.number(),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
});

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

function fromBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function decodeJson(part: string): unknown {
  return JSON.parse(new TextDecoder().decode(fromBase64Url(part)));
}

export interface OidcVerifier {
  verify(token: string): Promise<boolean>;
}

export function createGoogleOidcVerifier(opts: {
  /** The audience set on the Pub/Sub push subscription (the endpoint URL by default). */
  audience: string;
  /** The service account the push subscription authenticates as. */
  email: string;
  fetch?: Fetch;
  now?: () => number;
}): OidcVerifier {
  const doFetch: Fetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const now = opts.now ?? (() => Date.now());
  let keys: { byKid: Map<string, CryptoKey>; expiresAt: number } | null = null;

  async function keyFor(kid: string): Promise<CryptoKey | null> {
    if (!keys || keys.expiresAt <= now() || !keys.byKid.has(kid)) {
      const res = await doFetch(GOOGLE_CERTS);
      if (!res.ok) return null;
      const parsed = Jwks.safeParse(await res.json());
      if (!parsed.success) return null;
      const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1]);
      const byKid = new Map<string, CryptoKey>();
      for (const jwk of parsed.data.keys) {
        byKid.set(
          jwk.kid,
          await crypto.subtle.importKey(
            'jwk',
            { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
            { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
            false,
            ['verify'],
          ),
        );
      }
      keys = {
        byKid,
        expiresAt: now() + (Number.isFinite(maxAge) && maxAge > 0 ? maxAge * 1000 : 3_600_000),
      };
    }
    return keys.byKid.get(kid) ?? null;
  }

  return {
    async verify(token) {
      try {
        const parts = token.split('.');
        if (parts.length !== 3) return false;
        const [h, c, s] = parts as [string, string, string];
        const header = Header.safeParse(decodeJson(h));
        const claims = Claims.safeParse(decodeJson(c));
        if (!header.success || !claims.success) return false;

        const key = await keyFor(header.data.kid);
        if (!key) return false;
        const signed = await crypto.subtle.verify(
          'RSASSA-PKCS1-v1_5',
          key,
          fromBase64Url(s),
          new TextEncoder().encode(`${h}.${c}`),
        );
        if (!signed) return false;

        const t = Math.floor(now() / 1000);
        const k = claims.data;
        return (
          ISSUERS.has(k.iss) &&
          k.aud === opts.audience &&
          k.exp > t - SKEW_SECONDS &&
          k.iat <= t + SKEW_SECONDS &&
          k.email === opts.email &&
          k.email_verified === true
        );
      } catch {
        return false;
      }
    },
  };
}

/** The bearer token of a request, or null. */
export function bearerToken(req: Request): string | null {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '');
  return m?.[1]?.trim() || null;
}
