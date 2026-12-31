import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GlossaryTerm } from '@fizzix/shared';

// AD-10 · the glossary page: checks before saving, error codes, search.

const rpc = vi.fn();
vi.mock('@/lib/supabase', () => ({ supabase: () => ({ rpc }) }));

const { filterTerms, removeTerm, saveTerm } = await import('@/lib/glossary');

const setup = {
  subject: 'physics',
  mediums: [
    { code: 'ta', name: 'தமிழ்' },
    { code: 'si', name: 'සිංහල' },
  ],
};
const form = {
  id: null,
  concept: '  electromotive   force ',
  terms: { ta: 'மின்னியக்க விசை', si: 'විද්‍යුත් ගාමක බලය' },
  note: ' ',
};

beforeEach(() => rpc.mockReset());

describe('AD-10 glossary', () => {
  it('saves a concept with a term for every medium, as the server will store it', async () => {
    rpc.mockResolvedValue({ data: '11111111-1111-4111-8111-111111111111', error: null });
    expect(await saveTerm(setup, form)).toEqual({
      ok: true,
      data: '11111111-1111-4111-8111-111111111111',
    });
    expect(rpc).toHaveBeenCalledWith('admin_save_glossary_term', {
      p_id: null,
      p_subject: 'physics',
      p_concept: 'electromotive force',
      p_terms: { ta: 'மின்னியக்க விசை', si: 'විද්‍යුත් ගාමක බලය' },
      p_note: null,
    });
  });

  it('asks for every medium before calling the server', async () => {
    expect(await saveTerm(setup, { ...form, terms: { ta: 'விசை', si: ' ' } })).toEqual({
      ok: false,
      error: 'invalid_terms',
    });
    expect(await saveTerm(setup, { ...form, terms: { ta: 'விசை' } })).toEqual({
      ok: false,
      error: 'invalid_terms',
    });
    expect(await saveTerm(setup, { ...form, concept: 'v' })).toEqual({
      ok: false,
      error: 'invalid_concept',
    });
    expect(await saveTerm(setup, { ...form, note: 'x'.repeat(301) })).toEqual({
      ok: false,
      error: 'invalid_note',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('shows the server code, and offline when the network fails', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'concept_taken' } });
    expect(await saveTerm(setup, form)).toEqual({ ok: false, error: 'concept_taken' });
    rpc.mockResolvedValue({ data: null, error: { message: 'relation "x" does not exist' } });
    expect(await removeTerm('11111111-1111-4111-8111-111111111111')).toEqual({
      ok: false,
      error: 'unknown',
    });
    rpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    expect(await removeTerm('11111111-1111-4111-8111-111111111111')).toEqual({
      ok: false,
      error: 'offline',
    });
  });

  it('finds a term by its concept or by the word in any medium', () => {
    const rows: GlossaryTerm[] = [
      {
        id: 'a',
        concept: 'Velocity',
        terms: { ta: 'வேகம்', si: 'ප්‍රවේගය' },
        note: null,
        updated_at: '',
      },
      { id: 'b', concept: 'force', terms: { ta: 'விசை', si: 'බලය' }, note: null, updated_at: '' },
    ];
    expect(filterTerms(rows, 'velo').map((r) => r.id)).toEqual(['a']);
    expect(filterTerms(rows, 'බලය').map((r) => r.id)).toEqual(['b']);
    expect(filterTerms(rows, '  ')).toHaveLength(2);
  });
});
