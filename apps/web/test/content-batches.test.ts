import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentBatch } from '@fizzix/shared';

// AD-15 · the content changes page: titles, summaries, Sri Lanka time and the roll back call.

const rpc = vi.fn();
vi.mock('@/lib/supabase', () => ({ supabase: () => ({ rpc }) }));

const { batchSummary, batchTitle, colomboDateTime, loadBatches, rollBack } =
  await import('@/lib/content-batches');

const batch: ContentBatch = {
  id: '11111111-1111-4111-8111-111111111111',
  kind: 'explanations',
  run: '9001',
  by: null,
  created_at: '2026-12-31T06:00:00Z',
  changes: 4,
  questions: 2,
  explanations: 4,
  years: [2016, 2021],
  mediums: ['ta', 'si'],
  rolled_back_at: null,
  rollback_of: null,
};

beforeEach(() => rpc.mockReset());

describe('AD-15 content changes', () => {
  it('names a release batch by its run, and a staff action by who did it', () => {
    expect(batchTitle(batch)).toBe('Hand-written explanations · release run 9001');
    expect(batchTitle({ ...batch, kind: 'review', run: null, by: 'a@b.test' })).toBe(
      'Review · a@b.test',
    );
    expect(batchTitle({ ...batch, kind: 'variants', run: null })).toBe('variants');
  });

  it('sums up what changed', () => {
    expect(batchSummary(batch)).toBe('2 questions, 4 explanations · 2021, 2016 · Tamil, Sinhala');
    expect(batchSummary({ ...batch, questions: 1, explanations: 0, years: [], mediums: [] })).toBe(
      '1 question',
    );
  });

  it('shows the time in Sri Lanka', () => {
    expect(colomboDateTime('2026-12-31T06:00:00Z')).toBe('31 Dec 2026, 11:30');
  });

  it('sends the count the admin saw, so a changed batch is refused', async () => {
    rpc.mockResolvedValue({ data: { restored: 3, skipped: 1 }, error: null });
    const result = await rollBack(batch, ' Wrong explanations ');
    expect(rpc).toHaveBeenCalledWith('admin_rollback_batch', {
      p_batch: batch.id,
      p_expected: 4,
      p_reason: 'Wrong explanations',
    });
    expect(result).toEqual({ ok: true, data: { restored: 3, skipped: 1 } });
  });

  it('needs a reason before calling the server', async () => {
    expect(await rollBack(batch, 'no')).toEqual({ ok: false, error: 'invalid_reason' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('turns refusals into known errors', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'batch_changed' } });
    expect(await rollBack(batch, 'Wrong explanations')).toEqual({
      ok: false,
      error: 'batch_changed',
    });
    rpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    expect(await loadBatches(0)).toEqual({ ok: false, error: 'offline' });
  });
});
