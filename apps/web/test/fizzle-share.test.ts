import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fizzleIntentUrl, loadFizzleShare } from '@/lib/fizzle-share';

// ST-61 · a shared Fizzle result's data: first name, day, right or wrong, time, place; nothing else.

const TOKEN = 'a'.repeat(11) + 'B'.repeat(11);
const open = {
  status: 'open',
  app_name: 'Fizzix',
  download_url: 'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  sender: 'Kavi',
  sender_rank: { slug: 'gold', name: 'Gold', colour: '#FBBF24' },
  day_number: 47,
  medium: 'ta',
  is_correct: true,
  timed_out: false,
  seconds: 12,
  top_percent: 8,
  today: true,
};

function client(rpc: { data: unknown; error: unknown }) {
  const fake = { rpc: vi.fn(async () => rpc) };
  return { fake: fake as unknown as SupabaseClient, rpc: fake.rpc };
}

describe('loadFizzleShare', () => {
  it('reads the result by its token', async () => {
    const c = client({ data: open, error: null });
    expect(await loadFizzleShare(c.fake, TOKEN)).toEqual({ status: 'ready', page: open });
    expect(c.rpc).toHaveBeenCalledWith('get_fizzle_share', { p_token: TOKEN });
  });

  it('a malformed token is never sent', async () => {
    const c = client({
      data: { status: 'unknown', app_name: 'Fizzix', download_url: null },
      error: null,
    });
    const load = await loadFizzleShare(c.fake, '../admin');
    expect(c.rpc).toHaveBeenCalledWith('get_fizzle_share', { p_token: null });
    expect(load.status === 'ready' && load.page.status).toBe('unknown');
  });

  it('refuses data that carries the question or the answer', async () => {
    for (const leaked of [
      { ...open, correct_option: 2 },
      { ...open, stem: 'Q' },
      { ...open, explanation: {} },
      { ...open, selected: 2 },
    ]) {
      expect(await loadFizzleShare(client({ data: leaked, error: null }).fake, TOKEN)).toEqual({
        status: 'error',
      });
    }
  });

  it('a server error is an error page', async () => {
    expect(
      await loadFizzleShare(client({ data: null, error: { message: 'x' } }).fake, TOKEN),
    ).toEqual({
      status: 'error',
    });
  });
});

describe('fizzleIntentUrl', () => {
  it('opens the app on the Fizzle link', () => {
    expect(fizzleIntentUrl(TOKEN, 'fizzix')).toBe(`intent://f/${TOKEN}#Intent;scheme=fizzix;end`);
  });
  it('no scheme or a bad token: no button', () => {
    expect(fizzleIntentUrl(TOKEN, undefined)).toBeNull();
    expect(fizzleIntentUrl(TOKEN, 'java script:')).toBeNull();
    expect(fizzleIntentUrl('x', 'fizzix')).toBeNull();
  });
});
