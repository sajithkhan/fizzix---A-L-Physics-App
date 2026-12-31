import { ContentBatchList, RollbackRequest, rollbackErrorCode } from '../src/index.ts';

const ID = '11111111-1111-4111-8111-111111111111';

describe('AD-15 content batches contract', () => {
  it('reads a release batch and a roll back of it', () => {
    const base = {
      created_at: '2026-12-31T05:00:00+00:00',
      changes: 2,
      questions: 2,
      explanations: 2,
      years: [2021],
      mediums: ['ta', 'si'],
    };
    const list = ContentBatchList.parse([
      {
        ...base,
        id: ID,
        kind: 'rollback',
        run: null,
        by: 'admin@example.test',
        rolled_back_at: null,
        rollback_of: ID,
      },
      {
        ...base,
        id: ID,
        kind: 'explanations',
        run: '9001',
        by: null,
        rolled_back_at: base.created_at,
        rollback_of: null,
      },
    ]);
    expect(list.map((b) => b.kind)).toEqual(['rollback', 'explanations']);
  });

  it('checks a roll back the same way the server does', () => {
    const ok = { p_batch: ID, p_expected: 2, p_reason: ' Wrong explanations ' };
    expect(RollbackRequest.parse(ok).p_reason).toBe('Wrong explanations');
    expect(RollbackRequest.safeParse({ ...ok, p_expected: 0 }).success).toBe(false);
    expect(RollbackRequest.safeParse({ ...ok, p_reason: 'no' }).success).toBe(false);
  });

  it('turns server errors into known codes', () => {
    expect(rollbackErrorCode('batch_changed')).toBe('batch_changed');
    expect(rollbackErrorCode('boom')).toBe('unknown');
  });
});
