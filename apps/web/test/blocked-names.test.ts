import { beforeEach, describe, expect, it, vi } from 'vitest';

// ST-62 · real names no question may use: checks before saving, error codes.

const rpc = vi.fn();
vi.mock('@/lib/supabase', () => ({ supabase: () => ({ rpc }) }));

const { addName, removeName } = await import('@/lib/blocked-names');

beforeEach(() => rpc.mockReset());

describe('ST-62 blocked names', () => {
  it('adds a name as the server will store it', async () => {
    rpc.mockResolvedValue({ data: '11111111-1111-4111-8111-111111111111', error: null });
    expect(await addName({ term: '  Royal   College ', kind: 'school', note: ' ' })).toEqual({
      ok: true,
      data: '11111111-1111-4111-8111-111111111111',
    });
    expect(rpc).toHaveBeenCalledWith('admin_save_blocked_name', {
      p_term: 'Royal College',
      p_kind: 'school',
      p_note: null,
    });
  });

  it('checks the name before asking the server', async () => {
    expect(await addName({ term: 'ab', kind: 'brand', note: '' })).toEqual({
      ok: false,
      error: 'invalid_name',
    });
    expect(await addName({ term: 'a(b)+c', kind: 'brand', note: '' })).toEqual({
      ok: false,
      error: 'invalid_name',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('explains the server errors and offline', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'name_taken' } });
    expect(await addName({ term: 'Keells', kind: 'brand', note: '' })).toEqual({
      ok: false,
      error: 'name_taken',
    });
    rpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    expect(await removeName('11111111-1111-4111-8111-111111111111')).toEqual({
      ok: false,
      error: 'offline',
    });
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await removeName('11111111-1111-4111-8111-111111111111')).toEqual({
      ok: true,
      data: null,
    });
  });
});
