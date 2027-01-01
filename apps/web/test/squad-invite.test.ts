import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadSquadInvite, squadIntentUrl } from '@/lib/squad-invite';

// ST-65 · a squad invite link's data: name, school, captain, member count; nothing else.

const open = {
  status: 'open',
  app_name: 'Fizzix',
  download_url: 'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  code: 'PNDA27',
  name: 'Physics Pandas',
  school: 'Jaffna Hindu',
  captain: 'arjun_27',
  member_count: 14,
  me: null,
};

function client(rpc: { data: unknown; error: unknown }) {
  const fake = { rpc: vi.fn(async () => rpc) };
  return { fake: fake as unknown as SupabaseClient, rpc: fake.rpc };
}

describe('loadSquadInvite', () => {
  it('reads the squad by its code, however it was typed', async () => {
    const c = client({ data: open, error: null });
    expect(await loadSquadInvite(c.fake, 'pnd-a27')).toEqual({ status: 'ready', invite: open });
    expect(c.rpc).toHaveBeenCalledWith('get_squad_invite', { p_code: 'PNDA27' });
  });

  it('a malformed code is never sent', async () => {
    const c = client({
      data: { status: 'unknown', app_name: 'Fizzix', download_url: null },
      error: null,
    });
    const load = await loadSquadInvite(c.fake, '../admin');
    expect(c.rpc).toHaveBeenCalledWith('get_squad_invite', { p_code: null });
    expect(load).toEqual({
      status: 'ready',
      invite: { status: 'unknown', app_name: 'Fizzix', download_url: null },
    });
  });

  it('a server error or unexpected data is an error', async () => {
    expect(
      await loadSquadInvite(client({ data: null, error: { message: 'x' } }).fake, 'PNDA27'),
    ).toEqual({
      status: 'error',
    });
    expect(
      await loadSquadInvite(client({ data: { ...open, code: 'bad' }, error: null }).fake, 'PNDA27'),
    ).toEqual({ status: 'error' });
  });
});

describe('squadIntentUrl', () => {
  it('opens the app on the same code', () => {
    expect(squadIntentUrl('pnd-a27', 'fizzix')).toBe('intent://s/PNDA27#Intent;scheme=fizzix;end');
  });
  it('no scheme or a bad code: no link', () => {
    expect(squadIntentUrl('PNDA27', undefined)).toBeNull();
    expect(squadIntentUrl('PNDA27', 'bad scheme')).toBeNull();
    expect(squadIntentUrl('xx', 'fizzix')).toBeNull();
  });
});
