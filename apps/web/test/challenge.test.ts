import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { appIntentUrl, assetLinks, loadChallenge } from '@/lib/challenge';
import { en } from '@/i18n/en';

// GU-01 · the challenge page's data: first name, score and time to beat, unit; nothing else.

// A made-up link id with the right shape (22 base64url characters).
const TOKEN = 'a'.repeat(11) + 'B'.repeat(11);
const open = {
  status: 'open',
  app_name: 'Fizzix',
  download_url: 'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  sender: 'Arjun',
  sender_rank: { slug: 'gold', name: 'Gold', colour: '#FBBF24' },
  score: 8,
  total: 10,
  seconds: 134,
  unit: { en: 'Mechanics', ta: 'பொறிமுறை' },
  medium: 'ta',
  expires_at: '2027-01-06T09:24:00+00:00',
};

function client(rpc: { data: unknown; error: unknown }) {
  const fake = { rpc: vi.fn(async () => rpc) };
  return { fake: fake as unknown as SupabaseClient, rpc: fake.rpc };
}

describe('loadChallenge', () => {
  it('reads the challenge by its token', async () => {
    const c = client({ data: open, error: null });
    const load = await loadChallenge(c.fake, TOKEN);
    expect(c.rpc).toHaveBeenCalledWith('get_challenge', { p_token: TOKEN });
    expect(load).toEqual({ status: 'ready', invite: open });
  });

  it('a malformed token is never sent; the server says unknown', async () => {
    const c = client({
      data: { status: 'unknown', app_name: 'Fizzix', download_url: open.download_url },
      error: null,
    });
    const load = await loadChallenge(c.fake, 'not-a-token');
    expect(c.rpc).toHaveBeenCalledWith('get_challenge', { p_token: null });
    expect(load.status === 'ready' && load.invite.status).toBe('unknown');
  });

  it('refuses data that carries ids, questions or answers', async () => {
    for (const leaked of [
      { ...open, set_id: '00000000-0000-0000-0000-000000000000' },
      { ...open, items: [] },
      { ...open, phone: '0770000001' },
    ]) {
      expect((await loadChallenge(client({ data: leaked, error: null }).fake, TOKEN)).status).toBe(
        'error',
      );
    }
  });

  it('a server error is an error, never details', async () => {
    const load = await loadChallenge(
      client({ data: null, error: { message: 'boom' } }).fake,
      TOKEN,
    );
    expect(load).toEqual({ status: 'error' });
  });
});

describe('open in the app', () => {
  it('an intent link to the app scheme, only with a valid token and scheme', () => {
    expect(appIntentUrl(TOKEN, 'fizzix')).toBe(`intent://c/${TOKEN}#Intent;scheme=fizzix;end`);
    expect(appIntentUrl(TOKEN, undefined)).toBeNull();
    expect(appIntentUrl(TOKEN, 'bad scheme;x=1')).toBeNull();
    expect(appIntentUrl('x;end', 'fizzix')).toBeNull();
  });

  it('assetlinks lists the configured packages and certificates, else nothing', () => {
    const cert = Array.from({ length: 32 }, () => 'ab').join(':');
    expect(assetLinks('lk.fizzix.app, lk.fizzix.app.staging', cert)).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'lk.fizzix.app',
          sha256_cert_fingerprints: [cert.toUpperCase()],
        },
      },
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'lk.fizzix.app.staging',
          sha256_cert_fingerprints: [cert.toUpperCase()],
        },
      },
    ]);
    expect(assetLinks(undefined, cert)).toEqual([]);
    expect(assetLinks('lk.fizzix.app', 'not-a-cert')).toEqual([]);
  });
});

describe('page text', () => {
  it('three short rules and a first-name title', () => {
    expect(en.challenge.rules(10)).toHaveLength(3);
    expect(en.challenge.invited('Arjun')).toBe('Arjun challenged you!');
    expect(en.challenge.invited(null)).toBe('A friend challenged you!');
  });
});
